import { Router } from 'express';
import { query, withTransaction, type Db } from '../db.ts';
import { badRequest, isDate, isPeriod, isUuid, notFound } from '../http.ts';
import {
  getCompany,
  insertOrderItems,
  listCompanies,
  listOrders,
  listProducts,
  replaceProductSettings,
  replaceRecurringOrders,
} from '../repo.ts';
import type { Company, Order, OrderItem, Product } from '../../../types.ts';
import { getEffectiveOrderUnitPrice, getProductGramsPerUnit } from '../../../src/lib/pricing.ts';

export const operationsRouter = Router();

type Period = 'morning' | 'afternoon';

// ================================================================== companies
const companyColumns = (b: any) => {
  const name = String(b?.name ?? '').trim();
  if (!name) throw badRequest('O nome do cliente é obrigatório.');
  if (b?.type !== 'PF' && b?.type !== 'PJ') throw badRequest('Tipo de cliente inválido (PF/PJ).');
  return [
    name,
    b.type,
    b.cnpj || null,
    b.cpf || null,
    b.inscricaoEstadual || null,
    String(b.address ?? ''),
    b.number || 'S/N',
    b.bairro || 'Centro',
    String(b.cep ?? ''),
    b.municipio || 'Belo Horizonte',
    (b.uf || 'MG').toString().slice(0, 2).toUpperCase(),
    String(b.phone ?? ''),
    b.logoUrl || null,
    Boolean(b.doorSale),
    b.orderScheduling === undefined ? true : Boolean(b.orderScheduling),
    Boolean(b.emiteNF),
    Boolean(b.isRouteCustomer),
  ];
};

const assertCompanyId = (id: unknown) => {
  if (!isUuid(id)) throw notFound('Cliente não encontrado.');
  return id;
};

operationsRouter.get('/companies', async (req, res) => {
  const includeOrders = req.query.includeOrders !== 'false';
  res.json(await listCompanies({ includeOrders }));
});

operationsRouter.get('/companies/:id', async (req, res) => {
  const company = await getCompany(assertCompanyId(req.params.id));
  if (!company) throw notFound('Cliente não encontrado.');
  res.json(company);
});

operationsRouter.post('/companies', async (req, res) => {
  const cols = companyColumns(req.body);
  const id = await withTransaction(async (db) => {
    const { rows } = await db.query(
      `INSERT INTO companies
         (name, type, cnpj, cpf, inscricao_estadual, address, number, bairro, cep, municipio, uf,
          phone, logo_url, door_sale, order_scheduling, emite_nf, is_route_customer)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17) RETURNING id`,
      cols
    );
    const newId = rows[0].id;
    if (Array.isArray(req.body.productSettings)) {
      await replaceProductSettings(db, newId, req.body.productSettings);
    }
    if (Array.isArray(req.body.recurringOrders)) {
      await replaceRecurringOrders(db, newId, req.body.recurringOrders);
    }
    return newId;
  });
  res.status(201).json(await getCompany(id));
});

operationsRouter.put('/companies/:id', async (req, res) => {
  const id = assertCompanyId(req.params.id);
  const cols = companyColumns(req.body);
  await withTransaction(async (db) => {
    const result = await db.query(
      `UPDATE companies SET
         name=$1, type=$2, cnpj=$3, cpf=$4, inscricao_estadual=$5, address=$6, number=$7, bairro=$8,
         cep=$9, municipio=$10, uf=$11, phone=$12, logo_url=$13, door_sale=$14, order_scheduling=$15,
         emite_nf=$16, is_route_customer=$17, updated_at=NOW()
       WHERE id = $18`,
      [...cols, id]
    );
    if (!result.rowCount) throw notFound('Cliente não encontrado.');
    // O frontend envia o objeto completo; tabela de preços e recorrência vêm junto quando presentes.
    if (Array.isArray(req.body.productSettings)) {
      await replaceProductSettings(db, id, req.body.productSettings);
    }
    if (Array.isArray(req.body.recurringOrders)) {
      await replaceRecurringOrders(db, id, req.body.recurringOrders);
    }
  });
  res.json(await getCompany(id));
});

operationsRouter.delete('/companies/:id', async (req, res) => {
  const id = assertCompanyId(req.params.id);
  await withTransaction(async (db) => {
    // nfe_emissions não tem cascade (histórico fiscal); remove junto com o cliente
    await db.query('DELETE FROM nfe_emissions WHERE company_id = $1', [id]);
    const result = await db.query('DELETE FROM companies WHERE id = $1', [id]);
    if (!result.rowCount) throw notFound('Cliente não encontrado.');
  });
  res.status(204).end();
});

