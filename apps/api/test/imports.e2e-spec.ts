import { ConflictException, type INestApplication } from '@nestjs/common';
import { ThrottlerGuard } from '@nestjs/throttler';
import type { DataSource } from 'typeorm';
import type { WorkspaceContext } from '../src/auth/decorators.js';
import { AuditLog, Case, Hearing } from '../src/database/entities.js';
import { HearingsRepository } from '../src/hearings/hearings.repository.js';
import { ImportsService } from '../src/imports/imports.service.js';
import { chamber, harness, PAST } from './helpers.js';
import { sheetXml, workbook, xlsx, type XlsxCell } from './xlsx.js';

const HEADER = ['Case Title', 'Case No', 'Date', 'Time', 'Court', 'Courtroom', 'Judge', 'Status', 'Lawyer Email'];
const MAPPING = { title: 0, caseNumber: 1, date: 2, time: 3, court: 4, courtroom: 5, judge: 6, status: 7, lawyerEmail: 8 };

type Row = Partial<Record<keyof typeof MAPPING, string>>;
type Report = {
  token: string;
  totals: { rows: number; create: number; duplicate: number; error: number; newCases: number; withConflicts: number };
  rows: { row: number; outcome: string; errors: string[]; note?: string; hearingId?: string; newCase?: boolean; lawyer?: { id: string }; conflicts: { certainty: string; hearing: object }[]; fileConflicts: { row: number }[] }[];
};

const cells = (r: Row) => (Object.keys(MAPPING) as (keyof typeof MAPPING)[]).map((k) => r[k] ?? '');
const csv = (rows: Row[]) => Buffer.from([HEADER, ...rows.map(cells)].map((line) => line.map((c) => `"${c.replace(/"/g, '""')}"`).join(',')).join('\r\n'));

