import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { query, withTransaction } from '../db.ts';
import { requireAdmin, requireAuth, signToken } from '../auth.ts';
import { badRequest, HttpError, notFound } from '../http.ts';
import { getSettings, mapProduct, mapSettings, mapUser, listProducts } from '../repo.ts';
import { resetAllData } from '../seed.ts';

export const publicRouter = Router();
export const coreRouter = Router();

// ------------------------------------------------------------------ auth
publicRouter.post('/auth/login', async (req, res) => {
  const login = String(req.body?.email ?? req.body?.username ?? '').trim().toLowerCase();
  const password = String(req.body?.password ?? '');
  if (!login || !password) throw badRequest('Informe usuário e senha.');

  // Aceita o e-mail completo ou apenas o usuário (parte antes do @), ex.: "admin".
  const { rows } = await query(
    `SELECT * FROM users
      WHERE LOWER(email) = $1 OR ($1 NOT LIKE '%@%' AND split_part(LOWER(email), '@', 1) = $1)
      ORDER BY (LOWER(email) = $1) DESC, created_at
      LIMIT 1`,
    [login]
  );
  const row = rows[0];
  if (!row || !(await bcrypt.compare(password, row.password_hash))) {
    throw new HttpError(401, 'Usuário ou senha inválidos.');
  }
  const user = mapUser(row);
  res.json({ token: signToken({ id: user.id, email: user.email, role: user.role }), user });
});

// Configurações do emitente são públicas (nome/logo exibidos na tela de login)
publicRouter.get('/settings', async (_req, res) => {
  res.json(await getSettings());
});

coreRouter.use(requireAuth);

coreRouter.get('/auth/me', async (req, res) => {
  const { rows } = await query('SELECT * FROM users WHERE id = $1', [req.user!.id]);
  if (!rows[0]) throw new HttpError(401, 'Usuário não encontrado.');
  res.json(mapUser(rows[0]));
});

coreRouter.put('/auth/password', async (req, res) => {
  const { currentPassword, newPassword } = req.body ?? {};
  if (!newPassword || String(newPassword).length < 4) {
    throw badRequest('A nova senha deve ter ao menos 4 caracteres.');
  }
  const { rows } = await query('SELECT password_hash FROM users WHERE id = $1', [req.user!.id]);
  if (!rows[0] || !(await bcrypt.compare(String(currentPassword ?? ''), rows[0].password_hash))) {
    throw badRequest('Senha atual incorreta.');
  }
  await query('UPDATE users SET password_hash = $1 WHERE id = $2', [
    await bcrypt.hash(String(newPassword), 10),
    req.user!.id,
  ]);
  res.status(204).end();
});

// ------------------------------------------------------------------ settings
coreRouter.put('/settings', requireAdmin, async (req, res) => {
  const s = req.body ?? {};
  if (!s.companyName || !s.cnpj) throw badRequest('Nome e CNPJ do emitente são obrigatórios.');
  const { rows } = await query(
    `UPDATE system_settings SET
       company_name = $1, logo_url = $2, address = $3, phone = $4, email = $5,
       cnpj = $6, ie = $7, crt = $8, next_nf = $9, serie = 1, updated_at = NOW()
     WHERE id = 1 RETURNING *`,
    [
      s.companyName,
      s.logoUrl || null,
      s.address || '',
      s.phone || '',
      s.email || '',
      s.cnpj,
      s.ie || null,
      s.crt || '1',
      Math.max(1, Math.floor(Number(s.nextNF) || 1)),
    ]
  );
  res.json(mapSettings(rows[0]));
});

// ------------------------------------------------------------------ users
coreRouter.get('/users', async (_req, res) => {
  const { rows } = await query('SELECT * FROM users ORDER BY created_at');
  res.json(rows.map(mapUser));
});

