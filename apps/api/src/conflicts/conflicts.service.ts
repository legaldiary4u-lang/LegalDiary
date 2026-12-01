import { Injectable, NotFoundException } from '@nestjs/common';
import { DataSource, type EntityManager } from 'typeorm';
import type { WorkspaceContext } from '../auth/decorators.js';
import { can, canBeAssigned } from '../auth/permissions.js';
import { workspacesOf } from '../auth/workspace-resolver.js';
import { checkRange, todayInIndia } from '../common/dates.js';
import type { Hearing } from '../database/entities.js';
import type { HearingSession } from '../database/enums.js';
import { HearingsRepository } from '../hearings/hearings.repository.js';
import { HearingsService } from '../hearings/hearings.service.js';
import { userNames } from '../users/user-names.js';
import type { CheckConflictDto } from './dto.js';
import { clash, type Booking, type Certainty } from './overlap.js';

interface Times { date: string; session: HearingSession; time: string | null }

/**
 * One side of a conflict. A diary the viewer cannot open shows only when the lawyer is busy:
 * no title, court, id or diary name leaves it.
 */
export type ConflictSide =
  | (Times & { visible: true; hearingId: string; workspace: string; caseTitle: string; court: string })
  | (Times & { visible: false });

export interface Draft extends Booking {
  assignedLawyerId: string;
  /** A saved hearing this draft replaces. */
  excludeHearingId?: string;
}
export interface DraftClash { certainty: Certainty; hearing: ConflictSide }

/** The first and last date among them. */
const spanOf = (bookings: Booking[]) => {
  const dates = bookings.map((b) => b.date).sort();
  return [dates[0], dates[dates.length - 1]] as const;
};

/** Only bookings of one lawyer on one day can clash. */
const dayKey = (b: { assignedLawyerId: string; date: string }) => `${b.assignedLawyerId}|${b.date}`;
function byDay(hearings: Hearing[]) {
  const days = new Map<string, Hearing[]>();
  for (const h of hearings) {
    const day = days.get(dayKey(h));
    if (day) day.push(h);
    else days.set(dayKey(h), [h]);
  }
  return days;
}

/**
 * The only service that reads across workspaces: a lawyer's personal diary and every chamber they belong to.
 * Nothing is stored, so the answer always reflects the diaries as they are now.
 */
@Injectable()
export class ConflictsService {
  constructor(
    private readonly db: DataSource,
    private readonly hearings: HearingsRepository,
    private readonly assignees: HearingsService,
  ) {}

  /** Conflicts from today on with at least one side in this workspace. That side is listed first. */
  async list(ws: WorkspaceContext, from: string, to: string) {
    checkRange(from, to);
    const today = todayInIndia();
    const start = from > today ? from : today;
    if (start > to) return [];

    const here = (await this.hearings.list(ws, start, to)).filter((h) => h.status === 'SCHEDULED');
    if (!here.length) return [];
    const lawyers = [...new Set(here.map((h) => h.assignedLawyerId))];
    const diaries = await workspacesOf(this.db.manager, lawyers);
    // A reopened hearing can still name someone who has left, or may no longer be booked. Only this
    // workspace is read for them: their other diaries are no longer its business.
    for (const [lawyer, all] of diaries) {
      if (ws.type === 'CHAMBER' && !all.some((w) => w.chamberId === ws.chamberId && w.role && canBeAssigned(w.role))) {
        diaries.set(lawyer, [{ ...ws, userId: lawyer }]);
      }
    }
    const days = byDay(await this.hearings.listScheduledForLawyers(diaries, start, to));
    const present = await this.presenter(ws);
    const names = await userNames(this.db.manager, lawyers);
    const local = new Set(here.map((h) => h.id));

    return here.flatMap((own) => (days.get(dayKey(own)) ?? []).flatMap((other) => {
      // Two hearings of this workspace are one conflict, so only one of the two reports it.
      if (other.id === own.id || (local.has(other.id) && other.id < own.id)) return [];
      const certainty = clash(own, other);
      if (!certainty) return [];
      return [{ certainty, date: own.date, lawyer: names.get(own.assignedLawyerId) ?? null, hearings: [present(own), present(other)] }];
    }));
  }

  /** The conflicts one unsaved hearing would cause. */
  async check(ws: WorkspaceContext, dto: CheckConflictDto): Promise<DraftClash[]> {
    // The lawyer must be one this workspace may book, so nobody else's diary can be probed.
    const assignedLawyerId = await this.db.transaction((tx) => this.assignees.resolveAssignee(ws, dto.assignedLawyerId, tx));
    if (dto.excludeHearingId && !(await this.hearings.find(ws, dto.excludeHearingId))) {
      throw new NotFoundException('Hearing not found');
    }
    const { date, court, session, time, excludeHearingId } = dto;
    const [found] = await this.checkDrafts(ws, [{ date, court, session, time, excludeHearingId, assignedLawyerId }]);
    return found;
  }

  /**
   * For each draft, its clashes with saved hearings. The caller must already have verified that every
   * lawyer named may be booked in this workspace.
   */
  async checkDrafts(ws: WorkspaceContext, drafts: Draft[], tx: EntityManager = this.db.manager): Promise<DraftClash[][]> {
    const today = todayInIndia();
    const upcoming = drafts.filter((d) => d.date >= today);
    if (!upcoming.length) return drafts.map(() => []);
    const diaries = await workspacesOf(tx, [...new Set(upcoming.map((d) => d.assignedLawyerId))]);
    const days = byDay(await this.hearings.listScheduledForLawyers(diaries, ...spanOf(upcoming), tx));
    const present = await this.presenter(ws, tx);

    // Past drafts find nothing: only upcoming days were read.
    return drafts.map((draft) => (days.get(dayKey(draft)) ?? []).flatMap((h) => {
      if (h.id === draft.excludeHearingId) return [];
      const certainty = clash(draft, h);
      return certainty ? [{ certainty, hearing: present(h) }] : [];
    }));
  }

  /** Turns a hearing into what this viewer may see of it. Fields are named one by one, never copied wholesale. */
  private async presenter(ws: WorkspaceContext, tx: EntityManager = this.db.manager) {
    const own = (await workspacesOf(tx, [ws.userId])).get(ws.userId) ?? [];
    const readable = new Set(own.filter((w) => can(w.role, 'hearing:read')).map((w) => w.chamberId));
    return (h: Hearing): ConflictSide => {
      const { date, session, time } = h;
      const visible = h.workspaceType === 'PERSONAL' ? h.ownerUserId === ws.userId : readable.has(h.chamberId);
      if (!visible) return { visible, date, session, time };
      return {
        visible, date, session, time,
        hearingId: h.id,
        workspace: h.workspaceType === 'PERSONAL' ? 'personal' : `chamber:${h.chamberId}`,
        caseTitle: h.case.title,
        court: h.court,
      };
    };
  }
}
