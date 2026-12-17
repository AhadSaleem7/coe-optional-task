import { connectDatabase, disconnectDatabase } from '../config/db.js';
import { seedDatabase } from '../services/seed.js';
import { initializeRag, getRagStatus } from '../services/rag.js';
import { logServer, logServerError } from '../utils/logger.js';

async function main(): Promise<void> {
  const reset = process.argv.includes('--reset');
  await connectDatabase();
  await seedDatabase({ reset });
  await initializeRag();
  logServer('Seed complete.', { reset, rag: getRagStatus() });
  await disconnectDatabase();
}

main().catch(async (error) => {
  logServerError('Seed failed.', error);
  await disconnectDatabase().catch(() => undefined);
  process.exitCode = 1;
});
