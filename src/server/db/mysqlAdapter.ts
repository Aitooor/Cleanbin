import type { SqlAdapter, SqlRunResult } from './adapterTypes.js';

export async function createMysqlAdapter(uri: string): Promise<SqlAdapter> {
  const mysql = await import('mysql2/promise');
  const pool = mysql.createPool({ uri, connectionLimit: 10, waitForConnections: true });

  const makeRunner = (conn: {
    query: (sql: string, values?: any[]) => Promise<[unknown, unknown]>;
  }): SqlAdapter => ({
    dialect: 'mysql',
    async query<T = Record<string, unknown>>(sql: string, params: unknown[] = []): Promise<T[]> {
      const [rows] = await conn.query(sql, params);
      return (Array.isArray(rows) ? rows : []) as T[];
    },
    async queryOne<T = Record<string, unknown>>(sql: string, params: unknown[] = []): Promise<T | null> {
      const [rows] = await conn.query(sql, params);
      return Array.isArray(rows) && rows.length > 0 ? (rows[0] as T) : null;
    },
    async execute(sql: string, params: unknown[] = []): Promise<SqlRunResult> {
      const [result] = await conn.query(sql, params);
      const affected = (result as { affectedRows?: number } | undefined)?.affectedRows ?? 0;
      return { changes: Number(affected) };
    },
    async transaction<T>(fn: (tx: SqlAdapter) => Promise<T>): Promise<T> {
      const connection = await pool.getConnection();
      try {
        await connection.beginTransaction();
        const txRunner: SqlAdapter = { ...makeRunner(connection), transaction: (nested) => nested(txRunner) };
        const out = await fn(txRunner);
        await connection.commit();
        return out;
      } catch (error) {
        await connection.rollback().catch(() => {});
        throw error;
      } finally {
        connection.release();
      }
    },
    async close(): Promise<void> {
      await pool.end();
    },
  });

  return makeRunner(pool);
}
