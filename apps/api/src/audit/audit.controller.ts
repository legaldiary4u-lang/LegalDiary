import { Controller, Get, Param, ParseUUIDPipe, Query } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { RequirePermission, Workspace, type WorkspaceContext } from '../auth/decorators.js';
import type { AuditLog } from '../database/entities.js';
import { userNames } from '../users/user-names.js';
import { AuditRepository } from './audit.repository.js';
import { ActivityQuery } from './dto.js';

const PAGE = 50;

/** User ids that appear inside the recorded values. */
const mentioned = (value: object | null) => {
  const v = (value ?? {}) as { assignedLawyerId?: string; userId?: string; adminUserId?: string };
  return [v.assignedLawyerId, v.userId, v.adminUserId].filter((id): id is string => typeof id === 'string');
};

const caseOf = (r: AuditLog) => ((r.after ?? r.before) as { caseId?: string } | null)?.caseId;

@Controller()
export class AuditController {
  constructor(private readonly db: DataSource, private readonly logs: AuditRepository) {}

  @RequirePermission('audit:read') @Get('cases/:id/history')
  async caseHistory(@Workspace() ws: WorkspaceContext, @Param('id', ParseUUIDPipe) id: string) {
    return this.present(ws, await this.logs.caseHistory(ws, id));
  }

  @RequirePermission('audit:read') @Get('hearings/:id/history')
  async hearingHistory(@Workspace() ws: WorkspaceContext, @Param('id', ParseUUIDPipe) id: string) {
    return this.present(ws, await this.logs.hearingHistory(ws, id));
  }

  @RequirePermission('audit:read') @Get('audit')
  async activity(@Workspace() ws: WorkspaceContext, @Query() q: ActivityQuery) {
    const rows = await this.logs.page(ws, q.after, PAGE);
    return { ...(await this.present(ws, rows)), next: rows.length === PAGE ? rows[rows.length - 1].id : null };
  }

  private async present(ws: WorkspaceContext, rows: AuditLog[]) {
    const titles = await this.logs.caseTitles(ws, [...new Set(rows.flatMap((r) => caseOf(r) ?? []))]);
    const names = await userNames(this.db.manager, rows.flatMap((r) => [r.userId, ...mentioned(r.before), ...mentioned(r.after)]));
    return {
      items: rows.map((r) => ({
        id: r.id, entity: r.entity, entityId: r.entityId, action: r.action, before: r.before, after: r.after,
        createdAt: r.createdAt, user: names.get(r.userId) ?? null,
      })),
      /** Display name for every user id in `before` and `after`. */
      names: Object.fromEntries([...names.values()].map((u) => [u.id, u.name])),
      /** Title for every case a hearing entry belongs to. */
      cases: Object.fromEntries(titles),
    };
  }
}
