import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';

import mysql from 'mysql2/promise';

import { seedCatalogue, seedOnboarding } from './catalogue';
import { config } from './config';
import { pool } from './db';

const MIGRATIONS_DIR = path.resolve(__dirname, '../db/migrations');

/**
 * Applies unapplied `db/migrations/*.sql` files in name order, fills an empty catalogue with the
 * defaults, and returns what it did.
 */
export async function migrate(): Promise<string[]> {
  const connection = await mysql.createConnection({
    host: config.db.host,
    port: config.db.port,
    database: config.db.name,
    user: config.db.user,
    password: config.db.password,
    ssl: config.db.ssl ? {} : undefined,
    multipleStatements: true,
  });
  const applied: string[] = [];
  try {
    await connection.query("SET time_zone = '+00:00'");
    await connection.query(
      `CREATE TABLE IF NOT EXISTS schema_migrations (
         name VARCHAR(255) NOT NULL,
         applied_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
         PRIMARY KEY (name)
       ) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4`
    );
    const [rows] = await connection.query('SELECT name FROM schema_migrations');
    const done = new Set((rows as { name: string }[]).map((r) => r.name));

    const files = (await readdir(MIGRATIONS_DIR)).filter((f) => f.endsWith('.sql')).sort();
    for (const file of files) {
      if (done.has(file)) continue;
      const sql = await readFile(path.join(MIGRATIONS_DIR, file), 'utf8');
      // MySQL commits DDL immediately, so record the file only after it succeeded.
      await connection.query(sql);
      await connection.execute('INSERT INTO schema_migrations (name) VALUES (?)', [file]);
      applied.push(file);
    }
  } finally {
    await connection.end();
  }
  // An empty catalogue gets the default courses and ladders, once.
  if (await seedCatalogue()) applied.push('default catalogue');
  if (await seedOnboarding()) applied.push('default onboarding courses');
  return applied;
}

if (require.main === module) {
  migrate()
    .then((applied) => {
      console.log(applied.length ? `Applied: ${applied.join(', ')}` : 'Nothing to apply.');
    })
    .catch((error: Error) => {
      console.error(`Migration failed: ${error.message}`);
      process.exitCode = 1;
    })
    .finally(() => pool.end());
}
