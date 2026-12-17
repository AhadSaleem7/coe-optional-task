import { app } from './app.js';
import { env } from './config/env.js';
import { connectDatabase, disconnectDatabase } from './config/db.js';
import { seedDatabase } from './services/seed.js';
import { initializeRag } from './services/rag.js';
import { logServer, logServerError } from './utils/logger.js';

async function start(): Promise<void> {
  await connectDatabase();
  logServer('MongoDB connected.');

  await seedDatabase();
  await initializeRag();

  const server = app.listen(env.PORT, () => {
    logServer('PeoplePulse server listening.', {
      port: env.PORT,
      model: env.GEMINI_MODEL,
      clientOrigin: env.CLIENT_ORIGIN,
    });
  });

  const shutdown = async (signal: string): Promise<void> => {
    logServer('Shutting down.', { signal });
    server.close(async () => {
      await disconnectDatabase();
      process.exit(0);
    });
  };

  process.on('SIGINT', () => void shutdown('SIGINT'));
  process.on('SIGTERM', () => void shutdown('SIGTERM'));
}

start().catch((error) => {
  logServerError('Server failed to start.', error);
  process.exitCode = 1;
});