operationsRouter.put('/companies/:id/product-settings', async (req, res) => {
  const id = assertCompanyId(req.params.id);
  const list = Array.isArray(req.body) ? req.body : req.body?.productSettings;
  if (!Array.isArray(list)) throw badRequest('Envie a lista productSettings.');
  await withTransaction((db) => replaceProductSettings(db, id, list));
  res.json(await getCompany(id));
});

operationsRouter.put('/companies/:id/recurring-orders', async (req, res) => {
  const id = assertCompanyId(req.params.id);
  const list = Array.isArray(req.body) ? req.body : req.body?.recurringOrders;
  if (!Array.isArray(list)) throw badRequest('Envie a lista recurringOrders.');
  for (const cfg of list) {
    if (!isPeriod(cfg?.period)) throw badRequest('Turno inválido na recorrência.');
  }
  await withTransaction((db) => replaceRecurringOrders(db, id, list));
  res.json(await getCompany(id));
});

// ================================================================== pricing helpers
/** Normaliza itens recebidos; se vierem sem preço, calcula pela tabela do cliente (regra 3.2). */
const normalizeItems = (rawItems: any[], company: Company, products: Product[]): OrderItem[] => {
  if (!Array.isArray(rawItems) || rawItems.length === 0) {
    throw badRequest('O pedido precisa ter ao menos um item.');
  }
  return rawItems.map((it) => {
    const productName = String(it?.productName ?? '').trim();
    const quantity = Math.round(Number(it?.quantity));
    if (!productName || !(quantity > 0)) throw badRequest('Item de pedido inválido.');

    const hasPrice = it.price !== undefined && it.price !== null && Number(it.price) > 0;
    if (hasPrice) {
      return {
        id: '',
        productName,
        quantity,
        price: Number(it.price),
        billedByWeight: Boolean(it.billedByWeight),
        kgPrice: it.kgPrice != null ? Number(it.kgPrice) : undefined,
        gramsPerUnit: it.gramsPerUnit != null ? Number(it.gramsPerUnit) : undefined,
      };
    }

    const product = products.find((p) => p.name === productName);
    const setting = product
      ? company.productSettings?.find((s) => s.productId === product.id)
      : undefined;
    const grams = getProductGramsPerUnit(product);
    const isKg = setting?.priceUnit === 'KG';
    return {
      id: '',
      productName,
      quantity,
      price: getEffectiveOrderUnitPrice(setting, product),
      billedByWeight: isKg,
      kgPrice: isKg ? setting?.price : undefined,
      gramsPerUnit: grams,
    };
  });
};

const loadCompanyOr404 = async (companyId: unknown, db?: Db) => {
  const company = await getCompany(assertCompanyId(companyId), db);
  if (!company) throw notFound('Cliente não encontrado.');
  return company;
};

// ================================================================== orders
operationsRouter.get('/orders', async (req, res) => {
  const { companyId, startDate, endDate, status, doorSale } = req.query;
  if (companyId !== undefined) assertCompanyId(companyId);
  const orders = await listOrders({
    companyId: companyId as string | undefined,
    startDate: isDate(startDate) ? startDate : undefined,
    endDate: isDate(endDate) ? endDate : undefined,
    status: status === 'pending' || status === 'confirmed' ? status : undefined,
    isDoorSale: doorSale === 'true' ? true : doorSale === 'false' ? false : undefined,
  });
  res.json(orders);
});

operationsRouter.post('/orders', async (req, res) => {
  const b = req.body ?? {};
  if (!isDate(b.date)) throw badRequest('Data do pedido inválida (YYYY-MM-DD).');
  if (b.period !== undefined && b.period !== null && !isPeriod(b.period)) {
    throw badRequest('Turno inválido.');
  }
  const company = await loadCompanyOr404(b.companyId);
  if (b.isDoorSale && !company.doorSale) {
    throw badRequest('Cliente não habilitado para venda na porta.');
  }
  const items = normalizeItems(b.items, company, await listProducts());
  const orderId = await withTransaction(async (db) => {
    const { rows } = await db.query(
      `INSERT INTO orders
         (company_id, order_date, period, status, is_door_sale,
          seller_signature, seller_signature_time, buyer_signature, buyer_signature_time)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9) RETURNING id`,
      [
        company.id,
        b.date,
        b.period || null,
        b.status === 'pending' ? 'pending' : 'confirmed',
        Boolean(b.isDoorSale),
        b.sellerSignature || null,
        b.sellerSignature ? b.sellerSignatureTime || new Date().toISOString() : null,
        b.buyerSignature || null,
        b.buyerSignature ? b.buyerSignatureTime || new Date().toISOString() : null,
      ]
    );
    await insertOrderItems(db, rows[0].id, items);
    return rows[0].id;
  });
  const [created] = await listOrders({ orderId });
  res.status(201).json(created);
});

