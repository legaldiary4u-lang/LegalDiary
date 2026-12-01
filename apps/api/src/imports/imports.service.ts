import { BadRequestException, ConflictException, Injectable } from '@nestjs/common';
import { createHash } from 'node:crypto';
import { DataSource, QueryFailedError, type EntityManager } from 'typeorm';
import { AuditService } from '../audit/audit.service.js';
import type { AuthUser, WorkspaceContext } from '../auth/decorators.js';
import { canBeAssigned } from '../auth/permissions.js';
import { CasesRepository } from '../cases/cases.repository.js';
import { MembersRepository } from '../chambers/members.repository.js';
import { ConflictsService, type DraftClash } from '../conflicts/conflicts.service.js';
import { clash, normaliseText, type Certainty } from '../conflicts/overlap.js';
import { todayInIndia } from '../common/dates.js';
import { HearingsRepository } from '../hearings/hearings.repository.js';
import { HearingsService } from '../hearings/hearings.service.js';
import { userNames, type UserName } from '../users/user-names.js';
import type { CommitImportDto, ImportOptionsDto } from './dto.js';
import { importKey } from './import-key.js';
import { IMPORT_FIELDS, mappingProblems, suggestMapping, type Mapping } from './mapping.js';
import { parseFile, type Cell, type Table } from './parse.js';
import { validateRow, type DateFormat, type ImportRow } from './validate.js';

const SAMPLE_ROWS = 5;
/** Enough to show there is a clash; one crowded day must not make the report enormous. */
const CLASHES_SHOWN = 5;
const DEFAULT_FORMAT: DateFormat = 'DD/MM/YYYY';
const RACE_CODES = ['ER_DUP_ENTRY', 'ER_LOCK_DEADLOCK', 'ER_LOCK_WAIT_TIMEOUT'];
const changed = () => new ConflictException('The diary changed during the import, so nothing was added. Run the dry run again.');

export interface RowReport extends Partial<ImportRow> {
  row: number;
  outcome: 'CREATE' | 'DUPLICATE' | 'ERROR';
  errors: string[];
  /** Why a duplicate was skipped. */
  note?: string;
  newCase?: boolean;
  lawyer?: UserName | null;
  /** Clashes with saved hearings, and with other rows of this file. */
  conflicts: DraftClash[];
  fileConflicts: { row: number; certainty: Certainty }[];
  /** Set by a commit. */
  hearingId?: string;
}
export interface ImportReport {
  /** Send it with the commit. */
  token: string;
  totals: { rows: number; create: number; duplicate: number; error: number; newCases: number; withConflicts: number };
  rows: RowReport[];
}

/** A case a row belongs to: either saved already, or to be created once for all its rows. */
type CaseTarget = { ids: string[] } | { create: Pick<ImportRow, 'title' | 'caseNumber' | 'court'>; id?: string };
interface Planned { report: RowReport; row: ImportRow; lawyerId: string; key: string; target: CaseTarget }

/** Who a row is for, given the email in it. */
type LawyerFor = (email: string | null) => { id: string } | { error: string };

const match = (value: string) => value.trim().toLowerCase();
const listing = (caseId: string, date: string, court: string) => JSON.stringify([caseId, date, normaliseText(court)]);

/**
 * Adds hearings from a file in three steps that keep nothing in between: look at the columns, try the
 * file out, then commit it. The commit checks every row again inside one transaction.
 */
@Injectable()
export class ImportsService {
  constructor(
    private readonly db: DataSource,
    private readonly cases: CasesRepository,
    private readonly hearings: HearingsRepository,
    private readonly assignees: HearingsService,
    private readonly members: MembersRepository,
    private readonly conflicts: ConflictsService,
    private readonly audit: AuditService,
  ) {}

  async inspect(file: Buffer) {
    const { headers, rows } = await parseFile(file);
    const text = (cell: Cell | undefined) => {
      if (!(cell instanceof Date)) return String(cell ?? '').slice(0, 200);
      const iso = cell.toISOString();
      return iso < '1900' ? iso.slice(11, 16) : iso.slice(0, 10);
    };
    return {
      headers,
      sample: rows.slice(0, SAMPLE_ROWS).map((r) => ({ row: r.number, cells: headers.map((_, i) => text(r.cells[i])) })),
      rowCount: rows.length,
      suggestedMapping: suggestMapping(headers),
    };
  }

  /** What a commit would do. Writes nothing. */
  async dryRun(ws: WorkspaceContext, user: AuthUser, file: Buffer, options: ImportOptionsDto): Promise<ImportReport> {
    const table = await parseFile(file);
    const lawyerFor = await this.lawyers(ws, user, options.defaultLawyerId);
    const { rows } = await this.plan(ws, lawyerFor, table, options, this.db.manager);
    return this.report(this.token(ws, file, options), rows);
  }