describe('bulk import (e2e)', () => {
  let app: INestApplication;
  let db: DataSource;
  const t = harness('p3i');
  const { ids, sfx, email, api, auth, as, standard, newCase, newHearing, breakAudit } = t;
  // Uploads are rate limited per route; one test below checks that.
  const unlimited = vi.spyOn(ThrottlerGuard.prototype, 'canActivate').mockResolvedValue(true);

  beforeAll(async () => {
    ({ app, db } = await t.start(['partner', 'assoc', 'clerk', 'outsider', 'solo']));
  });
  afterAll(() => app.close());

  let serial = 0;
  const name = (label = 'Matter') => `${label} ${++serial} ${sfx}`;
  const row = (extra: Row = {}): Row => ({ title: name(), date: '01/06/2099', court: 'Delhi HC', ...extra });

  const send = (step: string, u: string, ws: string, file: Buffer | null, fields: Record<string, string | object> = {}) => {
    const request = api().post(`/imports/${step}`).set(as(u, ws));
    for (const [key, value] of Object.entries(fields)) void request.field(key, typeof value === 'string' ? value : JSON.stringify(value));
    return file ? request.attach('file', file, 'diary') : request;
  };
  const dryRun = async (u: string, ws: string, file: Buffer, fields: Record<string, string | object> = {}) =>
    (await send('dry-run', u, ws, file, { mapping: MAPPING, ...fields }).expect(200)).body as Report;
  const commit = (u: string, ws: string, file: Buffer, token: string, fields: Record<string, string | object> = {}) =>
    send('commit', u, ws, file, { mapping: MAPPING, ...fields, token });
  const run = async (u: string, ws: string, file: Buffer, fields: Record<string, string | object> = {}) =>
    (await commit(u, ws, file, (await dryRun(u, ws, file, fields)).token, fields).expect(200)).body as Report;

  const scopeOf = (ws: string, u: string) => (ws === 'personal' ? { ownerUserId: ids[u] } : { chamberId: ws.slice(8) });
  /** Everything a diary holds, to show that something changed nothing. */
  const counts = async (ws: string, u = 'solo') => {
    const where = scopeOf(ws, u);
    return Promise.all([db.getRepository(Case).countBy(where), db.getRepository(Hearing).countBy(where), db.getRepository(AuditLog).countBy(where)]);
  };

  describe('looking at a file', () => {
    it('returns the columns, a sample and a suggested mapping', async () => {
      const file = csv(Array.from({ length: 7 }, () => row()));
      const body = (await send('inspect', 'solo', 'personal', file).expect(200)).body;
      expect(body).toMatchObject({ headers: HEADER, rowCount: 7, suggestedMapping: MAPPING });
      expect(body.sample).toHaveLength(5);
      expect(body.sample[0].row).toBe(2);
    });

    it('reports the same from CSV and from a spreadsheet with real date and time cells', async () => {
      const title = name();
      const asCsv = csv([{ title, caseNumber: '12', date: '05/01/2099', time: '10:30', court: 'HC', status: 'Scheduled' }, { title: name(), date: '31/02/2099', court: 'HC' }]);
      const second = `Matter ${serial} ${sfx}`;
      const line: XlsxCell[] = [title, 12, { date: '2099-01-05' }, { time: '10:30' }, 'HC', null, null, 'Scheduled'];
      const asXlsx = xlsx([HEADER, line, [second, null, '31/02/2099', null, 'HC']]);
      const [a, b] = [await dryRun('solo', 'personal', asCsv), await dryRun('solo', 'personal', asXlsx)];
      expect(a.totals).toMatchObject({ create: 1, error: 1 });
      expect(b.rows).toEqual(a.rows);
      expect(b.token).not.toBe(a.token);
    });
  });

  describe('dry run', () => {
    it('writes nothing', async () => {
      const before = await counts('personal');
      expect((await dryRun('solo', 'personal', csv([row(), row()]))).totals).toMatchObject({ rows: 2, create: 2, newCases: 2 });
      expect(await counts('personal')).toEqual(before);
    });

    it('reports every unusable row by its number', async () => {
      const ws = chamber(await standard());
      const mail = email('assoc');
      const bad: Row[] = [
        { date: '30/02/2099' }, { date: '' }, { date: '1/6/99' }, { time: '25:00' }, { status: 'Done' }, { title: '' }, { court: '' },
        { title: 'x'.repeat(192) }, { caseNumber: 'x'.repeat(101) }, { courtroom: 'x'.repeat(101) }, { judge: 'x'.repeat(192) },
        { lawyerEmail: 'not-an-email' }, { lawyerEmail: email('clerk') }, { lawyerEmail: email('outsider') }, { lawyerEmail: '' },
      ];
      const file = csv([row({ lawyerEmail: mail.toUpperCase() }), ...bad.map((b) => row({ lawyerEmail: mail, ...b }))]);
      const report = await dryRun('partner', ws, file);
      expect(report.totals).toMatchObject({ rows: 16, create: 1, error: 15 });
      expect(report.rows.filter((r) => r.outcome === 'ERROR').map((r) => r.row)).toEqual(bad.map((_, i) => i + 3));
      for (const r of report.rows.slice(1)) expect([r.row, r.errors.length]).toEqual([r.row, 1]);
      expect(report.rows[0].lawyer).toEqual({ id: ids.assoc, name: 'assoc' });
    });

    it('handles a file in which no row can be used', async () => {
      const file = csv([row({ date: 'never' }), row({ title: '' })]);
      const before = await counts('personal');
      expect((await run('solo', 'personal', file)).totals).toMatchObject({ rows: 2, create: 0, error: 2 });
      expect(await counts('personal')).toEqual(before);
    });

    it('gives rows without a lawyer the one chosen for the file', async () => {
      const ws = chamber(await standard());
      const file = csv([row(), row({ lawyerEmail: email('partner') })]);
      expect((await dryRun('partner', ws, file)).totals).toMatchObject({ create: 1, error: 1 });
      const report = await dryRun('partner', ws, file, { defaultLawyerId: ids.assoc });
      expect(report.rows.map((r) => r.lawyer?.id)).toEqual([ids.assoc, ids.partner]);
      for (const defaultLawyerId of [ids.clerk, ids.outsider]) {
        await send('dry-run', 'partner', ws, file, { mapping: MAPPING, defaultLawyerId }).expect(400);
      }
      await send('dry-run', 'solo', 'personal', file, { mapping: MAPPING, defaultLawyerId: ids.assoc }).expect(400);
    });

    it('keeps personal hearings with their owner', async () => {
      const report = await dryRun('solo', 'personal', csv([row({ lawyerEmail: email('solo') }), row({ lawyerEmail: email('assoc') })]));
      expect(report.rows.map((r) => r.outcome)).toEqual(['CREATE', 'ERROR']);
    });

    it('reads dates in the chosen order', async () => {
      const file = csv([row({ date: '03/04/2099' })]);
      for (const [dateFormat, date] of [['DD/MM/YYYY', '2099-04-03'], ['MM/DD/YYYY', '2099-03-04']]) {
        expect((await dryRun('solo', 'personal', file, { dateFormat })).rows[0]).toMatchObject({ date });
      }
    });

    it('shows clashes with saved hearings, hidden where the viewer has no access, and between rows', async () => {
      const ws = chamber(await standard());
      const own = await newCase('assoc', 'personal', 'Private import clash');
      await newHearing('assoc', 'personal', own.id, { date: '2099-07-01', court: 'Private court' });
      const lawyerEmail = email('assoc');
      const file = csv([
        row({ date: '01/07/2099', court: 'Delhi HC', lawyerEmail }),
        row({ date: '01/07/2099', court: 'Saket', time: '10:00', lawyerEmail }),
        row({ date: '01/07/2099', court: 'Saket', lawyerEmail, status: 'Cancelled' }),
        row({ date: PAST.split('-').reverse().join('/'), court: 'A', lawyerEmail }),
        row({ date: PAST.split('-').reverse().join('/'), court: 'B', lawyerEmail }),
      ]);
      const report = await dryRun('partner', ws, file);
      expect(report.totals).toMatchObject({ create: 5, withConflicts: 2 });
      expect(report.rows[0].conflicts).toEqual([{ certainty: 'POSSIBLE', hearing: { visible: false, date: '2099-07-01', session: 'UNSPECIFIED', time: null } }]);
      expect(report.rows[0].fileConflicts).toEqual([{ row: 3, certainty: 'POSSIBLE' }]);
      expect(report.rows[1].fileConflicts).toEqual([{ row: 2, certainty: 'POSSIBLE' }]);
      expect(JSON.stringify(report)).not.toContain('Private');
    });
  });

  describe('commit', () => {
    it('creates cases once each, reuses saved ones, and audits every record', async () => {
      const ws = chamber(await standard());
      const byNumber = await newCase('partner', ws, name(), { caseNumber: 'CS/77/2099' });
      const byTitle = await newCase('partner', ws, name('Titled'));
      // The same title in another diary must not be used.
      const fresh = name('Fresh');
      await newCase('partner', 'personal', fresh);
      const file = csv([
        row({ title: 'A different spelling', caseNumber: 'cs/77/2099' }),
        row({ title: byTitle.title.toUpperCase() }),
        row({ title: fresh, date: '02/06/2099' }),
        row({ title: fresh, date: '03/06/2099', court: 'Saket', courtroom: '4', judge: 'J. Rao', time: '2:15 PM', status: 'Adjourned' }),
        row({ title: name(), date: 'bad' }),
      ]);
      const before = await counts(ws);
      const report = await run('partner', ws, file, { defaultLawyerId: ids.assoc });
      expect(report.totals).toMatchObject({ create: 4, error: 1, newCases: 1 });
      expect(await counts(ws)).toEqual([before[0] + 1, before[1] + 4, before[2] + 5]);

      const saved = await db.getRepository(Hearing).findBy({ chamberId: ws.slice(8) });
      const get = (i: number) => saved.find((h) => h.id === report.rows[i].hearingId)!;
      expect(get(0).caseId).toBe(byNumber.id);
      expect(get(1).caseId).toBe(byTitle.id);
      expect(get(2).caseId).toBe(get(3).caseId);
      expect(get(3)).toMatchObject({ court: 'Saket', courtroom: '4', judge: 'J. Rao', time: '14:15', status: 'ADJOURNED', assignedLawyerId: ids.assoc, createdById: ids.partner, workspaceType: 'CHAMBER', ownerUserId: null });
      for (const h of [get(0), get(3)]) {
        const logs = await db.getRepository(AuditLog).findBy({ entityId: h.id });
        expect(logs).toHaveLength(1);
        expect(logs[0]).toMatchObject({ entity: 'Hearing', action: 'CREATE', userId: ids.partner, hearingId: h.id });
        expect(JSON.stringify(logs[0].after)).not.toContain('importKey');
      }
      expect(await db.getRepository(AuditLog).countBy({ entityId: get(2).caseId, action: 'CREATE' })).toBe(1);
      const listed = (await api().get(`/hearings/${get(0).id}`).set(as('partner', ws)).expect(200)).body;
      expect(Object.keys(listed)).not.toContain('importKey');
    });

    it('needs a dry run of the same file, choices and diary', async () => {
      const ws = chamber(await standard());
      const file = csv([row({ lawyerEmail: email('partner') })]);
      const { token } = await dryRun('partner', ws, file);
      await commit('partner', ws, csv([row({ lawyerEmail: email('partner') })]), token).expect(409);
      await commit('partner', ws, file, token, { dateFormat: 'MM/DD/YYYY' }).expect(409);
      await commit('partner', ws, file, token, { mapping: { title: 0, date: 2, court: 4 } }).expect(409);
      await commit('partner', ws, file, token, { defaultLawyerId: ids.assoc }).expect(409);
      await commit('partner', 'personal', file, token).expect(409);
      await send('commit', 'partner', ws, file, { mapping: MAPPING }).expect(400);
      expect(await db.getRepository(Hearing).countBy({ chamberId: ws.slice(8) })).toBe(0);
    });

    it('adds nothing when any audit write fails', async () => {
      const file = csv([row(), row(), row()]);
      const { token } = await dryRun('solo', 'personal', file);
      const before = await counts('personal');
      // The first and the last of the six writes.
      for (const nth of [1, 6]) {
        const spy = breakAudit(nth);
        await commit('solo', 'personal', file, token).expect(500);
        spy.mockRestore();
        expect(await counts('personal')).toEqual(before);
      }
      await commit('solo', 'personal', file, token).expect(200);
    });

    it('checks the lawyers again, skipping rows whose lawyer has left', async () => {
      const id = await standard();
      const ws = chamber(id);
      const file = csv([row({ lawyerEmail: email('assoc') }), row({ lawyerEmail: email('partner') })]);
      const { token } = await dryRun('partner', ws, file);
      await api().delete(`/members/${ids.assoc}`).set(as('partner', ws)).expect(204);
      expect((await commit('partner', ws, file, token).expect(200)).body.totals).toMatchObject({ create: 1, error: 1 });
    });
  });

  describe('uploading again', () => {
    it('creates nothing, also after a hearing was moved', async () => {
      const file = csv([row({ title: name('Again') }), row({ title: name('Again'), time: '10:00' })]);
      const first = await run('solo', 'personal', file);
      expect(first.totals.create).toBe(2);
      const before = await counts('personal');
      expect((await run('solo', 'personal', file)).totals).toMatchObject({ create: 0, duplicate: 2 });
      await api().patch(`/hearings/${first.rows[0].hearingId}`).set(as('solo', 'personal')).send({ date: '2099-12-01', court: 'Moved' }).expect(200);
      const again = await run('solo', 'personal', file);
      expect(again.rows.map((r) => r.note)).toEqual(['Imported before', 'Imported before']);
      expect((await counts('personal')).slice(0, 2)).toEqual(before.slice(0, 2));
      // Deleted on purpose, so it may be brought back.
      await api().delete(`/hearings/${first.rows[0].hearingId}`).set(as('solo', 'personal')).expect(204);
      expect((await run('solo', 'personal', file)).totals).toMatchObject({ create: 1, duplicate: 1 });
    });

    it('skips a repeated row, and a hearing already entered by hand', async () => {
      const c = await newCase('solo', 'personal', name('By hand'));
      await newHearing('solo', 'personal', c.id, { date: '2099-06-01', court: 'Delhi HC' });
      const twice = row({ title: name('Twice') });
      const report = await dryRun('solo', 'personal', csv([row({ title: c.title, court: 'delhi h.c.', time: '10:00' }), twice, twice, row({ title: c.title, date: '02/06/2099' })]));
      expect(report.rows.map((r) => [r.outcome, r.note])).toEqual([
        ['DUPLICATE', 'Already listed for this case, date and court'], ['CREATE', undefined], ['DUPLICATE', 'Same as row 3'], ['CREATE', undefined],
      ]);
    });

    it('imports the same file into each diary separately', async () => {
      const ws = chamber(await standard());
      const file = csv([row({ title: name('Both') })]);
      expect((await run('partner', ws, file, { defaultLawyerId: ids.partner })).totals.create).toBe(1);
      expect((await run('partner', 'personal', file)).totals.create).toBe(1);
    });

    it('cannot create the same row twice even if both imports saw an empty diary', async () => {
      const file = csv([row({ title: name('Blind') })]);
      await run('solo', 'personal', file);
      const { token } = await dryRun('solo', 'personal', file);
      const before = await counts('personal');
      const spy = vi.spyOn(HearingsRepository.prototype, 'findImportKeys').mockResolvedValue(new Set());
      const listings = vi.spyOn(HearingsRepository.prototype, 'listingsOfCases').mockResolvedValue([]);
      const refused = await commit('solo', 'personal', file, token).expect(409);
      expect(refused.body.message).toContain('nothing was added');
      spy.mockRestore();
      listings.mockRestore();
      expect(await counts('personal')).toEqual(before);
    });

    it('creates one copy when committed twice at once', async () => {
      const ws = chamber(await standard());
      for (let round = 0; round < 4; round++) {
        const file = csv([row({ title: name('Race') }), row({ title: name('Race') })]);
        const { token } = await dryRun('partner', ws, file, { defaultLawyerId: ids.partner });
        const before = await counts(ws);
        const results = await Promise.all([1, 2].map(() => commit('partner', ws, file, token, { defaultLawyerId: ids.partner })));
        for (const r of results) expect([200, 409]).toContain(r.status);
        expect(await counts(ws)).toEqual([before[0] + 2, before[1] + 2, before[2] + 4]);
      }
    });
  });

  describe('refusals', () => {
    it('is for a Partner or the owner of a personal diary', async () => {
      const ws = chamber(await standard());
      const file = csv([row()]);
      for (const step of ['inspect', 'dry-run', 'commit']) {
        for (const u of ['assoc', 'clerk', 'outsider']) await send(step, u, ws, file, step === 'inspect' ? {} : { mapping: MAPPING }).expect(403);
        // No file is sent: these are refused before one is read.
        await api().post(`/imports/${step}`).expect(401);
        await api().post(`/imports/${step}`).set(auth('solo')).expect(403);
      }
    });

    it('refuses unusable files without failing', async () => {
      const far = workbook(sheetXml('<row r="1"><c r="A1"><v>1</v></c></row><row r="2"><c r="XFD1048576"><v>1</v></c></row>'));
      const cases: [Buffer, number][] = [
        [Buffer.alloc(0), 400], [Buffer.from('Title,Date,Court\n'), 400], [Buffer.from([0x25, 0x50, 0x44, 0x46, 0x00, 0xff]), 400],
        [Buffer.from('PK\x03\x04 not really a workbook'), 400], [far, 413], [workbook(sheetXml(' '.repeat(11 * 1024 * 1024))), 413],
        [csv(Array.from({ length: 1001 }, () => row())), 413], [Buffer.alloc(2 * 1024 * 1024 + 1, 97), 413],
      ];
      for (const [file, status] of cases) {
        const result = await send('inspect', 'solo', 'personal', file);
        expect([file.length, result.status]).toEqual([file.length, status]);
        expect(typeof result.body.message).toBe('string');
      }
      await send('inspect', 'solo', 'personal', null).expect(400);
      await send('inspect', 'solo', 'personal', csv([row()])).attach('file', csv([row()]), 'second').expect(400);
    });

    it('validates the choices sent with a file', async () => {
      const file = csv([row()]);
      const bad: Record<string, string | object>[] = [
        {}, { mapping: 'not json' }, { mapping: '[0,1,2]' }, { mapping: { title: 0, date: 2 } }, { mapping: { ...MAPPING, extra: 0 } },
        { mapping: { ...MAPPING, title: 99 } }, { mapping: { ...MAPPING, title: 2 } }, { mapping: MAPPING, dateFormat: 'YY/MM/DD' },
        { mapping: MAPPING, defaultLawyerId: 'me' }, { mapping: MAPPING, other: '1' },
      ];
      for (const fields of bad) {
        const result = await send('dry-run', 'solo', 'personal', file, fields);
        expect([fields, result.status]).toEqual([fields, 400]);
      }
    });

    it('limits how often files can be sent', async () => {
      unlimited.mockRestore();
      const statuses: number[] = [];
      for (let i = 0; i < 31; i++) statuses.push((await send('inspect', 'solo', 'personal', csv([row()]))).status);
      expect(statuses).toContain(429);
      vi.spyOn(ThrottlerGuard.prototype, 'canActivate').mockResolvedValue(true);
    });
  });

  it('finishes every commit when more run at once than there are database connections', async () => {
    const id = await standard();
    const ws: WorkspaceContext = { type: 'CHAMBER', userId: ids.partner, chamberId: id, role: 'PARTNER' };
    const user = { id: ids.partner, email: email('partner') };
    const files = Array.from({ length: 15 }, () => csv([row()]));
    const options = { mapping: MAPPING, defaultLawyerId: ids.partner };
    // Through the service, so that all of them are inside the database at the same moment.
    const service = app.get(ImportsService, { strict: false });
    const ready = await Promise.all(files.map(async (file) => ({ file, token: (await service.dryRun(ws, user, file, options)).token })));
    const results = await Promise.allSettled(ready.map(({ file, token }) => service.commit(ws, user, file, { ...options, token })));
    // Imports into one diary may collide; each must still finish, with a result or a 409.
    for (const r of results) if (r.status === 'rejected') expect(r.reason).toBeInstanceOf(ConflictException);
    expect(await db.getRepository(Hearing).countBy({ chamberId: id })).toBe(results.filter((r) => r.status === 'fulfilled').length);
  }, 20_000);

  it('imports 1,000 rows in a reasonable time', async () => {
    const ws = chamber(await standard());
    const file = csv(Array.from({ length: 1000 }, (_, i) => row({ date: `${String((i % 28) + 1).padStart(2, '0')}/08/2099`, time: i % 2 ? '10:00' : '15:00' })));
    const start = Date.now();
    const report = await run('partner', ws, file, { defaultLawyerId: ids.assoc });
    process.stdout.write(`1,000 rows: dry run and commit took ${Date.now() - start} ms\n`);
    expect(report.totals).toMatchObject({ create: 1000, newCases: 1000 });
  }, 60_000);
});