operationsRouter.delete('/orders/:id', async (req, res) => {
  if (!isUuid(req.params.id)) throw notFound('Pedido não encontrado.');
  const result = await query('DELETE FROM orders WHERE id = $1', [req.params.id]);
  if (!result.rowCount) throw notFound('Pedido não encontrado.');
  res.status(204).end();
});

operationsRouter.patch('/orders/:id/signature', async (req, res) => {
  if (!isUuid(req.params.id)) throw notFound('Pedido não encontrado.');
  const { signature, type } = req.body ?? {};
  if (type !== 'seller' && type !== 'buyer') throw badRequest('Tipo de assinatura inválido.');
  if (!signature || typeof signature !== 'string') throw badRequest('Assinatura ausente.');
  const col = type === 'seller' ? 'seller' : 'buyer';
  const result = await query(
    `UPDATE orders SET ${col}_signature = $1, ${col}_signature_time = NOW() WHERE id = $2`,
    [signature, req.params.id]
  );
  if (!result.rowCount) throw notFound('Pedido não encontrado.');
  const [updated] = await listOrders({ orderId: req.params.id });
  res.json(updated);
});

// ================================================================== production queue (regra 3.3)
export interface QueueEntry {
  company: Omit<Company, 'orders'>;
  order: Order;
  isDraft: boolean;
  isConfirmed: boolean;
}

export async function buildProductionQueue(dateStr: string, period?: Period): Promise<QueueEntry[]> {
  const companies = (await listCompanies()).filter((c) => c.type === 'PJ' && c.orderScheduling);
  const { rows: skippedRows } = await query(
    'SELECT company_id, period FROM skipped_production_drafts WHERE draft_date = $1',
    [dateStr]
  );
  const skipped = new Set(skippedRows.map((r: any) => `${r.company_id}-${r.period}`));
  const targetDay = new Date(dateStr + 'T12:00:00Z').getUTCDay();
  const periods: Period[] = period ? [period] : ['morning', 'afternoon'];
  const list: QueueEntry[] = [];

  for (const { orders, ...company } of companies) {
    for (const p of periods) {
      const real = orders.filter((o) => !o.isDoorSale && o.date === dateStr && o.period === p);
      if (real.length > 0) {
        real.forEach((order) =>
          list.push({ company, order, isDraft: false, isConfirmed: order.status === 'confirmed' })
        );
        continue;
      }
      if (skipped.has(`${company.id}-${p}`)) continue;
      company.recurringOrders
        ?.filter((cfg) => cfg.period === p && cfg.items.length > 0)
        .forEach((cfg) => {
          const t = cfg.recurrence.type;
          const applies =
            t === 'daily' ||
            (t === 'weekdays' && targetDay >= 1 && targetDay <= 5) ||
            (t === 'custom' && Boolean(cfg.recurrence.daysOfWeek?.includes(targetDay)));
          if (!applies) return;
          list.push({
            company,
            order: {
              id: `draft-${company.id}-${p}-${dateStr}`,
              date: dateStr,
              period: p,
              status: 'pending',
              items: cfg.items.map((it, idx) => ({
                id: `item-${idx}`,
                productName: it.productName,
                quantity: it.quantity,
                price: 0,
              })),
            },
            isDraft: true,
            isConfirmed: false,
          });
        });
    }
  }
  return list.sort((a, b) => a.company.name.localeCompare(b.company.name));
}

operationsRouter.get('/production/queue', async (req, res) => {
  const { date, period } = req.query;
  if (!isDate(date)) throw badRequest('Informe date=YYYY-MM-DD.');
  if (period !== undefined && !isPeriod(period)) throw badRequest('period deve ser morning|afternoon.');
  res.json(await buildProductionQueue(date, period as Period | undefined));
});

/** Chaves "companyId-period-date" dos rascunhos pulados (formato usado pelo frontend). */
operationsRouter.get('/production/skipped', async (_req, res) => {
  const { rows } = await query(
    `SELECT company_id, period, draft_date FROM skipped_production_drafts
      WHERE draft_date >= CURRENT_DATE - INTERVAL '120 days'`
  );
  res.json(rows.map((r: any) => `${r.company_id}-${r.period}-${r.draft_date}`));
});

