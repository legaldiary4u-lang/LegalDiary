import { Injectable } from '@nestjs/common';
import { Between, DataSource, In, MoreThanOrEqual, Not, type EntityManager } from 'typeorm';
import type { WorkspaceContext } from '../auth/decorators.js';
import { Hearing } from '../database/entities.js';
import { workspaceScope } from '../database/workspace-scope.js';

export type HearingChanges = Partial<Pick<Hearing,
  'date' | 'session' | 'time' | 'court' | 'courtroom' | 'judge' | 'status' | 'assignedLawyerId'>>;

/** Still to happen: dated `from` or later and not yet heard, adjourned or cancelled. */
const upcoming = (from: string) => ({ status: 'SCHEDULED' as const, date: MoreThanOrEqual(from) });

/** The ONLY place a Hearing query is built. */
@Injectable()
export class HearingsRepository {
  constructor(private readonly db: DataSource) {}

  list(ws: WorkspaceContext, from: string, to: string) {
    return this.db.getRepository(Hearing)
      .createQueryBuilder('hearing')
      .leftJoin('hearing.case', 'case')
      .addSelect(['case.id', 'case.title', 'case.caseNumber'])
      .where({ ...workspaceScope(ws), date: Between(from, to) })
      .orderBy('hearing.date', 'ASC')
      .addOrderBy('hearing.session', 'ASC')
      .addOrderBy('hearing.time', 'ASC')
      .addOrderBy('hearing.createdAt', 'ASC')
      .getMany();
  }

  async countByDay(ws: WorkspaceContext, from: string, to: string) {
    const rows = await this.db.getRepository(Hearing)
      .createQueryBuilder('hearing')
      .select('hearing.date', 'date')
      .addSelect('COUNT(*)', 'count')
      .where({ ...workspaceScope(ws), status: Not('CANCELLED'), date: Between(from, to) })
      .groupBy('hearing.date')
      .orderBy('hearing.date', 'ASC')
      .getRawMany<{ date: string; count: string }>();
    return rows.map((r) => ({ date: r.date, count: Number(r.count) }));
  }

  find(ws: WorkspaceContext, id: string, tx: EntityManager = this.db.manager) {
    return tx.findOneBy(Hearing, { id, ...workspaceScope(ws) });
  }

  /** Reads the latest version and blocks other changes to it until the transaction ends. */
  findForUpdate(ws: WorkspaceContext, id: string, tx: EntityManager) {
    return tx.findOne(Hearing, { where: { id, ...workspaceScope(ws) }, lock: { mode: 'pessimistic_write' } });
  }

  listForCaseForUpdate(ws: WorkspaceContext, caseId: string, tx: EntityManager) {
    return tx.find(Hearing, { where: { caseId, ...workspaceScope(ws) }, lock: { mode: 'pessimistic_write' } });
  }

  listUpcomingForUpdate(ws: WorkspaceContext, assignedLawyerId: string, from: string, tx: EntityManager) {
    return tx.find(Hearing, { where: { assignedLawyerId, ...upcoming(from), ...workspaceScope(ws) }, lock: { mode: 'pessimistic_write' } });
  }

  async countUpcomingByLawyer(ws: WorkspaceContext, from: string) {
    const rows = await this.db.getRepository(Hearing)
      .createQueryBuilder('hearing')
      .select('hearing.assignedLawyerId', 'lawyer')
      .addSelect('COUNT(*)', 'count')
      .where({ ...workspaceScope(ws), ...upcoming(from) })
      .groupBy('hearing.assignedLawyerId')
      .getRawMany<{ lawyer: string; count: string }>();
    return new Map(rows.map((r) => [r.lawyer, Number(r.count)]));
  }

  /** Is the same matter already listed for this date and court? */
  existsListing(ws: WorkspaceContext, caseIds: string[], date: string, court: string, tx: EntityManager) {
    return tx.existsBy(Hearing, { caseId: In(caseIds), date, court, ...workspaceScope(ws) });
  }

  async create(ws: WorkspaceContext, data: HearingChanges & Pick<Hearing, 'caseId'>, tx: EntityManager) {
    const repo = tx.getRepository(Hearing);
    const { id } = await repo.save(repo.create({
      ...data,
      workspaceType: ws.type,
      ownerUserId: ws.type === 'PERSONAL' ? ws.userId : null,
      chamberId: ws.chamberId,
      createdById: ws.userId,
      updatedById: ws.userId,
    }));
    return tx.findOneByOrFail(Hearing, { id, ...workspaceScope(ws) });
  }

  async update(ws: WorkspaceContext, id: string, data: HearingChanges, tx: EntityManager) {
    await tx.update(Hearing, { id, ...workspaceScope(ws) }, { ...data, updatedById: ws.userId, updatedAt: new Date() });
  }

  async delete(ws: WorkspaceContext, id: string, tx: EntityManager) {
    await tx.delete(Hearing, { id, ...workspaceScope(ws) });
  }
}
