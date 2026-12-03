import { ConflictException, ForbiddenException, Injectable } from '@nestjs/common';
import { DataSource, type EntityManager } from 'typeorm';
import { AuditService } from '../audit/audit.service.js';
import type { WorkspaceContext } from '../auth/decorators.js';
import { Chamber } from '../database/entities.js';
import { MembersRepository } from './members.repository.js';

/** Names that differ only in letter case or spacing look the same in a list. */
const comparable = (name: string) => name.normalize('NFKC').trim().replace(/\s+/g, ' ').toLowerCase();

@Injectable()
export class ChambersService {
  constructor(private readonly db: DataSource, private readonly members: MembersRepository, private readonly audit: AuditService) {}

  /** The creator becomes the first Partner. */
  create(userId: string, name: string) {
    return this.db.transaction(async (tx) => {
      await this.members.lockUser(userId, tx);
      await this.requireFreeName(userId, name, tx);
      const repo = tx.getRepository(Chamber);
      const { id } = await repo.save(repo.create({ name, adminUserId: userId }));
      const ws: WorkspaceContext = { type: 'CHAMBER', userId, chamberId: id, role: 'PARTNER' };
      await this.members.add(ws, userId, 'PARTNER', tx);
      await this.audit.record(tx, ws, { entity: 'Chamber', entityId: id, action: 'CREATE', after: { name, adminUserId: userId } });
      await this.audit.record(tx, ws, { entity: 'ChamberMember', entityId: userId, action: 'CREATE', after: { userId, role: 'PARTNER' } });
      return { id, name };
    });
  }

  rename(ws: WorkspaceContext, name: string) {
    return this.db.transaction(async (tx) => {
      const chamber = await this.members.lockChamber(ws, tx);
      // The caller was checked before this transaction. Check again now that memberships cannot change under us.
      if ((await this.members.find(ws, ws.userId, tx, 'pessimistic_read'))?.role !== 'PARTNER') {
        throw new ForbiddenException('Insufficient permissions');
      }
      if (chamber.name === name) return;
      await this.members.lockUser(ws.userId, tx);
      await this.requireFreeName(ws.userId, name, tx, chamber.id);
      await this.members.setName(ws, name, tx);
      await this.audit.record(tx, ws, { entity: 'Chamber', entityId: chamber.id, action: 'UPDATE', before: { name: chamber.name }, after: { name } });
    });
  }

  /** Only the user's own chambers are compared, so the answer reveals nothing about anyone else's. */
  private async requireFreeName(userId: string, name: string, tx: EntityManager, except?: string) {
    const wanted = comparable(name);
    const taken = (await this.members.chambersOf(userId, tx)).some((c) => c.id !== except && comparable(c.name) === wanted);
    if (taken) throw new ConflictException('You already have a chamber with this name');
  }
}
