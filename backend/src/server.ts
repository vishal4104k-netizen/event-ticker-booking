import { createApp } from './app';
import { env } from './config/environment';
import { disconnectDatabase } from './config/database';
import { disconnectRedis } from './config/redis';
import { closeSocketServer, initSocketServer } from './sockets/seatSocket';
import { releaseExpiredSeatHolds } from './modules/seats/seats.service';

const app = createApp();

const server = app.listen(env.PORT, () => {
  console.log(`Server listening on port ${env.PORT} (${env.NODE_ENV})`);
});

initSocketServer(server);

const holdCleanupTimer = setInterval(() => {
  void releaseExpiredSeatHolds().catch(() => undefined);
}, 30_000);

async function shutdown(signal: string): Promise<void> {
  console.log(`Received ${signal}, shutting down gracefully...`);
  clearInterval(holdCleanupTimer);
  await closeSocketServer();
  server.close(async () => {
    await Promise.all([disconnectDatabase(), disconnectRedis()]);
    process.exit(0);
  });
}

process.on('SIGINT', () => {
  void shutdown('SIGINT');
});

process.on('SIGTERM', () => {
  void shutdown('SIGTERM');
});
