import { prisma } from '../../src/config/database';

export async function resetDatabase(): Promise<void> {
  await prisma.$executeRawUnsafe(
    'TRUNCATE TABLE "bookings", "refresh_tokens", "events", "users" RESTART IDENTITY CASCADE;'
  );
}