operationsRouter.post('/production/confirm', async (req, res) => {
  const { companyId, items, date, period, existingOrderId } = req.body ?? {};
  if (!isDate(date) || !isPeriod(period)) throw badRequest('Data/turno inválidos.');
  const company = await loadCompanyOr404(companyId);
  const normalized = normalizeItems(items, company, await listProducts());

  const orderId = await withTransaction(async (db) => {
    await db.query(
      'DELETE FROM skipped_production_drafts WHERE company_id = $1 AND period = $2 AND draft_date = $3',
      [company.id, period, date]
    );
    let id: string | undefined;
    if (isUuid(existingOrderId)) {
      const { rows } = await db.query(
        `UPDATE orders SET status = 'confirmed' WHERE id = $1 AND company_id = $2 RETURNING id`,
        [existingOrderId, company.id]
      );
      id = rows[0]?.id;
      if (id) await db.query('DELETE FROM order_items WHERE order_id = $1', [id]);
    }
    if (!id) {
      const { rows } = await db.query(
        `INSERT INTO orders (company_id, order_date, period, status) VALUES ($1, $2, $3, 'confirmed') RETURNING id`,
        [company.id, date, period]
      );
      id = rows[0].id as string;
    }
    await insertOrderItems(db, id, normalized);
    return id;
  });
  const [order] = await listOrders({ orderId });
  res.json(order);
});

operationsRouter.post('/production/unconfirm', async (req, res) => {
  const { orderId } = req.body ?? {};
  if (!isUuid(orderId)) throw notFound('Pedido não encontrado.');
  const result = await query(`UPDATE orders SET status = 'pending' WHERE id = $1`, [orderId]);
  if (!result.rowCount) throw notFound('Pedido não encontrado.');
  const [order] = await listOrders({ orderId });
  res.json(order);
});

operationsRouter.delete('/production/skip', async (req, res) => {
  const b = { ...(req.query as any), ...(req.body ?? {}) };
  const { companyId, orderId, period, date } = b;
  const isDraft = b.isDraft === true || b.isDraft === 'true';
  if (!isDate(date) || !isPeriod(period)) throw badRequest('Data/turno inválidos.');
  assertCompanyId(companyId);
  await withTransaction(async (db) => {
    await db.query(
      `INSERT INTO skipped_production_drafts (company_id, period, draft_date) VALUES ($1, $2, $3)
       ON CONFLICT DO NOTHING`,
      [companyId, period, date]
    );
    if (!isDraft && isUuid(orderId)) {
      await db.query('DELETE FROM orders WHERE id = $1 AND company_id = $2', [orderId, companyId]);
    }
  });
  res.status(204).end();
});

// ================================================================== route settlement (regra 3.4)
operationsRouter.get('/route', async (req, res) => {
  const { date } = req.query;
  if (!isDate(date)) throw badRequest('Informe date=YYYY-MM-DD.');
  const queue = (await buildProductionQueue(date)).filter((q) => q.company.isRouteCustomer);
  const { rows } = await query('SELECT company_id FROM route_completions WHERE route_date = $1', [date]);
  const completedIds: string[] = rows.map((r: any) => r.company_id);

  const grouped = new Map<string, { company: QueueEntry['company']; morning?: QueueEntry; afternoon?: QueueEntry }>();
  queue.forEach((q) => {
    const entry = grouped.get(q.company.id) || { company: q.company };
    if (q.order.period === 'afternoon') entry.afternoon = q;
    else entry.morning = q;
    grouped.set(q.company.id, entry);
  });

  res.json({
    date,
    completedIds,
    customers: Array.from(grouped.values()).map((g) => ({
      ...g,
      completed: completedIds.includes(g.company.id),
    })),
  });
});

operationsRouter.post('/route/toggle', async (req, res) => {
  const { companyId, date } = req.body ?? {};
  if (!isDate(date)) throw badRequest('Data inválida.');
  assertCompanyId(companyId);
  const del = await query('DELETE FROM route_completions WHERE company_id = $1 AND route_date = $2', [
    companyId,
    date,
  ]);
  let completed = false;
  if (!del.rowCount) {
    await query('INSERT INTO route_completions (company_id, route_date) VALUES ($1, $2)', [companyId, date]);
    completed = true;
  }
  const { rows } = await query('SELECT company_id FROM route_completions WHERE route_date = $1', [date]);
  res.json({ companyId, date, completed, completedIds: rows.map((r: any) => r.company_id) });
});
