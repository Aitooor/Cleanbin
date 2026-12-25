import { type SqlAdapter, type SqlRunResult, toPostgresPlaceholders } from './adapterTypes.js';

export async function createPostgresAdapter(connectionString: string): Promise<SqlAdapter> {
  const pgModule = await import('pg');
  const PoolCtor = pgModule.default?.Pool ?? pgModule.Pool;
  const pool = new PoolCtor({ connectionString, max: 10 });

  const makeRunner = (queryable: {
    query: (sql: string, values?: unknown[]) => Promise<{ rows: unknown[]; rowCount: number | null }>;
  }): SqlAdapter => ({
    dialect: 'postgres',
    async query<T = Record<string, unknown>>(sql: string, params: unknown[] = []): Promise<T[]> {
      const res = await queryable.query(toPostgresPlaceholders(sql), params);
      return res.rows as T[];
    },
    async queryOne<T = Record<string, unknown>>(sql: string, params: unknown[] = []): Promise<T | null> {
      const res = await queryable.query(toPostgresPlaceholders(sql), params);
      return (res.rows[0] as T | undefined) ?? null;
    },
    async execute(sql: string, params: unknown[] = []): Promise<SqlRunResult> {
      const res = await queryable.query(toPostgresPlaceholders(sql), params);
      return { changes: Number(res.rowCount ?? 0) };
    },
    async transaction<T>(fn: (tx: SqlAdapter) => Promise<T>): Promise<T> {
      const client = await pool.connect();
      try {
        await client.query('BEGIN');
        const txRunner: SqlAdapter = { ...makeRunner(client), transaction: (nested) => nested(txRunner) };
        const result = await fn(txRunner);
        await client.query('COMMIT');
        return result;
      } catch (error) {
        await client.query('ROLLBACK').catch(() => {});
        throw error;
      } finally {
        client.release();
      }
    },
    async close(): Promise<void> {
      await pool.end();
    },
  });

  return makeRunner(pool);
}
