import { prisma } from '../../src/config/database';

export async function resetDatabase(): Promise<void> {
  await prisma.$executeRawUnsafe(
    'TRUNCATE TABLE "seats", "audit_logs", "idempotency_keys", "bookings", "refresh_tokens", "events", "users" RESTART IDENTITY CASCADE;'
  );
}
