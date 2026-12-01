import { ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { createHash, randomBytes } from 'node:crypto';
import { DataSource, type EntityManager } from 'typeorm';
import { AuditService } from '../audit/audit.service.js';
import type { WorkspaceContext } from '../auth/decorators.js';
import { Chamber, ChamberInvite, User } from '../database/entities.js';
import type { ChamberRole } from '../database/enums.js';
import { userNames } from '../users/user-names.js';
import { InvitesRepository } from './invites.repository.js';
import { MembersRepository } from './members.repository.js';

const VALID_DAYS = 7;
const sha256 = (s: string) => createHash('sha256').update(s).digest('hex');
const invalid = () => new NotFoundException('This invite does not exist or is no longer valid');

/** Never includes the token hash, so it is safe for responses and the audit log. */
const publicFields = ({ id, email, role, expiresAt }: ChamberInvite) => ({ id, email, role, expiresAt });

@Injectable()
export class InvitesService {
  constructor(
    private readonly db: DataSource,
    private readonly invites: InvitesRepository,
    private readonly members: MembersRepository,
    private readonly audit: AuditService,
  ) {}

  async list(ws: WorkspaceContext) {
    const open = await this.invites.listOpen(ws);
    const names = await userNames(this.db.manager, open.map((i) => i.invitedById));
    return open.map((i) => ({ ...publicFields(i), invitedBy: names.get(i.invitedById) ?? null, expired: i.expiresAt <= new Date() }));
  }

  /** The token is returned once, for the Partner to share. A newer invite replaces an older one to the same address. */
  create(ws: WorkspaceContext, email: string, role: ChamberRole) {
    email = email.toLowerCase();
    return this.db.transaction(async (tx) => {
      await this.members.lockChamber(ws, tx);
      // A Partner being removed at this moment must not leave a usable invite behind.
      if ((await this.members.find(ws, ws.userId, tx, 'pessimistic_read'))?.role !== 'PARTNER') {
        throw new ForbiddenException('Insufficient permissions');
      }
      for (const old of await this.invites.openFor(ws, { email }, tx)) await this.revokeOne(ws, old, tx);
      if (await this.members.existsByEmail(ws, email, tx)) throw new ConflictException('That person is already a member');
      const token = randomBytes(32).toString('base64url');
      const expiresAt = new Date(Date.now() + VALID_DAYS * 86_400_000);
      const invite = await this.invites.create(ws, { email, role, tokenHash: sha256(token), expiresAt }, tx);
      await this.audit.record(tx, ws, { entity: 'ChamberInvite', entityId: invite.id, action: 'CREATE', after: publicFields(invite) });
      return { ...publicFields(invite), token };
    });
  }

  revoke(ws: WorkspaceContext, id: string) {
    return this.db.transaction(async (tx) => {
      await this.members.lockChamber(ws, tx);
      const invite = await this.invites.findOpen(ws, id, tx);
      if (!invite) throw new NotFoundException('Invite not found');
      await this.revokeOne(ws, invite, tx);
    });
  }

  async preview(userId: string, token: string) {
    const invite = await this.invites.findValidByTokenHash(sha256(token));
    if (!invite) throw invalid();
    await this.requireInvitedEmail(userId, invite, this.db.manager);
    const chamber = await this.db.getRepository(Chamber).findOneByOrFail({ id: invite.chamberId });
    return { chamberId: chamber.id, chamberName: chamber.name, role: invite.role, expiresAt: invite.expiresAt };
  }

  /** Needs both the secret link and an account with the invited email address. */
  async accept(userId: string, token: string) {
    const tokenHash = sha256(token);
    const found = await this.invites.findValidByTokenHash(tokenHash);
    if (!found) throw invalid();
    const ws: WorkspaceContext = { type: 'CHAMBER', userId, chamberId: found.chamberId, role: found.role };
    return this.db.transaction(async (tx) => {
      const chamber = await this.members.lockChamber(ws, tx);
      // Read again under a lock: it may have been used or revoked since.
      const invite = await this.invites.findValidByTokenHash(tokenHash, tx, true);
      if (!invite) throw invalid();
      await this.requireInvitedEmail(userId, invite, tx);
      if (await this.members.find(ws, userId, tx, 'pessimistic_write')) throw new ConflictException('You are already a member of this chamber');
      await this.members.add(ws, userId, invite.role, tx);
      const at = new Date();
      await this.invites.markAccepted(ws, invite.id, at, tx);
      await this.audit.record(tx, ws, { entity: 'ChamberMember', entityId: userId, action: 'CREATE', after: { userId, role: invite.role } });
      await this.audit.record(tx, ws, { entity: 'ChamberInvite', entityId: invite.id, action: 'UPDATE', before: publicFields(invite), after: { acceptedAt: at } });
      return { chamberId: chamber.id, chamberName: chamber.name, role: invite.role };
    });
  }

  private async requireInvitedEmail(userId: string, invite: ChamberInvite, tx: EntityManager) {
    if (!(await tx.existsBy(User, { id: userId, email: invite.email }))) {
      throw new ForbiddenException('This invite is for a different email address');
    }
  }

  private async revokeOne(ws: WorkspaceContext, invite: ChamberInvite, tx: EntityManager) {
    const at = new Date();
    await this.invites.markRevoked(ws, invite.id, at, tx);
    await this.audit.record(tx, ws, { entity: 'ChamberInvite', entityId: invite.id, action: 'UPDATE', before: publicFields(invite), after: { revokedAt: at } });
  }
}
