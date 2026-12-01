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

  /**
   * Hearings still scheduled for each lawyer in the listed workspaces. This is the one read that spans
   * workspaces, and only the conflict check may use it. Every branch is still scoped to one of them.
   */
  async listScheduledForLawyers(lawyers: Map<string, WorkspaceContext[]>, from: string, to: string, tx: EntityManager = this.db.manager) {
    // Array entries are OR-ed, so EVERY branch must repeat the workspace scope.
    const where = [...lawyers].flatMap(([assignedLawyerId, workspaces]) => workspaces.map((ws) =>
      ({ ...workspaceScope(ws), assignedLawyerId, status: 'SCHEDULED' as const, date: Between(from, to) })));
    // An empty list of branches would match every hearing there is.
    if (!where.length) return [];
    return tx.find(Hearing, {
      where,
      relations: { case: true },
      select: {
        id: true, workspaceType: true, ownerUserId: true, chamberId: true, assignedLawyerId: true,
        date: true, session: true, time: true, court: true, case: { id: true, title: true },
      },
      order: { date: 'ASC', session: 'ASC', time: 'ASC', createdAt: 'ASC' },
    });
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

  /** Which of these import keys this diary already holds. */
  async findImportKeys(ws: WorkspaceContext, keys: string[], tx: EntityManager) {
    const found = await tx.find(Hearing, { where: { importKey: In(keys), ...workspaceScope(ws) }, select: { id: true, importKey: true } });
    return new Set(found.map((h) => h.importKey));
  }

  /** When and where each of these cases is already listed. */
  listingsOfCases(ws: WorkspaceContext, caseIds: string[], tx: EntityManager) {
    return tx.find(Hearing, { where: { caseId: In(caseIds), ...workspaceScope(ws) }, select: { id: true, caseId: true, date: true, court: true } });
  }

  async create(ws: WorkspaceContext, data: HearingChanges & Pick<Hearing, 'caseId'> & Partial<Pick<Hearing, 'importKey'>>, tx: EntityManager) {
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
