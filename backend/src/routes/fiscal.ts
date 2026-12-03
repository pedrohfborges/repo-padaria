import { Router } from 'express';
import { query, withTransaction } from '../db.ts';
import { badRequest, isDate, isUuid, notFound } from '../http.ts';
import { getCompany, getSettings, listCompanies, listProducts, mapSettings } from '../repo.ts';
import { buildNFeItems, generateNFeXML } from '../../../services/nfeService.ts';
import { getProductGramsPerUnit, getSettingPriceUnit } from '../../../src/lib/pricing.ts';
import type { Order } from '../../../types.ts';

export const fiscalRouter = Router();

const localDate = (offsetDays = 0) => {
  const d = new Date();
  d.setDate(d.getDate() + offsetDays);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
    d.getDate()
  ).padStart(2, '0')}`;
};

const round2 = (n: number) => Math.round(n * 100) / 100;

// ================================================================== reports/overview
fiscalRouter.get('/reports/overview', async (req, res) => {
  const range = (req.query.range as string) || '30d';
  if (!['7d', 'month', '30d', 'all'].includes(range)) throw badRequest('range inválido.');

  const today = localDate(0);
  const monthPrefix = today.slice(0, 7);
  const cutoff7 = localDate(-6);
  const cutoff30 = localDate(-29);

  let totalRevenue = 0;
  let totalOrders = 0;
  let totalUnits = 0;
  let doorRevenue = 0;
  let routeRevenue = 0;
  const byDate = new Map<string, number>();
  const byProduct = new Map<string, { units: number; revenue: number }>();
  const byClient = new Map<string, { orders: number; revenue: number }>();

  for (const company of await listCompanies()) {
    for (const order of company.orders) {
      if (order.status !== 'confirmed') continue;
      const d = order.date;
      if (range === '7d' && d < cutoff7) continue;
      if (range === '30d' && d < cutoff30) continue;
      if (range === 'month' && !d.startsWith(monthPrefix)) continue;

      const orderTotal = order.items.reduce((s, it) => s + it.quantity * (it.price || 0), 0);
      totalRevenue += orderTotal;
      totalOrders += 1;
      totalUnits += order.items.reduce((s, it) => s + it.quantity, 0);
      if (order.isDoorSale) doorRevenue += orderTotal;
      else routeRevenue += orderTotal;

      byDate.set(d, (byDate.get(d) || 0) + orderTotal);
      const c = byClient.get(company.name) || { orders: 0, revenue: 0 };
      c.orders += 1;
      c.revenue += orderTotal;
      byClient.set(company.name, c);
      order.items.forEach((it) => {
        const p = byProduct.get(it.productName) || { units: 0, revenue: 0 };
        p.units += it.quantity;
        p.revenue += it.quantity * (it.price || 0);
        byProduct.set(it.productName, p);
      });
    }
  }

  const top = <T extends { revenue: number }>(m: Map<string, T>) =>
    Array.from(m.entries())
      .map(([name, data]) => ({ name, ...data }))
      .sort((a, b) => b.revenue - a.revenue)
      .slice(0, 6);

  res.json({
    range,
    totalRevenue: round2(totalRevenue),
    totalOrders,
    totalUnits,
    ticketAvg: totalOrders > 0 ? round2(totalRevenue / totalOrders) : 0,
    doorRevenue: round2(doorRevenue),
    routeRevenue: round2(routeRevenue),
    dailySeries: Array.from(byDate.entries())
      .sort((a, b) => a[0].localeCompare(b[0]))
      .slice(-14)
      .map(([date, revenue]) => ({ date, revenue: round2(revenue) })),
    topProducts: top(byProduct),
    topClients: top(byClient),
  });
});

// ================================================================== reports/monthly-closing (regra 3.6)
fiscalRouter.get('/reports/monthly-closing', async (req, res) => {
  const { companyId, month } = req.query as Record<string, string>;
  const period = (req.query.period as string) || 'all';
  const includePending = req.query.includePending === 'true';
  if (!isUuid(companyId)) throw badRequest('Informe companyId.');
  if (!/^\d{4}-\d{2}$/.test(month || '')) throw badRequest('Informe month=YYYY-MM.');
  if (!['all', 'morning', 'afternoon'].includes(period)) throw badRequest('period inválido.');

  const company = await getCompany(companyId);
  if (!company) throw notFound('Cliente não encontrado.');
  const products = await listProducts();

  const [y, m] = month.split('-').map(Number);
  const lastDay = new Date(y, m, 0).getDate();
  const orders = company.orders.filter(
    (o) =>
      o.date.startsWith(month) &&
      (o.status === 'confirmed' || (includePending && o.status === 'pending')) &&
      (period === 'all' || o.period === period)
  );

  const productNames = new Set<string>();
  orders.forEach((o) => o.items.forEach((it) => productNames.add(it.productName)));

  const days = Array.from({ length: lastDay }, (_, i) => {
    const day = i + 1;
    const dateIso = `${month}-${String(day).padStart(2, '0')}`;
    const dayOfWeek = new Date(dateIso + 'T12:00:00Z').getUTCDay();
    const quantities: Record<string, number> = {};
    orders
      .filter((o) => o.date === dateIso)
      .forEach((o) =>
        o.items.forEach((it) => {
          quantities[it.productName] = (quantities[it.productName] || 0) + it.quantity;
        })
      );
    return {
      day,
      dateIso,
      dateDisplay: `${String(day).padStart(2, '0')}/${String(m).padStart(2, '0')}/${String(y).slice(-2)}`,
      dayOfWeek,
      obs: dayOfWeek === 6 ? 'SABADO' : dayOfWeek === 0 ? 'DOMINGO' : '',
      quantities,
    };
  });

  const columns = Array.from(productNames)
    .sort()
    .map((productName) => {
      const product = products.find((p) => p.name === productName);
      const setting = product
        ? company.productSettings?.find((s) => s.productId === product.id)
        : undefined;
      const pricingBasis = getSettingPriceUnit(setting, product) === 'KG' ? 'kg' : 'unit';
      const gramsPerUnit = getProductGramsPerUnit(product);
      const totalUnits = days.reduce((s, d) => s + (d.quantities[productName] || 0), 0);
      const totalKilos = (totalUnits * gramsPerUnit) / 1000;
      let price = setting?.price || 0;
      if (!price) {
        // sem tabela de preço vigente: usa o snapshot gravado nos pedidos
        const snap = orders.flatMap((o) => o.items).find((it) => it.productName === productName);
        price = pricingBasis === 'kg' ? snap?.kgPrice || 0 : snap?.price || 0;
      }
      const subtotal = round2(pricingBasis === 'kg' ? totalKilos * price : totalUnits * price);
      return { productName, gramsPerUnit, pricingBasis, totalUnits, totalKilos, price, subtotal };
    });

  const { orders: _omit, ...companyInfo } = company;
  res.json({
    company: companyInfo,
    monthStr: month,
    period,
    includePending,
    columns,
    days,
    grandTotal: round2(columns.reduce((s, c) => s + c.subtotal, 0)),
  });
});

// ================================================================== NF-e (regra 3.7)
const loadNfeContext = async (b: any) => {
  const { companyId, startDate, endDate } = b ?? {};
  if (!isUuid(companyId)) throw badRequest('Selecione um cliente.');
  if (!isDate(startDate) || !isDate(endDate) || startDate > endDate) {
    throw badRequest('Informe um período de datas válido.');
  }
  const company = await getCompany(companyId);
  if (!company) throw notFound('Cliente não encontrado.');
  if (!company.emiteNF) throw badRequest('Cliente não habilitado para emissão de NF-e.');

  const orders: Order[] = company.orders
    .filter((o) => o.status === 'confirmed' && o.date >= startDate && o.date <= endDate)
    .sort((a, b) => a.date.localeCompare(b.date));
  if (orders.length === 0) {
    throw badRequest('Nenhum pedido confirmado encontrado no período informado.');
  }
  const products = await listProducts();
  const items = buildNFeItems(company, orders, products);
  if (items.length === 0) throw badRequest('Os pedidos do período não possuem itens válidos.');
  return { company, orders, products, items, startDate, endDate };
};

fiscalRouter.post('/nfe/preview', async (req, res) => {
  const ctx = await loadNfeContext(req.body);
  const settings = await getSettings();
  const nfNumber = Math.max(1, Math.floor(Number(req.body.nfNumber) || settings.nextNF || 1));
  const { orders: _o, ...client } = ctx.company;
  res.json({
    client,
    nfNumber,
    serie: 1,
    orders: ctx.orders,
    items: ctx.items,
    totalAmount: round2(ctx.items.reduce((s, it) => s + it.total, 0)),
    totalUnits: ctx.items.reduce((s, it) => s + it.totalUnits, 0),
    totalKg: ctx.items.reduce((s, it) => s + it.totalKg, 0),
  });
});

fiscalRouter.post('/nfe/confirm', async (req, res) => {
  const ctx = await loadNfeContext(req.body);
  const result = await withTransaction(async (db) => {
    // trava a linha de configuração para evitar numeração duplicada em emissões simultâneas
    const { rows } = await db.query('SELECT * FROM system_settings WHERE id = 1 FOR UPDATE');
    const settings = mapSettings(rows[0]);
    const nfNumber = Math.max(1, Math.floor(Number(req.body.nfNumber) || rows[0].next_nf || 1));
    const xml = generateNFeXML(settings, ctx.company, ctx.orders, ctx.products, nfNumber, 1, {
      additionalInfo: typeof req.body.additionalInfo === 'string' ? req.body.additionalInfo : undefined,
    });
    const total = round2(ctx.items.reduce((s, it) => s + it.total, 0));
    const { rows: em } = await db.query(
      `INSERT INTO nfe_emissions (company_id, nf_number, serie, period_start, period_end, total_value, xml_content)
       VALUES ($1, $2, 1, $3, $4, $5, $6) RETURNING id, created_at`,
      [ctx.company.id, nfNumber, ctx.startDate, ctx.endDate, total, xml]
    );
    await db.query('UPDATE system_settings SET next_nf = $1, serie = 1, updated_at = NOW() WHERE id = 1', [
      nfNumber + 1,
    ]);
    return { id: em[0].id, createdAt: em[0].created_at, nfNumber, nextNF: nfNumber + 1, totalValue: total, xml };
  });
  res.status(201).json(result);
});

fiscalRouter.get('/nfe', async (req, res) => {
  const { companyId } = req.query;
  const params = isUuid(companyId) ? [companyId] : [];
  const { rows } = await query(
    `SELECT e.id, e.company_id, c.name AS company_name, e.nf_number, e.serie, e.period_start,
            e.period_end, e.total_value, e.created_at
       FROM nfe_emissions e JOIN companies c ON c.id = e.company_id
       ${params.length ? 'WHERE e.company_id = $1' : ''}
      ORDER BY e.created_at DESC LIMIT 200`,
    params
  );
  res.json(
    rows.map((r: any) => ({
      id: r.id,
      companyId: r.company_id,
      companyName: r.company_name,
      nfNumber: r.nf_number,
      serie: r.serie,
      periodStart: r.period_start,
      periodEnd: r.period_end,
      totalValue: r.total_value,
      createdAt: r.created_at,
    }))
  );
});

fiscalRouter.get('/nfe/:id/xml', async (req, res) => {
  if (!isUuid(req.params.id)) throw notFound('NF-e não encontrada.');
  const { rows } = await query('SELECT nf_number, xml_content FROM nfe_emissions WHERE id = $1', [
    req.params.id,
  ]);
  if (!rows[0]) throw notFound('NF-e não encontrada.');
  res
    .type('application/xml')
    .setHeader('Content-Disposition', `attachment; filename="NFe_${rows[0].nf_number}.xml"`)
    .send(rows[0].xml_content);
});
