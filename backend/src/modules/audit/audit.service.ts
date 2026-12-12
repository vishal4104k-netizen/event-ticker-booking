import { AuditLog, Prisma } from '@prisma/client';
import { prisma } from '../../config/database';

export interface LogAuditParams {
  actorId?: string | null;
  action: string;
  targetType: string;
  targetId?: string | null;
  metadata?: Prisma.InputJsonValue;
}

export class AuditLogService {
  async log(params: LogAuditParams): Promise<AuditLog> {
    return prisma.auditLog.create({
      data: {
        actorId: params.actorId ?? null,
        action: params.action,
        targetType: params.targetType,
        targetId: params.targetId ?? null,
        metadata: params.metadata
      }
    });
  }

  async listRecent(limit = 50): Promise<AuditLog[]> {
    return prisma.auditLog.findMany({
      orderBy: { createdAt: 'desc' },
      take: limit
    });
  }
}

export const auditLogService = new AuditLogService();
