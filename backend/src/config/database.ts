import { PrismaClient } from '@prisma/client';
import { env } from './environment';

declare global {
  // eslint-disable-next-line no-var
  var __prisma__: PrismaClient | undefined;
}

export const prisma: PrismaClient =
  globalThis.__prisma__ ??
  new PrismaClient({
    log: env.NODE_ENV === 'development' ? ['warn', 'error'] : ['error']
  });

if (env.NODE_ENV !== 'production') {
  globalThis.__prisma__ = prisma;
}

export async function disconnectDatabase(): Promise<void> {
  await prisma.$disconnect();
}