  /** Adds every row that can be added, or, if anything fails, none of them. */
  async commit(ws: WorkspaceContext, user: AuthUser, file: Buffer, options: CommitImportDto): Promise<ImportReport> {
    if (options.token !== this.token(ws, file, options)) {
      throw new ConflictException('The file or the choices changed since the dry run. Run it again.');
    }
    const table = await parseFile(file);
    // Read before the transaction: a transaction that waits for a second connection can exhaust the pool.
    // The lawyers it relies on are checked again, and locked, inside it.
    const lawyerFor = await this.lawyers(ws, user, options.defaultLawyerId);
    const rows = await this.db.transaction(async (tx) => {
      // Locks go in the usual order: memberships, then cases, then hearings.
      const { rows, planned } = await this.plan(ws, lawyerFor, table, options, tx, true);
      await this.write(ws, planned, tx);
      return rows;
    }).catch((error: unknown) => {
      // Another import or edit got there first.
      if (error instanceof QueryFailedError && RACE_CODES.includes((error.driverError as { code?: string }).code ?? '')) throw changed();
      throw error;
    });
    return this.report(options.token, rows);
  }

  /** Decides what happens to every row. With `lock`, holds the lawyers and cases it relies on. */
  private async plan(ws: WorkspaceContext, lawyerFor: LawyerFor, table: Table, options: ImportOptionsDto, tx: EntityManager, lock = false) {
    const problems = mappingProblems(options.mapping, table.headers.length);
    if (problems.length) throw new BadRequestException(problems);

    const rows: RowReport[] = [];
    const valid: Omit<Planned, 'target'>[] = [];
    for (const { number, cells } of table.rows) {
      const { row, errors } = validateRow(cells, options.mapping as Mapping, options.dateFormat ?? DEFAULT_FORMAT);
      const lawyer = lawyerFor(row.lawyerEmail ?? null);
      if ('error' in lawyer && !errors.some((e) => e.startsWith('Lawyer email'))) errors.push(lawyer.error);
      const report: RowReport = { ...row, row: number, outcome: errors.length ? 'ERROR' : 'CREATE', errors, conflicts: [], fileConflicts: [] };
      rows.push(report);
      if (!errors.length && 'id' in lawyer) {
        valid.push({ report, row: row as ImportRow, lawyerId: lawyer.id, key: importKey(row as ImportRow) });
      }
    }

    if (lock) {
      for (const id of [...new Set(valid.map((v) => v.lawyerId))].sort()) await this.assignees.resolveAssignee(ws, id, tx);
    }
    const planned = await this.sort(ws, valid, tx);
    if (lock) {
      const caseIds = new Set(planned.flatMap((p) => ('ids' in p.target ? [p.target.ids[0]] : [])));
      for (const id of [...caseIds].sort()) {
        if (!(await this.cases.findForShare(ws, id, tx))) throw changed();
      }
    }
    await this.findClashes(ws, planned, tx);
    const names = await userNames(tx, valid.map((v) => v.lawyerId));
    for (const v of valid) v.report.lawyer = names.get(v.lawyerId) ?? null;
    return { rows, planned };
  }

  /** Who each row's hearing is for. Only this workspace's lawyers can be named. */
  private async lawyers(ws: WorkspaceContext, user: AuthUser, defaultId: string | undefined): Promise<LawyerFor> {
    if (ws.type === 'PERSONAL') {
      if (defaultId && defaultId !== ws.userId) throw new BadRequestException('Personal hearings are assigned to you');
      return (email) => (!email || email === user.email.toLowerCase()
        ? { id: ws.userId }
        : { error: 'Lawyer email is not yours: personal hearings are assigned to you' });
    }
    const members = await this.members.list(ws);
    const assignable = members.filter((m) => canBeAssigned(m.role));
    if (defaultId && !assignable.some((m) => m.userId === defaultId)) {
      throw new BadRequestException('The assigned lawyer must be a Partner or Associate of this chamber');
    }
    const byEmail = new Map(assignable.map((m) => [m.user.email.toLowerCase(), m.userId]));
    return (email) => {
      if (!email) return defaultId ? { id: defaultId } : { error: 'Lawyer email is missing: add it, or choose a lawyer for such rows' };
      const id = byEmail.get(email);
      return id ? { id } : { error: 'Lawyer email does not belong to a Partner or Associate of this chamber' };
    };
  }

