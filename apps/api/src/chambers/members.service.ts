import { ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { DataSource, type EntityManager } from 'typeorm';
import { AuditService } from '../audit/audit.service.js';
import type { WorkspaceContext } from '../auth/decorators.js';
import { canBeAssigned } from '../auth/permissions.js';
import type { ChamberRole } from '../database/enums.js';
import { HearingsService } from '../hearings/hearings.service.js';
import { InvitesRepository } from './invites.repository.js';
import { MembersRepository } from './members.repository.js';

@Injectable()
export class MembersService {
  constructor(
    private readonly db: DataSource,
    private readonly members: MembersRepository,
    private readonly invites: InvitesRepository,
    private readonly hearings: HearingsService,
    private readonly audit: AuditService,
  ) {}

  async list(ws: WorkspaceContext) {
    const [members, upcoming] = await Promise.all([this.members.list(ws), this.hearings.countUpcomingByLawyer(ws)]);
    return members.map((m) => ({
      userId: m.userId,
      name: m.user.name,
      email: m.user.email,
      role: m.role,
      joinedAt: m.createdAt,
      canBeAssigned: canBeAssigned(m.role),
      upcomingHearings: upcoming.get(m.userId) ?? 0,
    }));
  }

  changeRole(ws: WorkspaceContext, userId: string, role: ChamberRole, reassignTo?: string) {
    return this.db.transaction(async (tx) => {
      const { member, otherPartner } = await this.lockForChange(ws, userId, tx);
      if (member.role === role) return;
      if (member.role === 'PARTNER') {
        if (!otherPartner) throw new ConflictException('A chamber needs at least one Partner');
        await this.revokeInvites(ws, { invitedById: userId }, tx);
      }
      if (!canBeAssigned(role)) await this.hearings.handOverUpcoming(ws, userId, reassignTo, tx);
      await this.members.setRole(ws, userId, role, tx);
      await this.audit.record(tx, ws, { entity: 'ChamberMember', entityId: userId, action: 'UPDATE', before: { userId, role: member.role }, after: { userId, role } });
    });
  }

  /** Access ends with the next request, because membership is checked on every one. History is kept. */
  remove(ws: WorkspaceContext, userId: string, reassignTo?: string) {
    return this.db.transaction(async (tx) => {
      const { chamber, member, otherPartner } = await this.lockForChange(ws, userId, tx);
      if (member.role === 'PARTNER' && !otherPartner) throw new ConflictException('A chamber needs at least one Partner');
      // Invites they sent, or that were sent to them, must not let them back in.
      await this.revokeInvites(ws, { invitedById: userId }, tx);
      await this.revokeInvites(ws, { email: await this.members.emailOf(ws, userId, tx) }, tx);
      await this.hearings.handOverUpcoming(ws, userId, reassignTo, tx);
      await this.members.remove(ws, userId, tx);
      await this.audit.record(tx, ws, { entity: 'ChamberMember', entityId: userId, action: 'DELETE', before: { userId, role: member.role } });
      if (chamber.adminUserId === userId && otherPartner) {
        await this.members.setAdmin(ws, otherPartner.userId, tx);
        await this.audit.record(tx, ws, { entity: 'Chamber', entityId: chamber.id, action: 'UPDATE', before: { adminUserId: userId }, after: { adminUserId: otherPartner.userId } });
      }
    });
  }

  private async lockForChange(ws: WorkspaceContext, userId: string, tx: EntityManager) {
    const chamber = await this.members.lockChamber(ws, tx);
    // The caller was checked before this transaction. Check again now that memberships cannot change under us.
    if ((await this.members.find(ws, ws.userId, tx, 'pessimistic_read'))?.role !== 'PARTNER') {
      throw new ForbiddenException('Insufficient permissions');
    }
    const member = await this.members.find(ws, userId, tx, 'pessimistic_write');
    if (!member) throw new NotFoundException('Member not found');
    const otherPartner = (await this.members.partners(ws, tx)).find((p) => p.userId !== userId);
    return { chamber, member, otherPartner };
  }

  private async revokeInvites(ws: WorkspaceContext, by: { email: string } | { invitedById: string }, tx: EntityManager) {
    for (const invite of await this.invites.openFor(ws, by, tx)) {
      const at = new Date();
      await this.invites.markRevoked(ws, invite.id, at, tx);
      await this.audit.record(tx, ws, { entity: 'ChamberInvite', entityId: invite.id, action: 'UPDATE', before: { email: invite.email, role: invite.role }, after: { revokedAt: at } });
    }
  }
}
