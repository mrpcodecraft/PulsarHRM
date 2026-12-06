import crypto from 'node:crypto';
import { DataType, newDb } from 'pg-mem';
import { QueryResult, QueryResultRow } from 'pg';
import { runMigrations } from '../../db/migrate.js';
import { DbPool, DbPoolClient } from '../../db/pool.js';

export async function createTestDb(): Promise<DbPool> {
  const mem = newDb({ autoCreateForeignKeyIndices: true });

  mem.public.registerFunction({
    name: 'gen_random_uuid',
    returns: DataType.uuid,
    impure: true,
    implementation: () => crypto.randomUUID(),
  });

  const pgAdapter = mem.adapters.createPg();
  const pool = new pgAdapter.Pool();

  const db: DbPool = {
    dialect: 'postgres',
    query: <T extends QueryResultRow = QueryResultRow>(text: string, params?: unknown[]) =>
      pool.query(text, params) as Promise<QueryResult<T>>,
    connect: async (): Promise<DbPoolClient> => {
      const client = await pool.connect();
      return {
        dialect: 'postgres',
        query: <T extends QueryResultRow = QueryResultRow>(text: string, params?: unknown[]) =>
          client.query(text, params) as Promise<QueryResult<T>>,
        release: () => client.release(),
      };
    },
    end: () => pool.end(),
  };

  await runMigrations(db);
  return db;
}
