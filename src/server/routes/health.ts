import { Hono } from 'hono';
import { getDb } from '../db/index.js';

export const healthRoutes = new Hono();

const STARTED_AT = Date.now();

healthRoutes.get('/api/health', async (c) => {
  try {
    const db = await getDb();
    await db.queryOne<{ ok: number }>('SELECT 1 AS ok');
    return c.json({
      status: 'ok',
      database: 'ok',
      uptimeSec: Math.floor((Date.now() - STARTED_AT) / 1000),
    });
  } catch {
    return c.json({ status: 'degraded', database: 'error' }, 503);
  }
});
