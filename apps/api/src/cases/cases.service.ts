import { Injectable, NotFoundException } from '@nestjs/common';
import { DataSource } from 'typeorm';
import type { WorkspaceContext } from '../auth/decorators.js';
import { AuditService } from '../audit/audit.service.js';
import type { Case } from '../database/entities.js';
import { HearingsRepository } from '../hearings/hearings.repository.js';
import { userNames } from '../users/user-names.js';
import { CasesRepository } from './cases.repository.js';
import type { CreateCaseDto, UpdateCaseDto } from './dto.js';

@Injectable()
export class CasesService {
  constructor(
    private readonly db: DataSource,
    private readonly repo: CasesRepository,
    private readonly hearings: HearingsRepository,
    private readonly audit: AuditService,
  ) {}

  async list(ws: WorkspaceContext, q?: string) {
    return this.withPeople(await this.repo.list(ws, q));
  }

  async get(ws: WorkspaceContext, id: string) {
    const c = await this.repo.find(ws, id);
    if (!c) throw new NotFoundException('Case not found');
    return this.withPerson(c);
  }

  async create(ws: WorkspaceContext, dto: CreateCaseDto) {
    const created = await this.db.transaction(async (tx) => {
      const c = await this.repo.create(ws, dto, tx);
      await this.audit.record(tx, ws, { entity: 'Case', entityId: c.id, action: 'CREATE', after: c });
      return c;
    });
    return this.withPerson(created);
  }

  async update(ws: WorkspaceContext, id: string, dto: UpdateCaseDto) {
    const updated = await this.db.transaction(async (tx) => {
      const before = await this.repo.findForUpdate(ws, id, tx);
      if (!before) throw new NotFoundException('Case not found');
      await this.repo.update(ws, id, dto, tx);
      const after = await this.repo.find(ws, id, tx);
      await this.audit.record(tx, ws, { entity: 'Case', entityId: id, action: 'UPDATE', before, after: after ?? undefined });
      return after!;
    });
    return this.withPerson(updated);
  }

  remove(ws: WorkspaceContext, id: string) {
    return this.db.transaction(async (tx) => {
      const before = await this.repo.findForUpdate(ws, id, tx);
      if (!before) throw new NotFoundException('Case not found');
      // The database removes the hearings with the case, so record each one first.
      for (const hearing of await this.hearings.listForCaseForUpdate(ws, id, tx)) {
        await this.audit.record(tx, ws, { entity: 'Hearing', entityId: hearing.id, hearingId: hearing.id, action: 'DELETE', before: hearing });
      }
      await this.repo.delete(ws, id, tx);
      await this.audit.record(tx, ws, { entity: 'Case', entityId: id, action: 'DELETE', before });
    });
  }

  private async withPeople(cases: Case[]) {
    const names = await userNames(this.db.manager, cases.map((c) => c.updatedById));
    return cases.map((c) => Object.assign(c, { updatedBy: names.get(c.updatedById) ?? null }));
  }

  private async withPerson(c: Case) {
    return (await this.withPeople([c]))[0];
  }
}
