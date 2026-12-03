import type { Db } from './db.ts';
import { query } from './db.ts';
import type {
  Company,
  CompanyProductSetting,
  Order,
  OrderItem,
  Product,
  RecurringOrderConfig,
  SystemSettings,
  User,
} from '../../types.ts';

const iso = (v: Date | string | null | undefined) =>
  v ? (v instanceof Date ? v.toISOString() : v) : undefined;

// ---------------------------------------------------------------- settings
export const mapSettings = (r: any): SystemSettings => ({
  companyName: r.company_name,
  logoUrl: r.logo_url || '',
  address: r.address,
  phone: r.phone,
  email: r.email,
  cnpj: r.cnpj,
  ie: r.ie || '',
  crt: r.crt || '1',
  nextNF: r.next_nf,
  serie: r.serie,
});

export async function getSettings(db: Db = { query } as Db): Promise<SystemSettings> {
  const { rows } = await db.query('SELECT * FROM system_settings WHERE id = 1');
  return mapSettings(rows[0]);
}

// ---------------------------------------------------------------- users
export const mapUser = (r: any): User => ({
  id: r.id,
  name: r.name,
  email: r.email,
  role: r.role,
  createdAt: iso(r.created_at)!,
});

// ---------------------------------------------------------------- products
export const mapProduct = (r: any): Product => ({
  id: r.id,
  name: r.name,
  gramsPerUnit: r.grams_per_unit,
  ncm: r.ncm,
  cfop: r.cfop,
});

export async function listProducts(): Promise<Product[]> {
  const { rows } = await query('SELECT * FROM products ORDER BY name');
  return rows.map(mapProduct);
}

// ---------------------------------------------------------------- orders
const mapOrderItem = (r: any): OrderItem => ({
  id: r.id,
  productName: r.product_name,
  quantity: r.quantity,
  price: r.unit_price,
  billedByWeight: r.billed_by_weight,
  ...(r.kg_price != null ? { kgPrice: r.kg_price } : {}),
  ...(r.grams_per_unit != null ? { gramsPerUnit: r.grams_per_unit } : {}),
});

const mapOrder = (r: any, items: OrderItem[]): Order & { companyId: string } => ({
  id: r.id,
  companyId: r.company_id,
  date: r.order_date,
  items,
  status: r.status,
  isDoorSale: r.is_door_sale,
  ...(r.period ? { period: r.period } : {}),
  ...(r.seller_signature
    ? { sellerSignature: r.seller_signature, sellerSignatureTime: iso(r.seller_signature_time) }
    : {}),
  ...(r.buyer_signature
    ? { buyerSignature: r.buyer_signature, buyerSignatureTime: iso(r.buyer_signature_time) }
    : {}),
});

export interface OrderFilter {
  companyId?: string;
  orderId?: string;
  startDate?: string;
  endDate?: string;
  status?: 'pending' | 'confirmed';
  isDoorSale?: boolean;
}

export async function listOrders(
  filter: OrderFilter = {},
  db: Db = { query } as Db
): Promise<(Order & { companyId: string })[]> {
  const where: string[] = [];
  const params: unknown[] = [];
  const add = (sql: string, val: unknown) => {
    params.push(val);
    where.push(sql.replace('?', `$${params.length}`));
  };
  if (filter.companyId) add('company_id = ?', filter.companyId);
  if (filter.orderId) add('id = ?', filter.orderId);
  if (filter.startDate) add('order_date >= ?', filter.startDate);
  if (filter.endDate) add('order_date <= ?', filter.endDate);
  if (filter.status) add('status = ?', filter.status);
  if (filter.isDoorSale !== undefined) add('is_door_sale = ?', filter.isDoorSale);

  const { rows: orderRows } = await db.query(
    `SELECT * FROM orders ${where.length ? 'WHERE ' + where.join(' AND ') : ''}
     ORDER BY order_date DESC, created_at DESC`,
    params
  );
  if (orderRows.length === 0) return [];

  const ids = orderRows.map((o: any) => o.id);
  const { rows: itemRows } = await db.query(
    'SELECT * FROM order_items WHERE order_id = ANY($1::uuid[]) ORDER BY ctid',
    [ids]
  );
  const itemsByOrder = new Map<string, OrderItem[]>();
  itemRows.forEach((it: any) => {
    const list = itemsByOrder.get(it.order_id) || [];
    list.push(mapOrderItem(it));
    itemsByOrder.set(it.order_id, list);
  });
  return orderRows.map((o: any) => mapOrder(o, itemsByOrder.get(o.id) || []));
}

export async function insertOrderItems(db: Db, orderId: string, items: OrderItem[]) {
  for (const it of items) {
    await db.query(
      `INSERT INTO order_items
         (order_id, product_name, quantity, unit_price, billed_by_weight, kg_price, grams_per_unit)
       VALUES ($1, $2, $3, $4, $5, $6, $7)`,
      [
        orderId,
        it.productName,
        it.quantity,
        it.price ?? 0,
        Boolean(it.billedByWeight),
        it.kgPrice ?? null,
        it.gramsPerUnit ?? null,
      ]
    );
  }
}

