import fsSync from 'node:fs';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { dbConfig, DbDialect } from '../config/env.js';
import { createDbPool, DbPool, withTransaction } from './pool.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

function resolveMigrationsDir(dialect: DbDialect): string {
  const candidates =
    dialect === 'mysql'
      ? [
          path.join(__dirname, 'migrations', 'mysql'),
          path.resolve(__dirname, '../../src/db/migrations/mysql'),
        ]
      : [
          path.join(__dirname, 'migrations'),
          path.resolve(__dirname, '../../src/db/migrations'),
        ];

  for (const dir of candidates) {
    if (fsSync.existsSync(dir)) {
      return dir;
    }
  }
  throw new Error(`Migrations directory not found for dialect "${dialect}"`);
}

function splitSqlStatements(sql: string): string[] {
  return sql
    .split(/;\s*(?:\r?\n|$)/)
    .map((s) => s.trim())
    .filter((s) => s.length > 0 && !s.startsWith('--'));
}

export async function runMigrations(pool: DbPool): Promise<string[]> {
  if (pool.dialect === 'mysql') {
    await pool.query(`
      CREATE TABLE IF NOT EXISTS schema_migrations (
        version VARCHAR(255) PRIMARY KEY,
        applied_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `);
  } else {
    await pool.query(`
      CREATE TABLE IF NOT EXISTS schema_migrations (
        version VARCHAR(255) PRIMARY KEY,
        applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
    `);
  }

  const migrationsDir = resolveMigrationsDir(pool.dialect);
  const entries = await fs.readdir(migrationsDir);
  const sqlFiles = entries.filter((f) => f.endsWith('.sql')).sort();

  const { rows: appliedRows } = await pool.query<{ version: string }>(
    'SELECT version FROM schema_migrations',
  );
  const appliedSet = new Set(appliedRows.map((r) => r.version));

  const newlyApplied: string[] = [];

  for (const file of sqlFiles) {
    if (appliedSet.has(file)) {
      continue;
    }

    const sql = await fs.readFile(path.join(migrationsDir, file), 'utf8');
    const statements = splitSqlStatements(sql);

    await withTransaction(pool, async (client) => {
      for (const stmt of statements) {
        await client.query(stmt);
      }
      await client.query('INSERT INTO schema_migrations (version) VALUES ($1)', [file]);
    });
    newlyApplied.push(file);
  }

  return newlyApplied;
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === path.resolve(__filename);
if (isMain) {
  const pool = createDbPool(dbConfig);
  runMigrations(pool)
    .then((applied) => {
      console.log(
        applied.length > 0
          ? `Applied migrations (${pool.dialect}): ${applied.join(', ')}`
          : `Database schema (${pool.dialect}) is already up to date.`,
      );
      return pool.end();
    })
    .catch(async (err) => {
      console.error('Migration failed:', err);
      await pool.end();
      process.exit(1);
    });
}
