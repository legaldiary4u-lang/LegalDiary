import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { AuditService } from '../audit/audit.service.js';
import type { WorkspaceContext } from '../auth/decorators.js';
import { can } from '../auth/permissions.js';
import { resolveWorkspace } from '../auth/workspace-resolver.js';
import { CasesRepository } from '../cases/cases.repository.js';
import type { DuplicateHearingDto } from './dto.js';
import { HearingsRepository } from './hearings.repository.js';
import { HearingsService } from './hearings.service.js';

/**
 * Copies a hearing into another workspace of the same user. Only the title, court, courtroom, judge and date
 * cross over: never notes, documents, client information, or anything not named here.
 */
@Injectable()
export class DuplicateService {
  constructor(
    private readonly db: DataSource,
    private readonly hearings: HearingsService,
    private readonly repo: HearingsRepository,
    private readonly cases: CasesRepository,
    private readonly audit: AuditService,
  ) {}

  async duplicate(source: WorkspaceContext, hearingId: string, dto: DuplicateHearingDto) {
    const target = await resolveWorkspace(this.db.manager, source.userId, dto.target);
    if (target.chamberId === source.chamberId) throw new BadRequestException('Choose a different workspace');
    if (!can(target.role, 'case:create') || !can(target.role, 'hearing:create')) throw new ForbiddenException('Insufficient permissions');
    if (dto.assignedLawyerId && dto.assignedLawyerId !== target.userId && !can(target.role, 'hearing:assign')) {
      throw new ForbiddenException('Cannot assign hearings to others');
    }

    const copy = await this.db.transaction(async (tx) => {
      const assignedLawyerId = await this.hearings.resolveAssignee(target, dto.assignedLawyerId, tx);
      // Locking the source makes simultaneous copies of it take turns, so the check below holds.
      const original = await this.repo.findForUpdate(source, hearingId, tx);
      if (!original) throw new NotFoundException('Hearing not found');
      const originalCase = await this.cases.find(source, original.caseId, tx);
      if (!originalCase) throw new NotFoundException('Case not found');

      const { date, court, courtroom, judge } = original;
      const { title } = originalCase;
      const matches = await this.cases.findByTitle(target, title, tx);
      if (matches.length && (await this.repo.existsListing(target, matches.map((c) => c.id), date, court, tx))) {
        throw new ConflictException('That hearing is already in the chosen workspace');
      }
      let targetCase = matches[0];
      if (!targetCase) {
        targetCase = await this.cases.create(target, { title, court }, tx);
        await this.audit.record(tx, target, { entity: 'Case', entityId: targetCase.id, action: 'CREATE', after: targetCase });
      }
      const created = await this.repo.create(target, { caseId: targetCase.id, date, court, courtroom, judge, assignedLawyerId }, tx);
      await this.audit.record(tx, target, { entity: 'Hearing', entityId: created.id, hearingId: created.id, action: 'CREATE', after: created });
      return created;
    });
    return this.hearings.withPerson(copy);
  }
}
