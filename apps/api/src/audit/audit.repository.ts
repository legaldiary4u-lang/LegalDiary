import { Injectable } from '@nestjs/common';
import { DataSource, In, LessThan } from 'typeorm';
import type { WorkspaceContext } from '../auth/decorators.js';
import { AuditLog } from '../database/entities.js';

/** The tenancy condition every audit query must include. */
function auditScope(ws: WorkspaceContext) {
  if (ws.type === 'PERSONAL') return { ownerUserId: ws.userId };
  if (!ws.chamberId) throw new Error('Chamber workspace without a chamber id');
  return { chamberId: ws.chamberId };
}

const newestFirst = { createdAt: 'DESC', id: 'DESC' } as const;

/** Read side of the audit log. It is written only through AuditService and never changed. */
@Injectable()
export class AuditRepository {
  constructor(private readonly db: DataSource) {}

  caseHistory(ws: WorkspaceContext, caseId: string) {
    return this.db.getRepository(AuditLog).find({ where: { ...auditScope(ws), entity: 'Case', entityId: caseId }, order: newestFirst, take: 100 });
  }

  hearingHistory(ws: WorkspaceContext, hearingId: string) {
    return this.db.getRepository(AuditLog).find({ where: { ...auditScope(ws), hearingId }, order: newestFirst, take: 100 });
  }

  /** The latest recorded title of each case. Read from the log, so it also names deleted cases. */
  async caseTitles(ws: WorkspaceContext, caseIds: string[]) {
    const titles = new Map<string, string>();
    if (!caseIds.length) return titles;
    const rows = await this.db.getRepository(AuditLog).find({ where: { ...auditScope(ws), entity: 'Case', entityId: In(caseIds) }, order: newestFirst });
    for (const row of rows) {
      const title = ((row.after ?? row.before) as { title?: string } | null)?.title;
      if (title && !titles.has(row.entityId)) titles.set(row.entityId, title);
    }
    return titles;
  }

  /** One page of workspace activity, starting after the entry `afterId`. Empty for an id from elsewhere. */
  async page(ws: WorkspaceContext, afterId: string | undefined, size: number) {
    const logs = this.db.getRepository(AuditLog);
    const scope = auditScope(ws);
    if (!afterId) return logs.find({ where: scope, order: newestFirst, take: size });
    const last = await logs.findOneBy({ ...scope, id: afterId });
    if (!last) return [];
    return logs.find({
      // Array entries are OR-ed, so EVERY branch must repeat the workspace scope.
      where: [{ ...scope, createdAt: LessThan(last.createdAt) }, { ...scope, createdAt: last.createdAt, id: LessThan(last.id) }],
      order: newestFirst,
      take: size,
    });
  }
}
