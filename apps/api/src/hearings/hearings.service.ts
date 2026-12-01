import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { DataSource, type EntityManager } from 'typeorm';
import type { WorkspaceContext } from '../auth/decorators.js';
import { can, canBeAssigned } from '../auth/permissions.js';
import { AuditService } from '../audit/audit.service.js';
import { CasesRepository } from '../cases/cases.repository.js';
import { MembersRepository } from '../chambers/members.repository.js';
import { todayInIndia } from '../common/dates.js';
import type { Hearing } from '../database/entities.js';
import { userNames } from '../users/user-names.js';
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
    private readonly members: MembersRepository,
    private readonly audit: AuditService,
  ) {}

  async list(ws: WorkspaceContext, q: { date?: string; from?: string; to?: string }) {
    const from = q.date ?? q.from;
    const to = q.date ?? q.to ?? q.from;
    if (!from || !to) throw new BadRequestException('Provide date, or from and to');
    if (from > to) throw new BadRequestException('from must not be after to');
    if ((toDate(to).getTime() - toDate(from).getTime()) / 86_400_000 > 366) throw new BadRequestException('Range too large');
    return this.withPeople(await this.repo.list(ws, from, to));
  }

  calendar(ws: WorkspaceContext, month: string) {
    const { from, to } = monthRange(month);
    return this.repo.countByDay(ws, from, to);
  }

  async get(ws: WorkspaceContext, id: string) {
    const h = await this.repo.find(ws, id);
    if (!h) throw new NotFoundException('Hearing not found');
    return this.withPerson(h);
  }

  /** Adds the assigned lawyer and the last editor by name. */
  async withPeople<T extends Hearing>(hearings: T[]) {
    const names = await userNames(this.db.manager, hearings.flatMap((h) => [h.assignedLawyerId, h.updatedById]));
    return hearings.map((h) => Object.assign(h, { assignedLawyer: names.get(h.assignedLawyerId) ?? null, updatedBy: names.get(h.updatedById) ?? null }));
  }

  async withPerson(hearing: Hearing) {
    return (await this.withPeople([hearing]))[0];
  }

  /**
   * In a chamber the assignee must be a member who can be assigned; in a personal diary it is always the owner.
   * Locks that membership, so call it before locking any case or hearing.
   */
  async resolveAssignee(ws: WorkspaceContext, requested: string | undefined, tx: EntityManager) {
    if (ws.type === 'PERSONAL') {
      if (requested && requested !== ws.userId) throw new BadRequestException('Personal hearings are assigned to you');
      return ws.userId;
    }
    const id = requested ?? (ws.role && canBeAssigned(ws.role) ? ws.userId : undefined);
    if (!id) throw new BadRequestException('Choose the assigned lawyer');
    const member = await this.members.find(ws, id, tx, 'pessimistic_read');
    if (!member || !canBeAssigned(member.role)) {
      throw new BadRequestException('The assigned lawyer must be a Partner or Associate of this chamber');
    }
    return id;
  }

  async create(ws: WorkspaceContext, dto: CreateHearingDto) {
    if (dto.assignedLawyerId && dto.assignedLawyerId !== ws.userId && !can(ws.role, 'hearing:assign')) {
      throw new ForbiddenException('Cannot assign hearings to others');
    }
    const created = await this.db.transaction(async (tx) => {
      const { assignedLawyerId: requested, ...data } = dto;
      const assignedLawyerId = await this.resolveAssignee(ws, requested, tx);
      // Case must live in the SAME workspace as the hearing.
      if (!(await this.cases.findForShare(ws, dto.caseId, tx))) throw new NotFoundException('Case not found');
      const h = await this.repo.create(ws, { ...data, assignedLawyerId }, tx);
      await this.audit.record(tx, ws, { entity: 'Hearing', entityId: h.id, hearingId: h.id, action: 'CREATE', after: h });
      return h;
    });
    return this.withPerson(created);
  }

  async update(ws: WorkspaceContext, id: string, dto: UpdateHearingDto) {
    const updated = await this.db.transaction(async (tx) => {
      const { date, assignedLawyerId, ...rest } = dto;
      // The membership lock comes before the hearing lock. Whether it is a change at all is only known afterwards,
      // and an unchanged assignee who can no longer be assigned must not block other edits.
      const assignee = assignedLawyerId === undefined ? null
        : await this.resolveAssignee(ws, assignedLawyerId, tx).catch((error: unknown) => {
            if (error instanceof BadRequestException) return error;
            throw error;
          });
      const before = await this.repo.findForUpdate(ws, id, tx);
      if (!before) throw new NotFoundException('Hearing not found');
      const reassign = assignedLawyerId !== undefined && assignedLawyerId !== before.assignedLawyerId;
      if (reassign && !can(ws.role, 'hearing:reassign')) throw new ForbiddenException('Cannot reassign hearings');
      if (reassign && assignee instanceof BadRequestException) throw assignee;
      await this.repo.update(ws, id, { ...rest, ...(date ? { date } : {}), ...(reassign ? { assignedLawyerId } : {}) }, tx);
      const after = await this.repo.find(ws, id, tx);
      await this.audit.record(tx, ws, { entity: 'Hearing', entityId: id, hearingId: id, action: reassign ? 'REASSIGN' : 'UPDATE', before, after: after ?? undefined });
      return after!;
    });
    return this.withPerson(updated);
  }

  remove(ws: WorkspaceContext, id: string) {
    return this.db.transaction(async (tx) => {
      const before = await this.repo.findForUpdate(ws, id, tx);
      if (!before) throw new NotFoundException('Hearing not found');
      await this.repo.delete(ws, id, tx);
      await this.audit.record(tx, ws, { entity: 'Hearing', entityId: id, hearingId: id, action: 'DELETE', before });
    });
  }

  countUpcomingByLawyer(ws: WorkspaceContext) {
    return this.repo.countUpcomingByLawyer(ws, todayInIndia());
  }

  /** Moves a departing lawyer's upcoming hearings to a replacement, auditing each. Past hearings keep their name. */
  async handOverUpcoming(ws: WorkspaceContext, from: string, to: string | undefined, tx: EntityManager) {
    // Lock the replacement's membership before any hearing.
    if (to === from) throw new BadRequestException('Choose a different replacement');
    const replacement = to ? await this.resolveAssignee(ws, to, tx) : undefined;
    const hearings = await this.repo.listUpcomingForUpdate(ws, from, todayInIndia(), tx);
    if (!hearings.length) return;
    if (!replacement) {
      throw new ConflictException(`This member has ${hearings.length} upcoming hearing(s). Choose a replacement.`);
    }
    for (const before of hearings) {
      await this.repo.update(ws, before.id, { assignedLawyerId: replacement }, tx);
      const after = await this.repo.find(ws, before.id, tx);
      await this.audit.record(tx, ws, { entity: 'Hearing', entityId: before.id, hearingId: before.id, action: 'REASSIGN', before, after: after ?? undefined });
    }
  }
}
