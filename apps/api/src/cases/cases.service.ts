import { Injectable, NotFoundException } from '@nestjs/common';
import { DataSource } from 'typeorm';
import type { WorkspaceContext } from '../auth/decorators.js';
import { AuditService } from '../audit/audit.service.js';
import { CasesRepository } from './cases.repository.js';
import type { CreateCaseDto, UpdateCaseDto } from './dto.js';

@Injectable()
export class CasesService {
  constructor(private readonly db: DataSource, private readonly repo: CasesRepository, private readonly audit: AuditService) {}

  list(ws: WorkspaceContext, q?: string) {
    return this.repo.list(ws, q);
  }

  async get(ws: WorkspaceContext, id: string) {
    const c = await this.repo.find(ws, id);
    if (!c) throw new NotFoundException('Case not found');
    return c;
  }

  create(ws: WorkspaceContext, dto: CreateCaseDto) {
    return this.db.transaction(async (tx) => {
      const c = await this.repo.create(ws, dto, tx);
      await this.audit.record(tx, ws, { entity: 'Case', entityId: c.id, action: 'CREATE', after: c });
      return c;
    });
  }

  update(ws: WorkspaceContext, id: string, dto: UpdateCaseDto) {
    return this.db.transaction(async (tx) => {
      const before = await this.repo.find(ws, id, tx);
      if (!before) throw new NotFoundException('Case not found');
      await this.repo.update(ws, id, dto, tx);
      const after = await this.repo.find(ws, id, tx);
      await this.audit.record(tx, ws, { entity: 'Case', entityId: id, action: 'UPDATE', before, after: after ?? undefined });
      return after;
    });
  }

  remove(ws: WorkspaceContext, id: string) {
    return this.db.transaction(async (tx) => {
      const before = await this.repo.find(ws, id, tx);
      if (!before) throw new NotFoundException('Case not found');
      await this.repo.delete(ws, id, tx);
      await this.audit.record(tx, ws, { entity: 'Case', entityId: id, action: 'DELETE', before });
    });
  }
}
