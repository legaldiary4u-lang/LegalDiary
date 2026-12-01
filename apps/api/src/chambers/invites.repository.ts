import { Injectable } from '@nestjs/common';
import { DataSource, IsNull, MoreThan, type EntityManager } from 'typeorm';
import type { WorkspaceContext } from '../auth/decorators.js';
import { ChamberInvite } from '../database/entities.js';
import { chamberOf } from './members.repository.js';

const open = { acceptedAt: IsNull(), revokedAt: IsNull() };

@Injectable()
export class InvitesRepository {
  constructor(private readonly db: DataSource) {}

  /** Invites that are neither used nor revoked. Expired ones are included so they can be seen and cleared. */
  listOpen(ws: WorkspaceContext) {
    return this.db.getRepository(ChamberInvite).find({ where: { chamberId: chamberOf(ws), ...open }, order: { createdAt: 'DESC' } });
  }

  findOpen(ws: WorkspaceContext, id: string, tx: EntityManager) {
    return tx.findOne(ChamberInvite, { where: { id, chamberId: chamberOf(ws), ...open }, lock: { mode: 'pessimistic_write' } });
  }

  openFor(ws: WorkspaceContext, by: { email: string } | { invitedById: string }, tx: EntityManager) {
    return tx.find(ChamberInvite, { where: { ...by, chamberId: chamberOf(ws), ...open }, lock: { mode: 'pessimistic_write' } });
  }

  create(ws: WorkspaceContext, data: Pick<ChamberInvite, 'email' | 'role' | 'tokenHash' | 'expiresAt'>, tx: EntityManager) {
    const repo = tx.getRepository(ChamberInvite);
    return repo.save(repo.create({ ...data, chamberId: chamberOf(ws), invitedById: ws.userId }));
  }

  async markRevoked(ws: WorkspaceContext, id: string, at: Date, tx: EntityManager) {
    await tx.update(ChamberInvite, { id, chamberId: chamberOf(ws) }, { revokedAt: at, updatedAt: at });
  }

  async markAccepted(ws: WorkspaceContext, id: string, at: Date, tx: EntityManager) {
    await tx.update(ChamberInvite, { id, chamberId: chamberOf(ws) }, { acceptedAt: at, updatedAt: at });
  }

  /**
   * The only lookups without a workspace: the person invited is not a member yet. The secret token,
   * of which only the hash is stored, is what grants access to this one row.
   */
  findValidByTokenHash(tokenHash: string, tx: EntityManager = this.db.manager, lock = false) {
    return tx.findOne(ChamberInvite, {
      where: { tokenHash, ...open, expiresAt: MoreThan(new Date()) },
      lock: lock ? { mode: 'pessimistic_write' } : undefined,
    });
  }
}
