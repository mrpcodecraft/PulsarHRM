import { createApp } from './app.js';
import { dbConfig, env } from './config/env.js';
import { runMigrations } from './db/migrate.js';
import { createDbPool } from './db/pool.js';

async function bootstrap(): Promise<void> {
  const pool = createDbPool(dbConfig);

  try {
    const applied = await runMigrations(pool);
    if (applied.length > 0) {
      console.log(`Applied database migrations: ${applied.join(', ')}`);
    }
  } catch (err) {
    console.error('Database migration failed on startup:', err);
    await pool.end();
    process.exit(1);
  }

  const app = createApp(pool);
  const server = app.listen(env.PORT, () => {
    console.log(`PulseHR API listening on http://localhost:${env.PORT}`);
  });

  const shutdown = async () => {
    console.log('Shutting down PulseHR API...');
    server.close(async () => {
      await pool.end();
      process.exit(0);
    });
  };

  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

bootstrap();
