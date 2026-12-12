import { beforeEach, afterAll, describe, it, expect } from 'vitest';
import { prisma, disconnectDatabase } from '../../src/config/database';
import { resetDatabase } from '../helpers/testDb';
import { AuditLogService } from '../../src/modules/audit/audit.service';

describe('AuditLogService (Integration)', () => {
  beforeEach(async () => {
    await resetDatabase();
  });

  afterAll(async () => {
    await disconnectDatabase();
  });

  it('records an audit log entry in PostgreSQL', async () => {
    const user = await prisma.user.create({
      data: {
        name: 'Actor',
        email: 'actor@example.com',
        passwordHash: 'hashed',
        role: 'SUPER_ADMIN'
      }
    });

    const service = new AuditLogService();
    const entry = await service.log({
      actorId: user.id,
      action: 'ADMIN_PROMOTED',
      targetType: 'USER',
      targetId: user.id,
      metadata: { newRole: 'ADMIN' }
    });

    expect(entry.id).toBeDefined();
    expect(entry.action).toBe('ADMIN_PROMOTED');
    expect(entry.actorId).toBe(user.id);

    const logs = await service.listRecent(10);
    expect(logs).toHaveLength(1);
    expect(logs[0]?.action).toBe('ADMIN_PROMOTED');
  });
});
