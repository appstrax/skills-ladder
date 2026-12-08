import mysql from 'mysql2/promise';

import { config } from './config';

export const pool = mysql.createPool({
  host: config.db.host,
  port: config.db.port,
  database: config.db.name,
  user: config.db.user,
  password: config.db.password,
  ssl: config.db.ssl ? {} : undefined,
  allowPublicKeyRetrieval: config.db.allowPublicKeyRetrieval,
  connectionLimit: 10,
  timezone: 'Z',
  charset: 'utf8mb4',
});

// Every connection works in UTC so NOW() and column defaults agree.
pool.pool.on('connection', (connection) => {
  connection.query("SET time_zone = '+00:00'");
});

/** Runs a parameterised statement (a real server-side prepared statement). */
export async function query<T = unknown>(sql: string, params: unknown[] = []): Promise<T[]> {
  const [rows] = await pool.execute(sql, params as (string | number | null)[]);
  return rows as T[];
}

export type Tx = Pick<mysql.PoolConnection, 'execute'>;

/** Runs `work` in one transaction: all of its statements apply, or none do. */
export async function transaction<T>(work: (tx: Tx) => Promise<T>): Promise<T> {
  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();
    const result = await work(connection);
    await connection.commit();
    return result;
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
}
