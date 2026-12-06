import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import { z } from 'zod';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const backendEnvPath = path.resolve(__dirname, '../../.env');

if (fs.existsSync(backendEnvPath)) {
  dotenv.config({ path: backendEnvPath });
} else {
  dotenv.config();
}

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().positive().default(4000),
  DB_URL: z.string().min(1).default('mysql://127.0.0.1:3306/hrm_db'),
  DB_USER: z.string().default('root'),
  DB_PASSWORD: z.string().default(''),
  DATABASE_URL: z.string().optional(),
  JWT_ACCESS_SECRET: z
    .string()
    .min(16)
    .default('dev-access-secret-change-in-production-32chars'),
  JWT_REFRESH_SECRET: z
    .string()
    .min(16)
    .default('dev-refresh-secret-change-in-production-32chars'),
  JWT_ACCESS_EXPIRES_IN: z.string().default('15m'),
  JWT_REFRESH_EXPIRES_DAYS: z.coerce.number().int().positive().default(7),
  CORS_ORIGIN: z.string().default('http://localhost:5173'),
  COOKIE_SECURE: z
    .enum(['true', 'false'])
    .optional()
    .transform((v) => v === 'true'),
});

const parsed = envSchema.safeParse(process.env);
if (!parsed.success) {
  console.error('Invalid environment configuration:', parsed.error.flatten().fieldErrors);
  throw new Error('Invalid environment configuration');
}

if (parsed.data.NODE_ENV === 'production') {
  if (
    parsed.data.JWT_ACCESS_SECRET.startsWith('dev-') ||
    parsed.data.JWT_REFRESH_SECRET.startsWith('dev-')
  ) {
    throw new Error('Production environment requires explicit JWT_ACCESS_SECRET and JWT_REFRESH_SECRET');
  }
}

export type DbDialect = 'postgres' | 'mysql';

export interface DbConnectionConfig {
  dialect: DbDialect;
  host: string;
  port: number;
  database: string;
  user: string;
  password: string;
}

export function getDbDialect(databaseUrl: string): DbDialect {
  const lower = databaseUrl.trim().toLowerCase();
  if (lower.startsWith('mysql://') || lower.startsWith('mysql2://')) {
    return 'mysql';
  }
  return 'postgres';
}

export function resolveDbConfig(source: {
  DB_URL: string;
  DB_USER: string;
  DB_PASSWORD: string;
  DATABASE_URL?: string;
}): DbConnectionConfig {
  const rawUrl = source.DATABASE_URL?.trim() || source.DB_URL.trim();
  const parsedUrl = new URL(rawUrl);
  const dialect = getDbDialect(rawUrl);
  const defaultPort = dialect === 'mysql' ? 3306 : 5432;

  const urlUser = parsedUrl.username ? decodeURIComponent(parsedUrl.username) : '';
  const urlPassword = parsedUrl.password ? decodeURIComponent(parsedUrl.password) : '';

  return {
    dialect,
    host: parsedUrl.hostname || '127.0.0.1',
    port: parsedUrl.port ? Number(parsedUrl.port) : defaultPort,
    database: parsedUrl.pathname.replace(/^\//, '') || 'hrm_db',
    user: urlUser || source.DB_USER,
    password: source.DATABASE_URL ? urlPassword || source.DB_PASSWORD : source.DB_PASSWORD || urlPassword,
  };
}

export const env = parsed.data;
export const dbConfig = resolveDbConfig(env);