coreRouter.post('/users', requireAdmin, async (req, res) => {
  const { name, email, password, role } = req.body ?? {};
  if (!name || !email) throw badRequest('Nome e e-mail são obrigatórios.');
  if (!password || String(password).length < 4) {
    throw badRequest('A senha deve ter ao menos 4 caracteres.');
  }
  const { rows } = await query(
    `INSERT INTO users (name, email, password_hash, role) VALUES ($1, $2, $3, $4) RETURNING *`,
    [
      String(name).trim(),
      String(email).trim().toLowerCase(),
      await bcrypt.hash(String(password), 10),
      role === 'admin' ? 'admin' : 'user',
    ]
  );
  res.status(201).json(mapUser(rows[0]));
});

coreRouter.delete('/users/:id', requireAdmin, async (req, res) => {
  if (req.params.id === req.user!.id) throw badRequest('Você não pode remover o próprio usuário.');
  const { rows } = await query(
    `SELECT COUNT(*) FILTER (WHERE role = 'admin')::int AS admins,
            BOOL_OR(id::text = $1 AND role = 'admin') AS target_admin
       FROM users`,
    [req.params.id]
  );
  if (rows[0].target_admin && rows[0].admins <= 1) {
    throw badRequest('É necessário manter ao menos um administrador.');
  }
  const result = await query('DELETE FROM users WHERE id::text = $1', [req.params.id]);
  if (!result.rowCount) throw notFound('Usuário não encontrado.');
  res.status(204).end();
});

// ------------------------------------------------------------------ products
const productPayload = (b: any) => {
  const name = String(b?.name ?? '').trim();
  if (!name) throw badRequest('O nome do produto é obrigatório.');
  const grams = Math.floor(Number(b?.gramsPerUnit) || 50);
  return {
    name,
    gramsPerUnit: grams > 0 ? grams : 50,
    ncm: String(b?.ncm || '19059090').replace(/\D/g, '') || '19059090',
    cfop: String(b?.cfop || '5102').replace(/\D/g, '') || '5102',
  };
};

coreRouter.get('/products', async (_req, res) => {
  res.json(await listProducts());
});

coreRouter.post('/products', async (req, res) => {
  const p = productPayload(req.body);
  const id = Date.now().toString().padStart(13, '0').slice(-13);
  const { rows } = await query(
    `INSERT INTO products (id, name, grams_per_unit, ncm, cfop) VALUES ($1, $2, $3, $4, $5) RETURNING *`,
    [id, p.name, p.gramsPerUnit, p.ncm, p.cfop]
  );
  res.status(201).json(mapProduct(rows[0]));
});

coreRouter.put('/products/:id', async (req, res) => {
  const p = productPayload(req.body);
  const updated = await withTransaction(async (db) => {
    const { rows: prev } = await db.query('SELECT name FROM products WHERE id = $1', [req.params.id]);
    if (!prev[0]) throw notFound('Produto não encontrado.');
    const { rows } = await db.query(
      `UPDATE products SET name = $1, grams_per_unit = $2, ncm = $3, cfop = $4, updated_at = NOW()
        WHERE id = $5 RETURNING *`,
      [p.name, p.gramsPerUnit, p.ncm, p.cfop, req.params.id]
    );
    // Renomeio propaga para a configuração de recorrência (itens referenciam o nome)
    if (prev[0].name !== p.name) {
      await db.query('UPDATE recurring_order_items SET product_name = $1 WHERE product_name = $2', [
        p.name,
        prev[0].name,
      ]);
    }
    return rows[0];
  });
  res.json(mapProduct(updated));
});

coreRouter.delete('/products/:id', async (req, res) => {
  const result = await query('DELETE FROM products WHERE id = $1', [req.params.id]);
  if (!result.rowCount) throw notFound('Produto não encontrado.');
  res.status(204).end();
});

// ------------------------------------------------------------------ admin
coreRouter.post('/admin/reset', requireAdmin, async (_req, res) => {
  await resetAllData();
  res.status(204).end();
});