  /** Marks duplicates, and finds the case each remaining row goes into. */
  private async sort(ws: WorkspaceContext, valid: Omit<Planned, 'target'>[], tx: EntityManager): Promise<Planned[]> {
    const imported = await this.hearings.findImportKeys(ws, valid.map((v) => v.key), tx);
    const saved = await this.cases.findByNumbersOrTitles(
      ws,
      valid.flatMap((v) => v.row.caseNumber ?? []),
      valid.filter((v) => !v.row.caseNumber).map((v) => v.row.title),
      tx,
    );
    // A case is matched by its number when the row has one, otherwise by its title. The oldest match is used.
    const byNumber = new Map<string, CaseTarget>();
    const byTitle = new Map<string, CaseTarget>();
    const remember = (map: Map<string, CaseTarget>, name: string, id: string) => {
      const known = map.get(match(name));
      if (!known) map.set(match(name), { ids: [id] });
      else if ('ids' in known) known.ids.push(id);
    };
    for (const c of saved) {
      if (c.caseNumber) remember(byNumber, c.caseNumber, c.id);
      remember(byTitle, c.title, c.id);
    }
    const listed = new Set((await this.hearings.listingsOfCases(ws, saved.map((c) => c.id), tx)).map((h) => listing(h.caseId, h.date, h.court)));

    const first = new Map<string, number>();
    const planned: Planned[] = [];
    for (const v of valid) {
      const { report, row, key } = v;
      const skip = (note: string) => { report.outcome = 'DUPLICATE'; report.note = note; };
      if (imported.has(key)) { skip('Imported before'); continue; }
      const earlier = first.get(key);
      if (earlier !== undefined) { skip(`Same as row ${earlier}`); continue; }
      first.set(key, report.row);

      let target = row.caseNumber ? byNumber.get(match(row.caseNumber)) : byTitle.get(match(row.title));
      if (target && 'ids' in target && target.ids.some((id) => listed.has(listing(id, row.date, row.court)))) {
        skip('Already listed for this case, date and court');
        continue;
      }
      if (!target) {
        target = { create: { title: row.title, caseNumber: row.caseNumber, court: row.court } };
        if (row.caseNumber) byNumber.set(match(row.caseNumber), target);
        if (!byTitle.has(match(row.title))) byTitle.set(match(row.title), target);
        report.newCase = true;
      }
      planned.push({ ...v, target });
    }
    return planned;
  }

  private async findClashes(ws: WorkspaceContext, planned: Planned[], tx: EntityManager) {
    const today = todayInIndia();
    // Only hearings still to happen can clash.
    const booked = planned.filter((p) => p.row.status === 'SCHEDULED' && p.row.date >= today);
    const drafts = booked.map((p) => ({ ...p.row, assignedLawyerId: p.lawyerId }));
    const saved = await this.conflicts.checkDrafts(ws, drafts, tx);
    const days = new Map<string, Planned[]>();
    booked.forEach((p, i) => {
      p.report.conflicts = saved[i].slice(0, CLASHES_SHOWN);
      const day = `${p.lawyerId}|${p.row.date}`;
      const others = days.get(day) ?? [];
      for (const other of others) {
        const certainty = clash(other.row, p.row);
        if (!certainty) continue;
        for (const [one, two] of [[p, other], [other, p]]) {
          if (one.report.fileConflicts.length < CLASHES_SHOWN) one.report.fileConflicts.push({ row: two.report.row, certainty });
        }
      }
      days.set(day, [...others, p]);
    });
  }

  private async write(ws: WorkspaceContext, planned: Planned[], tx: EntityManager) {
    for (const { report, row, lawyerId, key, target } of planned) {
      let caseId = 'ids' in target ? target.ids[0] : target.id;
      if (!caseId) {
        const created = await this.cases.create(ws, (target as Extract<CaseTarget, { create: object }>).create, tx);
        await this.audit.record(tx, ws, { entity: 'Case', entityId: created.id, action: 'CREATE', after: created });
        caseId = (target as Extract<CaseTarget, { create: object }>).id = created.id;
      }
      const { date, session, time, court, courtroom, judge, status } = row;
      const hearing = await this.hearings.create(
        ws, { caseId, date, session, time, court, courtroom, judge, status, assignedLawyerId: lawyerId, importKey: key }, tx,
      );
      await this.audit.record(tx, ws, { entity: 'Hearing', entityId: hearing.id, hearingId: hearing.id, action: 'CREATE', after: hearing });
      report.hearingId = hearing.id;
    }
  }

  /**
   * Ties a commit to the dry run of the same file, diary and choices. It guards against mistakes, not
   * against a hostile client: the commit validates everything again regardless.
   */
  private token(ws: WorkspaceContext, file: Buffer, { mapping, dateFormat, defaultLawyerId }: ImportOptionsDto) {
    const columns = IMPORT_FIELDS.map((field) => (mapping as Mapping)[field] ?? null);
    return createHash('sha256')
      .update(JSON.stringify([ws.chamberId ?? ws.userId, columns, dateFormat ?? DEFAULT_FORMAT, defaultLawyerId ?? null]))
      .update(file)
      .digest('hex');
  }

  private report(token: string, rows: RowReport[]): ImportReport {
    const count = (outcome: RowReport['outcome']) => rows.filter((r) => r.outcome === outcome).length;
    return {
      token,
      totals: {
        rows: rows.length,
        create: count('CREATE'),
        duplicate: count('DUPLICATE'),
        error: count('ERROR'),
        newCases: rows.filter((r) => r.newCase).length,
        withConflicts: rows.filter((r) => r.conflicts.length || r.fileConflicts.length).length,
      },
      rows,
    };
  }
}
