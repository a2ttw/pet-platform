import { Pool, types } from 'pg';

// DATE (OID 1082) отдаём строкой YYYY-MM-DD: <input type="date"> и Zod .date() ожидают именно её.
types.setTypeParser(1082, (value: string) => value);
import { config } from '../config/env';

export const pool = new Pool({
  connectionString: config.databaseUrl,
  max: 20,
  idleTimeoutMillis: 30_000,
  connectionTimeoutMillis: 5_000,
  options: '-c statement_timeout=5000',
});

pool.on('error', (error) => {
  console.error('Unexpected PostgreSQL pool error:', error);
});

export async function query<T extends Record<string, unknown> = Record<string, unknown>>(
  text: string,
  params: unknown[] = [],
) {
  return pool.query<T>(text, params);
}