// ---------------------------------------------------------------- companies
const mapCompanyBase = (r: any): Omit<Company, 'orders'> => ({
  id: r.id,
  name: r.name,
  type: r.type,
  cnpj: r.cnpj || '',
  cpf: r.cpf || '',
  inscricaoEstadual: r.inscricao_estadual || '',
  address: r.address,
  number: r.number || '',
  bairro: r.bairro || '',
  cep: r.cep,
  municipio: r.municipio || '',
  uf: r.uf || '',
  phone: r.phone,
  logoUrl: r.logo_url || '',
  doorSale: r.door_sale,
  orderScheduling: r.order_scheduling,
  emiteNF: r.emite_nf,
  isRouteCustomer: r.is_route_customer,
});

export async function listCompanies(
  opts: { companyId?: string; includeOrders?: boolean } = {},
  db: Db = { query } as Db
): Promise<Company[]> {
  const includeOrders = opts.includeOrders ?? true;
  const params = opts.companyId ? [opts.companyId] : [];
  const cond = opts.companyId ? 'WHERE id = $1' : '';
  const condFk = opts.companyId ? 'WHERE company_id = $1' : '';

  const { rows: companyRows } = await db.query(
    `SELECT * FROM companies ${cond} ORDER BY name`,
    params
  );
  if (companyRows.length === 0) return [];

  const { rows: settingRows } = await db.query(
    `SELECT * FROM company_product_settings ${condFk}`,
    params
  );
  const { rows: recRows } = await db.query(
    `SELECT * FROM recurring_orders ${condFk} ORDER BY period DESC`,
    params
  );
  const { rows: recItemRows } = await db.query(
    `SELECT ri.* FROM recurring_order_items ri
       JOIN recurring_orders r ON r.id = ri.recurring_order_id
       ${opts.companyId ? 'WHERE r.company_id = $1' : ''}
       ORDER BY ri.ctid`,
    params
  );
  const orders = includeOrders
    ? await listOrders(opts.companyId ? { companyId: opts.companyId } : {}, db)
    : [];

  const settingsBy = new Map<string, CompanyProductSetting[]>();
  settingRows.forEach((s: any) => {
    const list = settingsBy.get(s.company_id) || [];
    list.push({
      productId: s.product_id,
      buys: s.buys,
      price: s.price,
      priceUnit: s.price_unit,
    });
    settingsBy.set(s.company_id, list);
  });

  const recItemsBy = new Map<string, { productName: string; quantity: number }[]>();
  recItemRows.forEach((ri: any) => {
    const list = recItemsBy.get(ri.recurring_order_id) || [];
    list.push({ productName: ri.product_name, quantity: ri.quantity });
    recItemsBy.set(ri.recurring_order_id, list);
  });

  const recBy = new Map<string, RecurringOrderConfig[]>();
  recRows.forEach((r: any) => {
    const list = recBy.get(r.company_id) || [];
    list.push({
      period: r.period,
      items: recItemsBy.get(r.id) || [],
      recurrence: {
        type: r.recurrence_type,
        ...(r.days_of_week ? { daysOfWeek: r.days_of_week } : {}),
      },
    });
    recBy.set(r.company_id, list);
  });

  const ordersBy = new Map<string, Order[]>();
  orders.forEach(({ companyId, ...o }) => {
    const list = ordersBy.get(companyId) || [];
    list.push(o);
    ordersBy.set(companyId, list);
  });

  return companyRows.map((r: any) => ({
    ...mapCompanyBase(r),
    productSettings: settingsBy.get(r.id) || [],
    recurringOrders: recBy.get(r.id) || [],
    orders: ordersBy.get(r.id) || [],
  }));
}

export async function getCompany(id: string, db?: Db): Promise<Company | null> {
  const list = await listCompanies({ companyId: id }, db);
  return list[0] || null;
}

export async function replaceProductSettings(
  db: Db,
  companyId: string,
  settings: CompanyProductSetting[]
) {
  await db.query('DELETE FROM company_product_settings WHERE company_id = $1', [companyId]);
  for (const s of settings) {
    await db.query(
      `INSERT INTO company_product_settings (company_id, product_id, buys, price, price_unit)
       VALUES ($1, $2, $3, $4, $5)`,
      [companyId, s.productId, Boolean(s.buys), Number(s.price) || 0, s.priceUnit === 'KG' ? 'KG' : 'UNID']
    );
  }
}

export async function replaceRecurringOrders(
  db: Db,
  companyId: string,
  configs: RecurringOrderConfig[]
) {
  await db.query('DELETE FROM recurring_orders WHERE company_id = $1', [companyId]);
  for (const cfg of configs) {
    const { rows } = await db.query(
      `INSERT INTO recurring_orders (company_id, period, recurrence_type, days_of_week)
       VALUES ($1, $2, $3, $4) RETURNING id`,
      [
        companyId,
        cfg.period,
        cfg.recurrence?.type || 'daily',
        cfg.recurrence?.daysOfWeek?.length ? cfg.recurrence.daysOfWeek : null,
      ]
    );
    for (const it of cfg.items || []) {
      if (!it.productName || !(Number(it.quantity) > 0)) continue;
      await db.query(
        `INSERT INTO recurring_order_items (recurring_order_id, product_name, quantity)
         VALUES ($1, $2, $3)`,
        [rows[0].id, it.productName, Math.round(Number(it.quantity))]
      );
    }
  }
}
