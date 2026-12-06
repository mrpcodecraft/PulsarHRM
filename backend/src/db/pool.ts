import mysql, { Pool as MysqlPool, PoolConnection, ResultSetHeader } from 'mysql2/promise';
import { Pool as PgPool, PoolClient, QueryResult, QueryResultRow } from 'pg';
import { DbConnectionConfig, DbDialect, resolveDbConfig } from '../config/env.js';

export interface DbQueryResult<T extends QueryResultRow = QueryResultRow> {
  rows: T[];
  rowCount: number | null;
}

export interface DbQueryable {
  readonly dialect: DbDialect;
  query<T extends QueryResultRow = QueryResultRow>(
    text: string,
    params?: unknown[],
  ): Promise<DbQueryResult<T>>;
}

export interface DbPool extends DbQueryable {
  connect(): Promise<DbPoolClient>;
  end(): Promise<void>;
}

export interface DbPoolClient extends DbQueryable {
  release(): void;
}

function translatePgPlaceholdersToMysql(
  sql: string,
  params: unknown[] = [],
): { sql: string; params: unknown[] } {
  const orderedParams: unknown[] = [];
  const translated = sql.replace(/\$(\d+)/g, (_match, indexStr: string) => {
    const idx = Number(indexStr) - 1;
    orderedParams.push(params[idx]);
    return '?';
  });
  return { sql: translated, params: orderedParams };
}

function normalizeMysqlResult<T extends QueryResultRow>(rawResult: unknown): DbQueryResult<T> {
  if (Array.isArray(rawResult)) {
    return {
      rows: rawResult as T[],
      rowCount: rawResult.length,
    };
  }
  const header = rawResult as ResultSetHeader | undefined;
  return {
    rows: [] as T[],
    rowCount: header?.affectedRows ?? 0,
  };
}

function toDbConfig(input: DbConnectionConfig | string): DbConnectionConfig {
  if (typeof input !== 'string') {
    return input;
  }
  return resolveDbConfig({
    DB_URL: input,
    DB_USER: '',
    DB_PASSWORD: '',
    DATABASE_URL: input,
  });
}

export function createPgPool(configInput: DbConnectionConfig | string): DbPool {
  const cfg = toDbConfig(configInput);
  const pool = new PgPool({
    host: cfg.host,
    port: cfg.port,
    database: cfg.database,
    user: cfg.user,
    password: cfg.password,
    max: 20,
    idleTimeoutMillis: 30_000,
    connectionTimeoutMillis: 5_000,
  });

  pool.on('error', (err) => {
    console.error('Unexpected PostgreSQL pool error:', err);
  });

  return {
    dialect: 'postgres',
    query: async <T extends QueryResultRow = QueryResultRow>(text: string, params?: unknown[]) => {
      const res: QueryResult<T> = await pool.query<T>(text, params);
      return { rows: res.rows, rowCount: res.rowCount };
    },
    connect: async (): Promise<DbPoolClient> => {
      const client: PoolClient = await pool.connect();
      return {
        dialect: 'postgres',
        query: async <T extends QueryResultRow = QueryResultRow>(
          text: string,
          params?: unknown[],
        ) => {
          const res: QueryResult<T> = await client.query<T>(text, params);
          return { rows: res.rows, rowCount: res.rowCount };
        },
        release: () => client.release(),
      };
    },
    end: () => pool.end(),
  };
}

export function createMysqlPool(configInput: DbConnectionConfig | string): DbPool {
  const cfg = toDbConfig(configInput);
  const pool: MysqlPool = mysql.createPool({
    host: cfg.host,
    port: cfg.port,
    user: cfg.user || 'root',
    password: cfg.password || undefined,
    database: cfg.database,
    waitForConnections: true,
    connectionLimit: 20,
    timezone: 'Z',
    charset: 'utf8mb4',
  });

  const runQuery = async <T extends QueryResultRow>(
    executor: Pick<MysqlPool | PoolConnection, 'query'>,
    text: string,
    params?: unknown[],
  ): Promise<DbQueryResult<T>> => {
    const translated = translatePgPlaceholdersToMysql(text, params);
    const [rows] = await executor.query(translated.sql, translated.params);
    return normalizeMysqlResult<T>(rows);
  };

  return {
    dialect: 'mysql',
    query: <T extends QueryResultRow = QueryResultRow>(text: string, params?: unknown[]) =>
      runQuery<T>(pool, text, params),
    connect: async (): Promise<DbPoolClient> => {
      const conn = await pool.getConnection();
      return {
        dialect: 'mysql',
        query: <T extends QueryResultRow = QueryResultRow>(text: string, params?: unknown[]) =>
          runQuery<T>(conn, text, params),
        release: () => conn.release(),
      };
    },
    end: () => pool.end(),
  };
}

export function createDbPool(configInput: DbConnectionConfig | string): DbPool {
  const cfg = toDbConfig(configInput);
  return cfg.dialect === 'mysql' ? createMysqlPool(cfg) : createPgPool(cfg);
}

export async function withTransaction<T>(
  pool: DbPool,
  fn: (client: DbQueryable) => Promise<T>,
): Promise<T> {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const result = await fn(client);
    await client.query('COMMIT');
    return result;
  } catch (err) {
    try {
      await client.query('ROLLBACK');
    } catch {
      // Preserve original error
    }
    throw err;
  } finally {
    client.release();
  }
}
