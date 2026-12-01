import { Injectable } from '@nestjs/common';
import { DataSource, In, Like, type EntityManager } from 'typeorm';
import type { WorkspaceContext } from '../auth/decorators.js';
import { Case } from '../database/entities.js';
import { workspaceScope } from '../database/workspace-scope.js';

export type CaseChanges = Partial<Pick<Case, 'title' | 'caseNumber' | 'court'>>;

/** Treat %, _ and \\ in a search term as ordinary characters. */
const contains = (q: string) => Like(`%${q.replace(/[\\%_]/g, '\\$&')}%`);

/** The ONLY place a Case query is built. Every method takes a verified workspace. */
@Injectable()
export class CasesRepository {
  constructor(private readonly db: DataSource) {}

  list(ws: WorkspaceContext, q?: string) {
    const scope = workspaceScope(ws);
    return this.db.getRepository(Case).find({
      // Array entries are OR-ed, so EVERY branch must repeat the workspace scope.
      where: q ? [{ ...scope, title: contains(q) }, { ...scope, caseNumber: contains(q) }] : scope,
      order: { updatedAt: 'DESC' },
      take: 50,
    });
  }
  find(ws: WorkspaceContext, id: string, tx: EntityManager = this.db.manager) {
    return tx.findOneBy(Case, { id, ...workspaceScope(ws) });
  }
  findForUpdate(ws: WorkspaceContext, id: string, tx: EntityManager) {
    return tx.findOne(Case, { where: { id, ...workspaceScope(ws) }, lock: { mode: 'pessimistic_write' } });
  }
  /** Keeps the case from being changed or deleted while a hearing is attached to it. */
  findForShare(ws: WorkspaceContext, id: string, tx: EntityManager) {
    return tx.findOne(Case, { where: { id, ...workspaceScope(ws) }, lock: { mode: 'pessimistic_read' } });
  }
  findByTitle(ws: WorkspaceContext, title: string, tx: EntityManager) {
    return tx.find(Case, { where: { title, ...workspaceScope(ws) }, order: { createdAt: 'ASC' } });
  }
  /** Cases whose number or title is among those given, oldest first. */
  findByNumbersOrTitles(ws: WorkspaceContext, numbers: string[], titles: string[], tx: EntityManager) {
    const scope = workspaceScope(ws);
    // Array entries are OR-ed, so EVERY branch must repeat the workspace scope.
    const where = [
      ...(numbers.length ? [{ ...scope, caseNumber: In(numbers) }] : []),
      ...(titles.length ? [{ ...scope, title: In(titles) }] : []),
    ];
    // An empty list of branches would match every case there is.
    return where.length ? tx.find(Case, { where, order: { createdAt: 'ASC' } }) : Promise.resolve([]);
  }
  async create(ws: WorkspaceContext, data: CaseChanges, tx: EntityManager) {
    const repo = tx.getRepository(Case);
    const { id } = await repo.save(repo.create({
      title: data.title,
      caseNumber: data.caseNumber,
      court: data.court,
      workspaceType: ws.type,
      ownerUserId: ws.type === 'PERSONAL' ? ws.userId : null,
      chamberId: ws.chamberId,
      createdById: ws.userId,
      updatedById: ws.userId,
    }));
    // Re-read so the result carries every column, including database defaults.
    return tx.findOneByOrFail(Case, { id, ...workspaceScope(ws) });
  }
  async update(ws: WorkspaceContext, id: string, data: CaseChanges, tx: EntityManager) {
    await tx.update(Case, { id, ...workspaceScope(ws) }, { ...data, updatedById: ws.userId, updatedAt: new Date() });
  }
  async delete(ws: WorkspaceContext, id: string, tx: EntityManager) {
    await tx.delete(Case, { id, ...workspaceScope(ws) });
  }
}
