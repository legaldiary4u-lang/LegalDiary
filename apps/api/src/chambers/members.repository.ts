import { Injectable } from '@nestjs/common';
import { DataSource, type EntityManager } from 'typeorm';
import type { WorkspaceContext } from '../auth/decorators.js';
import { Chamber, ChamberMember, User } from '../database/entities.js';
import type { ChamberRole } from '../database/enums.js';

/** Every method is limited to the chamber of a verified workspace. */
export function chamberOf(ws: WorkspaceContext): string {
  if (ws.type !== 'CHAMBER' || !ws.chamberId) throw new Error('A chamber workspace is required');
  return ws.chamberId;
}

type Lock = 'pessimistic_read' | 'pessimistic_write';

/**
 * Lock order for anything touching membership: chamber, then members, then cases, then hearings.
 * The user row, locked only to keep one person's chamber names unique, comes after an existing chamber.
 */
@Injectable()
export class MembersRepository {
  constructor(private readonly db: DataSource) {}

  list(ws: WorkspaceContext) {
    return this.db.getRepository(ChamberMember).find({
      where: { chamberId: chamberOf(ws) },
      relations: { user: true },
      // Never select passwordHash here.
      select: { chamberId: true, userId: true, role: true, createdAt: true, user: { id: true, name: true, email: true } },
      order: { createdAt: 'ASC' },
    });
  }

  /** Serialises membership changes in one chamber. Take it first. */
  lockChamber(ws: WorkspaceContext, tx: EntityManager) {
    return tx.findOneOrFail(Chamber, { where: { id: chamberOf(ws) }, lock: { mode: 'pessimistic_write' } });
  }

  /** Serialises the naming of chambers by one user. Nothing may be read without a lock before it in the transaction. */
  lockUser(userId: string, tx: EntityManager) {
    return tx.findOneOrFail(User, { where: { id: userId }, select: { id: true }, lock: { mode: 'pessimistic_write' } });
  }

  /** The chambers a user belongs to, with their names. Not limited to one workspace: it is the user's own list. */
  async chambersOf(userId: string, tx: EntityManager) {
    const memberships = await tx.find(ChamberMember, {
      where: { userId }, relations: { chamber: true }, select: { chamberId: true, userId: true, chamber: { id: true, name: true } },
    });
    return memberships.map((m) => m.chamber);
  }

  async setName(ws: WorkspaceContext, name: string, tx: EntityManager) {
    await tx.update(Chamber, { id: chamberOf(ws) }, { name, updatedAt: new Date() });
  }

  /** The lock keeps the membership unchanged until the transaction ends. */
  find(ws: WorkspaceContext, userId: string, tx: EntityManager, lock: Lock) {
    return tx.findOne(ChamberMember, { where: { chamberId: chamberOf(ws), userId }, lock: { mode: lock } });
  }

  async emailOf(ws: WorkspaceContext, userId: string, tx: EntityManager) {
    const member = await tx.findOneOrFail(ChamberMember, {
      where: { chamberId: chamberOf(ws), userId }, relations: { user: true }, select: { chamberId: true, userId: true, user: { id: true, email: true } },
    });
    return member.user.email;
  }

  existsByEmail(ws: WorkspaceContext, email: string, tx: EntityManager) {
    return tx.existsBy(ChamberMember, { chamberId: chamberOf(ws), user: { email } });
  }

  partners(ws: WorkspaceContext, tx: EntityManager) {
    return tx.find(ChamberMember, { where: { chamberId: chamberOf(ws), role: 'PARTNER' }, lock: { mode: 'pessimistic_write' } });
  }

  async add(ws: WorkspaceContext, userId: string, role: ChamberRole, tx: EntityManager) {
    await tx.insert(ChamberMember, { chamberId: chamberOf(ws), userId, role });
  }

  async setRole(ws: WorkspaceContext, userId: string, role: ChamberRole, tx: EntityManager) {
    await tx.update(ChamberMember, { chamberId: chamberOf(ws), userId }, { role, updatedAt: new Date() });
  }

  async remove(ws: WorkspaceContext, userId: string, tx: EntityManager) {
    await tx.delete(ChamberMember, { chamberId: chamberOf(ws), userId });
  }

  async setAdmin(ws: WorkspaceContext, adminUserId: string, tx: EntityManager) {
    await tx.update(Chamber, { id: chamberOf(ws) }, { adminUserId, updatedAt: new Date() });
  }
}
