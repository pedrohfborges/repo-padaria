import express from 'express';
import cors from 'cors';
import { pool } from './db.ts';
import { errorHandler } from './http.ts';
import { applySchema, seedIfEmpty } from './seed.ts';
import { coreRouter, publicRouter } from './routes/core.ts';
import { operationsRouter } from './routes/operations.ts';
import { fiscalRouter } from './routes/fiscal.ts';
import { requireAuth } from './auth.ts';

const PORT = Number(process.env.PORT || 3001);

async function waitForDatabase(retries = 30) {
  for (let i = 1; i <= retries; i++) {
    try {
      await pool.query('SELECT 1');
      return;
    } catch (err) {
      console.log(`Aguardando banco de dados (${i}/${retries})...`);
      await new Promise((r) => setTimeout(r, 2000));
    }
  }
  throw new Error('Banco de dados indisponível.');
}

async function main() {
  await waitForDatabase();
  await applySchema();
  if (await seedIfEmpty()) {
    console.log('Banco inicializado com dados padrão (usuário admin criado).');
  }

  const app = express();
  app.use(cors({ origin: process.env.CORS_ORIGIN?.split(',') || true }));
  // assinaturas e logos são enviados em Base64
  app.use(express.json({ limit: '20mb' }));

  app.get('/api/health', async (_req, res) => {
    await pool.query('SELECT 1');
    res.json({ status: 'ok', message: 'Sistema de Gestão de Padaria Online' });
  });

  app.use('/api', publicRouter);
  app.use('/api', coreRouter); // aplica requireAuth a partir daqui
  app.use('/api', requireAuth, operationsRouter);
  app.use('/api', requireAuth, fiscalRouter);
  app.use('/api', (_req, res) => {
    res.status(404).json({ error: 'Rota não encontrada.' });
  });
  app.use(errorHandler);

  app.listen(PORT, '0.0.0.0', () => console.log(`API rodando em http://0.0.0.0:${PORT}/api`));
}

main().catch((err) => {
  console.error('Falha ao iniciar a API:', err);
  process.exit(1);
});
