import { Injectable } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { AuditService } from '../audit/audit.service.js';
import type { WorkspaceContext } from '../auth/decorators.js';
import { Chamber } from '../database/entities.js';
import { MembersRepository } from './members.repository.js';

@Injectable()
export class ChambersService {
  constructor(private readonly db: DataSource, private readonly members: MembersRepository, private readonly audit: AuditService) {}

  /** The creator becomes the first Partner. */
  create(userId: string, name: string) {
    return this.db.transaction(async (tx) => {
      const repo = tx.getRepository(Chamber);
      const { id } = await repo.save(repo.create({ name, adminUserId: userId }));
      const ws: WorkspaceContext = { type: 'CHAMBER', userId, chamberId: id, role: 'PARTNER' };
      await this.members.add(ws, userId, 'PARTNER', tx);
      await this.audit.record(tx, ws, { entity: 'Chamber', entityId: id, action: 'CREATE', after: { name, adminUserId: userId } });
      await this.audit.record(tx, ws, { entity: 'ChamberMember', entityId: userId, action: 'CREATE', after: { userId, role: 'PARTNER' } });
      return { id, name };
    });
  }
}
