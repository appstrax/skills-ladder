import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';

import mysql from 'mysql2/promise';

import { config } from './config';

const MOCKDATA_DIR = path.resolve(__dirname, '../db/mockdata');

/** Every mock account uses this email domain; deleting them cascades to everything they own. */
export const MOCK_EMAIL_DOMAIN = 'mockdata.test';

/** Loads `db/mockdata/*.sql` (after clearing old mock data), or only clears it. Local use only. */
export async function loadMockData(clearOnly = false): Promise<string[]> {
  if (config.isProduction) throw new Error('Mock data never runs in production.');
  if (/_test$/.test(config.db.name))
    throw new Error('Mock data does not run on the test database.');

  const connection = await mysql.createConnection({
    host: config.db.host,
    port: config.db.port,
    database: config.db.name,
    user: config.db.user,
    password: config.db.password,
    ssl: config.db.ssl ? {} : undefined,
    multipleStatements: true,
  });
  const ran: string[] = [];
  try {
    await connection.query("SET time_zone = '+00:00'");
    await connection.execute('DELETE FROM users WHERE email LIKE ?', [`%@${MOCK_EMAIL_DOMAIN}`]);
    if (clearOnly) return ran;
    const files = (await readdir(MOCKDATA_DIR)).filter((f) => f.endsWith('.sql')).sort();
    for (const file of files) {
      await connection.query(await readFile(path.join(MOCKDATA_DIR, file), 'utf8'));
      ran.push(file);
    }
  } finally {
    await connection.end();
  }
  return ran;
}

if (require.main === module) {
  const clear = process.argv.includes('--clear');
  loadMockData(clear)
    .then((ran) => {
      console.log(clear ? 'Mock data removed.' : `Mock data loaded: ${ran.join(', ')}`);
    })
    .catch((error: Error) => {
      console.error(`Mock data failed: ${error.message}`);
      process.exitCode = 1;
    });
}
