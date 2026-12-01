import { Injectable } from '@nestjs/common';
import type { EntityManager } from 'typeorm';
import type { WorkspaceContext } from '../auth/decorators.js';
import { AuditLog } from '../database/entities.js';
import type { AuditAction } from '../database/enums.js';

export type AuditEntity = 'Case' | 'Hearing' | 'Chamber' | 'ChamberMember' | 'ChamberInvite';

export interface AuditEntry {
  entity: AuditEntity;
  /** For a membership this is the member's user id. */
  entityId: string;
  hearingId?: string;
  action: AuditAction;
  before?: object;
  after?: object;
}

@Injectable()
export class AuditService {
  /**
   * Must be called with the same transaction manager as the change it records, so a failed
   * audit write rolls the change back.
   */
  async record(tx: EntityManager, ws: WorkspaceContext, e: AuditEntry) {
    const logs = tx.getRepository(AuditLog);
    await logs.save(logs.create({
      entity: e.entity,
      entityId: e.entityId,
      hearingId: e.hearingId ?? null,
      userId: ws.userId,
      chamberId: ws.chamberId,
      ownerUserId: ws.type === 'PERSONAL' ? ws.userId : null,
      action: e.action,
      before: e.before ?? null,
      after: e.after ?? null,
    }));
  }
}
