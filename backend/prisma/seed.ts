import { PrismaClient } from '@prisma/client';
import { hashPassword } from '../src/modules/auth/password';

const prisma = new PrismaClient();

async function main(): Promise<void> {
  const adminPasswordHash = await hashPassword('AdminPassword123');
  const userPasswordHash = await hashPassword('UserPassword123');

  await prisma.user.upsert({
    where: { email: 'admin@eventbooking.local' },
    update: {},
    create: {
      name: 'Platform Admin',
      email: 'admin@eventbooking.local',
      passwordHash: adminPasswordHash,
      role: 'ADMIN'
    }
  });

  await prisma.user.upsert({
    where: { email: 'user@eventbooking.local' },
    update: {},
    create: {
      name: 'Demo User',
      email: 'user@eventbooking.local',
      passwordHash: userPasswordHash,
      role: 'USER'
    }
  });

  const sampleEvents = [
    {
      eventCode: 'CONCERT-2027-01',
      name: 'Symphony Under the Stars',
      description: 'An open-air orchestral and contemporary music night.',
      venue: 'Ahmedabad Arena',
      category: 'concert',
      startsAt: new Date('2027-03-20T18:00:00.000Z'),
      endsAt: new Date('2027-03-20T22:00:00.000Z'),
      ticketPrice: '1500.00',
      totalSeats: 500,
      availableSeats: 500
    },
    {
      eventCode: 'CONF-2027-02',
      name: 'Distributed Systems Summit',
      description: 'Deep-dive engineering conference on PostgreSQL, Redis, and resilient architectures.',
      venue: 'Bengaluru Convention Center',
      category: 'conference',
      startsAt: new Date('2027-04-15T09:00:00.000Z'),
      endsAt: new Date('2027-04-15T18:00:00.000Z'),
      ticketPrice: '2500.00',
      totalSeats: 300,
      availableSeats: 300
    },
    {
      eventCode: 'COMEDY-2027-03',
      name: 'Late Night Standup Special',
      description: 'Two hours of live standup comedy featuring top touring comedians.',
      venue: 'Mumbai Comedy Club',
      category: 'comedy',
      startsAt: new Date('2027-05-10T20:00:00.000Z'),
      endsAt: new Date('2027-05-10T22:00:00.000Z'),
      ticketPrice: '799.00',
      totalSeats: 120,
      availableSeats: 120
    }
  ];

  for (const event of sampleEvents) {
    await prisma.event.upsert({
      where: { eventCode: event.eventCode },
      update: {},
      create: event
    });
  }

  console.log('Seed completed successfully.');
}

main()
  .catch((err) => {
    console.error('Seed failed:', err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
