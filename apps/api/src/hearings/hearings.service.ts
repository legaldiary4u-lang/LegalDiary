import { BadRequestException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { DataSource, type EntityManager } from 'typeorm';
import type { WorkspaceContext } from '../auth/decorators.js';
import { can } from '../auth/permissions.js';
import { AuditService } from '../audit/audit.service.js';
import { CasesRepository } from '../cases/cases.repository.js';
import { ChamberMember } from '../database/entities.js';
import type { CreateHearingDto, UpdateHearingDto } from './dto.js';
import { HearingsRepository } from './hearings.repository.js';

const toDate = (d: string) => new Date(`${d}T00:00:00.000Z`);

function monthRange(month: string) {
  const [y, m] = month.split('-').map(Number);
  const last = new Date(Date.UTC(y, m, 0)).getUTCDate();
  return { from: `${month}-01`, to: `${month}-${String(last).padStart(2, '0')}` };
}

@Injectable()
export class HearingsService {
  constructor(
    private readonly db: DataSource,
    private readonly repo: HearingsRepository,
    private readonly cases: CasesRepository,
    private readonly audit: AuditService,
  ) {}

  list(ws: WorkspaceContext, q: { date?: string; from?: string; to?: string }) {
    const from = q.date ?? q.from;
    const to = q.date ?? q.to ?? q.from;
    if (!from || !to) throw new BadRequestException('Provide date, or from and to');
    if (from > to) throw new BadRequestException('from must not be after to');
    if ((toDate(to).getTime() - toDate(from).getTime()) / 86_400_000 > 366) throw new BadRequestException('Range too large');
    return this.repo.list(ws, from, to);
  }

  calendar(ws: WorkspaceContext, month: string) {
    const { from, to } = monthRange(month);
    return this.repo.countByDay(ws, from, to);
  }

  async get(ws: WorkspaceContext, id: string) {
    const h = await this.repo.find(ws, id);
    if (!h) throw new NotFoundException('Hearing not found');
    return h;
  }

  /** In a chamber the assignee must be a member; in a personal diary it is always the owner. */
  private async resolveAssignee(ws: WorkspaceContext, requested: string | undefined, tx: EntityManager) {
    if (ws.type === 'PERSONAL') {
      if (requested && requested !== ws.userId) throw new BadRequestException('Personal hearings are assigned to you');
      return ws.userId;
    }
    const id = requested ?? ws.userId;
    const isMember = await tx.existsBy(ChamberMember, { chamberId: ws.chamberId!, userId: id });
    if (!isMember) throw new BadRequestException('Assignee is not a member of this chamber');
    return id;
  }

  create(ws: WorkspaceContext, dto: CreateHearingDto) {
    if (dto.assignedLawyerId && dto.assignedLawyerId !== ws.userId && !can(ws.role, 'hearing:reassign')) {
      throw new ForbiddenException('Cannot assign hearings to others');
    }
    return this.db.transaction(async (tx) => {
      // Case must live in the SAME workspace as the hearing.
      if (!(await this.cases.find(ws, dto.caseId, tx))) throw new NotFoundException('Case not found');
      const { date, assignedLawyerId, ...rest } = dto;
      const h = await this.repo.create(ws, { ...rest, date, assignedLawyerId: await this.resolveAssignee(ws, assignedLawyerId, tx) }, tx);
      await this.audit.record(tx, ws, { entity: 'Hearing', entityId: h.id, hearingId: h.id, action: 'CREATE', after: h });
      return h;
    });
  }

  update(ws: WorkspaceContext, id: string, dto: UpdateHearingDto) {
    return this.db.transaction(async (tx) => {
      const before = await this.repo.find(ws, id, tx);
      if (!before) throw new NotFoundException('Hearing not found');
      const { date, assignedLawyerId, ...rest } = dto;
      const reassign = assignedLawyerId !== undefined && assignedLawyerId !== before.assignedLawyerId;
      if (reassign && !can(ws.role, 'hearing:reassign')) throw new ForbiddenException('Cannot reassign hearings');
      await this.repo.update(ws, id, {
        ...rest,
        ...(date ? { date } : {}),
        ...(reassign ? { assignedLawyerId: await this.resolveAssignee(ws, assignedLawyerId, tx) } : {}),
      }, tx);
      const after = await this.repo.find(ws, id, tx);
      await this.audit.record(tx, ws, { entity: 'Hearing', entityId: id, hearingId: id, action: reassign ? 'REASSIGN' : 'UPDATE', before, after: after ?? undefined });
      return after;
    });
  }

  remove(ws: WorkspaceContext, id: string) {
    return this.db.transaction(async (tx) => {
      const before = await this.repo.find(ws, id, tx);
      if (!before) throw new NotFoundException('Hearing not found');
      await this.repo.delete(ws, id, tx);
      await this.audit.record(tx, ws, { entity: 'Hearing', entityId: id, hearingId: id, action: 'DELETE', before });
    });
  }
}
