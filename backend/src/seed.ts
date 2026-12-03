import fs from 'fs';
import path from 'path';
import bcrypt from 'bcryptjs';
import { pool, withTransaction, type Db } from './db.ts';
import { insertOrderItems, replaceProductSettings, replaceRecurringOrders } from './repo.ts';

const SCHEMA_PATH =
  process.env.SCHEMA_PATH || path.resolve(import.meta.dirname, '../../database.sql');

const ADMIN_EMAIL = process.env.ADMIN_EMAIL || 'admin@padaria.com';
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || 'admin';

const localDate = (offsetDays = 0) => {
  const d = new Date();
  d.setDate(d.getDate() + offsetDays);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
    d.getDate()
  ).padStart(2, '0')}`;
};

export async function applySchema() {
  const sql = fs.readFileSync(SCHEMA_PATH, 'utf8');
  await pool.query(sql);
}

/** Popula dados iniciais (mesmos do frontend original) somente se o banco estiver vazio. */
export async function seedIfEmpty(db?: Db) {
  const run = async (c: Db) => {
    const { rows } = await c.query('SELECT COUNT(*)::int AS n FROM users');
    if (rows[0].n > 0) return false;
    await seedData(c);
    return true;
  };
  return db ? run(db) : withTransaction(run);
}

async function seedData(db: Db) {
  await db.query(
    `INSERT INTO system_settings (id, company_name, logo_url, address, phone, email, cnpj, ie, crt, next_nf, serie)
     VALUES (1, 'Engenho do Pão', '/src/assets/images/bakery_brand_logo_1796251717664.jpg',
             'Rua Principal, 123', '(31)99999-9999', 'contato@engenhodopao.com.br',
             '00.000.000/0001-00', '0019419260070', '1', 3812, 1)
     ON CONFLICT (id) DO NOTHING`
  );

  const hash = await bcrypt.hash(ADMIN_PASSWORD, 10);
  await db.query(
    `INSERT INTO users (name, email, password_hash, role) VALUES ('Administrador', $1, $2, 'admin')`,
    [ADMIN_EMAIL.toLowerCase(), hash]
  );

  await db.query(
    `INSERT INTO products (id, name, grams_per_unit, ncm, cfop) VALUES
       ('0000000000001', 'Pão Francês', 50, '19059090', '5102'),
       ('0000000000002', 'Pão de Queijo', 50, '19059090', '5102'),
       ('0000000000003', 'Pão de Leite', 55, '19059090', '5102')
     ON CONFLICT (id) DO NOTHING`
  );

  const { rows } = await db.query(
    `INSERT INTO companies
       (name, type, cnpj, inscricao_estadual, address, number, bairro, cep, municipio, uf, phone,
        logo_url, emite_nf, is_route_customer, door_sale, order_scheduling)
     VALUES ('Padaria Doce Pão', 'PJ', '15.320.346/0001-44', '213123123', 'Rua das Flores', 'S/N',
             'Centro', '01234-567', 'Belo Horizonte', 'MG', '(11)98765-4321', '', TRUE, TRUE, TRUE, TRUE)
     RETURNING id`
  );
  const companyId = rows[0].id;

  await replaceProductSettings(db, companyId, [
    { productId: '0000000000001', buys: true, price: 0.75, priceUnit: 'UNID' },
    { productId: '0000000000002', buys: true, price: 5.5, priceUnit: 'UNID' },
  ]);

  await replaceRecurringOrders(db, companyId, [
    {
      period: 'morning',
      items: [{ productName: 'Pão Francês', quantity: 50 }],
      recurrence: { type: 'daily' },
    },
    {
      period: 'afternoon',
      items: [
        { productName: 'Pão Francês', quantity: 15 },
        { productName: 'Pão de Queijo', quantity: 20 },
      ],
      recurrence: { type: 'weekdays' },
    },
  ]);

  const seedOrders = [
    { date: localDate(-1), period: 'morning', items: [['Pão Francês', 50, 0.75]] },
    { date: localDate(0), period: 'morning', items: [['Pão Francês', 50, 0.75]] },
    {
      date: localDate(0),
      period: 'afternoon',
      items: [
        ['Pão Francês', 15, 0.75],
        ['Pão de Queijo', 20, 5.5],
      ],
    },
  ] as const;

  for (const o of seedOrders) {
    const { rows: ord } = await db.query(
      `INSERT INTO orders (company_id, order_date, period, status) VALUES ($1, $2, $3, 'confirmed') RETURNING id`,
      [companyId, o.date, o.period]
    );
    await insertOrderItems(
      db,
      ord[0].id,
      o.items.map(([productName, quantity, price]) => ({
        id: '',
        productName,
        quantity,
        price,
        billedByWeight: false,
        gramsPerUnit: 50,
      }))
    );
  }
}

/** Apaga todos os dados e recria a carga inicial ("Restaurar dados" no menu). */
export async function resetAllData() {
  await withTransaction(async (db) => {
    await db.query(
      `TRUNCATE nfe_emissions, route_completions, skipped_production_drafts, order_items, orders,
                recurring_order_items, recurring_orders, company_product_settings, companies,
                products, users, system_settings CASCADE`
    );
    await seedData(db);
  });
}
