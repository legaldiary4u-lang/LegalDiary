import type { INestApplication } from '@nestjs/common';
import type { DataSource } from 'typeorm';
import { todayInIndia } from '../src/common/dates.js';
import { ChamberMember } from '../src/database/entities.js';
import { chamber, harness, PAST } from './helpers.js';

describe('conflict detection (e2e)', () => {
  let app: INestApplication;
  let db: DataSource;
  const t = harness('p3c');
  const { ids, api, auth, as, seed, standard, newCase, newHearing } = t;
  let a: string, b: string; // "assoc" belongs to both chambers and has a personal diary.

  beforeAll(async () => {
    ({ app, db } = await t.start(['partner', 'assoc', 'clerk', 'other', 'outsider', 'temp']));
    a = chamber(await standard());
    b = chamber(await seed([['other', 'PARTNER'], ['assoc', 'ASSOCIATE']]));
  });
  afterAll(() => app.close());

  // Every test books its own day, so they cannot disturb each other.
  let days = 0;
  const newDay = () => new Date(Date.UTC(2090, 0, ++days)).toISOString().slice(0, 10);

  /** A hearing for "assoc" (or the lawyer given) in a workspace, booked by someone who works there. */
  async function book(ws: string, date: string, court: string, extra: Record<string, unknown> = {}, title = `Matter ${Math.random()}`) {
    const booker = ws === 'personal' ? 'assoc' : ws === a ? 'partner' : 'other';
    const c = await newCase(booker, ws, title);
    return newHearing(booker, ws, c.id, { date, court, ...(ws === 'personal' ? {} : { assignedLawyerId: ids.assoc }), ...extra });
  }
  const list = async (u: string, ws: string, from: string, to = from) =>
    (await api().get(`/conflicts?from=${from}&to=${to}`).set(as(u, ws)).expect(200)).body as { certainty: string; hearings: Record<string, unknown>[] }[];
  const check = (u: string, ws: string, body: object) => api().post('/conflicts/check').set(as(u, ws)).send(body);
  const BUSY = ['date', 'session', 'time', 'visible'];

  describe('across workspaces', () => {
    it('finds a personal and a chamber booking, and shows each viewer only what they may open', async () => {
      const day = newDay();
      const mine = await book('personal', day, 'Saket Private Court', { time: '10:30', courtroom: 'Secret room', judge: 'Secret judge' }, 'Private client matter');
      const theirs = await book(a, day, 'Delhi HC', { session: 'MORNING' }, 'Chamber matter');

      const [forPartner, ...more] = await list('partner', a, day);
      expect(more).toEqual([]);
      expect(forPartner).toMatchObject({ certainty: 'CONFIRMED', date: day, lawyer: { id: ids.assoc, name: 'assoc' } });
      expect(forPartner.hearings[0]).toMatchObject({ visible: true, hearingId: theirs.id, workspace: a, caseTitle: 'Chamber matter', court: 'Delhi HC' });
      expect(forPartner.hearings[1]).toEqual({ visible: false, date: day, session: 'UNSPECIFIED', time: '10:30' });
      const body = JSON.stringify(await list('partner', a, day));
      for (const secret of ['Private client matter', 'Saket', 'Secret', mine.id, 'personal']) expect(body).not.toContain(secret);
      const checked = (await check('clerk', a, { date: day, court: 'Tis Hazari', time: '11:00', assignedLawyerId: ids.assoc }).expect(200)).body;
      const hidden = checked.find((c: { hearing: { visible: boolean } }) => !c.hearing.visible);
      expect(Object.keys(hidden.hearing).sort()).toEqual(BUSY);
      expect(JSON.stringify(checked)).not.toContain('Saket');

      // The lawyer sees both, from either side.
      const fromChamber = await list('assoc', a, day);
      expect(fromChamber[0].hearings[1]).toMatchObject({ visible: true, hearingId: mine.id, workspace: 'personal', caseTitle: 'Private client matter' });
      const fromHome = await list('assoc', 'personal', day);
      expect(fromHome[0].hearings.map((h) => h.hearingId)).toEqual([mine.id, theirs.id]);
      // A colleague's own diary has nothing to report.
      expect(await list('partner', 'personal', day)).toEqual([]);
    });

    it('finds bookings in two chambers, hidden from whoever belongs to only one', async () => {
      const day = newDay();
      const inA = await book(a, day, 'Delhi HC', {}, 'Alpha matter');
      const inB = await book(b, day, 'Saket', {}, 'Beta matter');
      const [fromA] = await list('partner', a, day);
      expect(fromA.certainty).toBe('POSSIBLE');
      expect(Object.keys(fromA.hearings[1]).sort()).toEqual(BUSY);
      expect(JSON.stringify(fromA)).not.toContain('Beta matter');
      expect(JSON.stringify(fromA)).not.toContain(b.slice(8));
      const [fromB] = await list('other', b, day);
      expect(fromB.hearings[0]).toMatchObject({ visible: true, hearingId: inB.id });
      expect(JSON.stringify(fromB)).not.toContain('Alpha matter');
      expect((await list('assoc', b, day))[0].hearings.map((h) => h.hearingId)).toEqual([inB.id, inA.id]);
    });

    it('reports each pair within one workspace once', async () => {
      const day = newDay();
      const made = [await book(a, day, 'Court 1'), await book(a, day, 'Court 2'), await book(a, day, 'Court 3')];
      const pairs = (await list('partner', a, day)).map((c) => c.hearings.map((h) => String(h.hearingId)).sort().join());
      expect(pairs).toHaveLength(3);
      expect(new Set(pairs).size).toBe(3);
      expect(pairs.join()).toContain(made[0].id);
    });

    it('stops reading a chamber the lawyer no longer belongs to', async () => {
      const day = newDay();
      const former = chamber(await seed([['other', 'PARTNER'], ['temp', 'ASSOCIATE']]));
      const c = await newCase('other', former, 'Former chamber matter');
      await newHearing('other', former, c.id, { date: day, court: 'Old court', assignedLawyerId: ids.temp });
      const draft = { date: day, court: 'New court' };
      expect((await check('temp', 'personal', draft).expect(200)).body).toHaveLength(1);
      // Removed without a handover, so the hearing still names them.
      await db.getRepository(ChamberMember).delete({ chamberId: former.slice(8), userId: ids.temp });
      expect((await check('temp', 'personal', draft).expect(200)).body).toEqual([]);
    });

    it('tells a chamber nothing about the other diaries of someone it can no longer book', async () => {
      const day = newDay();
      const id = await standard();
      const former = chamber(id);
      const c = await newCase('partner', former);
      const held = await newHearing('partner', former, c.id, { date: day, court: 'Court 1', assignedLawyerId: ids.assoc, status: 'HEARD' });
      const second = await newHearing('partner', former, c.id, { date: day, court: 'Court 2', assignedLawyerId: ids.assoc, status: 'HEARD' });
      await book('personal', day, 'Elsewhere');
      // Only scheduled hearings are handed over on removal, so these still name the lawyer when reopened.
      await api().delete(`/members/${ids.assoc}`).set(as('partner', former)).expect(204);
      for (const h of [held, second]) await api().patch(`/hearings/${h.id}`).set(as('partner', former)).send({ status: 'SCHEDULED' }).expect(200);
      const found = await list('partner', former, day);
      // The clash between the chamber's own two hearings is still its business.
      const sorted = (list: unknown[]) => list.map(String).sort((x, y) => x.localeCompare(y));
      expect(found.map((f) => sorted(f.hearings.map((h) => h.hearingId)))).toEqual([sorted([held.id, second.id])]);
    });
  });

  describe('what is not a conflict', () => {
    it.each([
      ['the same court written differently', { court: ' delhi  H.C. ' }],
      ['another half of the day', { time: '14:30' }],
      ['another lawyer', { assignedLawyerId: 'partner' }],
    ])('%s', async (_label, extra: Record<string, string>) => {
      const day = newDay();
      await book(a, day, 'Delhi HC', { session: 'MORNING' });
      const other = extra.assignedLawyerId ? { assignedLawyerId: ids[extra.assignedLawyerId] } : {};
      await book(a, day, 'Saket', { session: 'UNSPECIFIED', ...extra, ...other, ...(extra.court ? { time: '10:00' } : {}) });
      expect(await list('partner', a, day)).toEqual([]);
    });

    it('another date', async () => {
      const [one, two] = [newDay(), newDay()];
      await book(a, one, 'Court 1');
      await book(a, two, 'Court 2');
      expect(await list('partner', a, one, two)).toEqual([]);
    });

    it.each(['HEARD', 'ADJOURNED', 'CANCELLED'])('a hearing that is %s', async (status) => {
      const day = newDay();
      await book(a, day, 'Court 1');
      await book(a, day, 'Court 2', { status });
      await book('personal', day, 'Court 3', { status });
      expect(await list('partner', a, day)).toEqual([]);
      expect((await check('partner', a, { date: day, court: 'Court 1', assignedLawyerId: ids.assoc }).expect(200)).body).toEqual([]);
    });

    it('a past date, while today still counts', async () => {
      await book(a, PAST, 'Court 1');
      await book('personal', PAST, 'Court 2');
      expect(await list('partner', a, PAST)).toEqual([]);
      expect((await check('partner', a, { date: PAST, court: 'Court 3', assignedLawyerId: ids.assoc }).expect(200)).body).toEqual([]);

      const today = todayInIndia();
      await book(a, today, 'Court 1');
      await book('personal', today, 'Court 2');
      const yesterday = new Date(Date.parse(`${today}T00:00:00Z`) - 86_400_000).toISOString().slice(0, 10);
      expect(await list('partner', a, yesterday, today)).toHaveLength(1);
    });
  });

  describe('checking before saving', () => {
    it('reports the clash a new hearing would cause, but not with the hearing being edited', async () => {
      const day = newDay();
      const saved = await book(a, day, 'Delhi HC', { time: '10:30' }, 'Saved matter');
      const draft = { date: day, court: 'Saket', session: 'MORNING', time: null, assignedLawyerId: ids.assoc };
      expect((await check('clerk', a, draft).expect(200)).body).toMatchObject([{ certainty: 'CONFIRMED', hearing: { visible: true, caseTitle: 'Saved matter' } }]);
      expect((await check('clerk', a, { ...draft, excludeHearingId: saved.id }).expect(200)).body).toEqual([]);
      // Nothing was written.
      expect((await api().get(`/hearings?date=${day}`).set(as('partner', a)).expect(200)).body).toHaveLength(1);
    });

    it('only answers about a lawyer this workspace may book', async () => {
      const day = newDay();
      const draft = { date: day, court: 'X' };
      await check('partner', a, { ...draft, assignedLawyerId: ids.outsider }).expect(400);
      await check('partner', a, { ...draft, assignedLawyerId: ids.clerk }).expect(400);
      await check('clerk', a, draft).expect(400);
      await check('partner', 'personal', { ...draft, assignedLawyerId: ids.assoc }).expect(400);
      await check('outsider', a, { ...draft, assignedLawyerId: ids.assoc }).expect(403);
      await api().get(`/conflicts?from=${day}&to=${day}`).set(as('outsider', a)).expect(403);
      await api().post('/conflicts/check').set(auth('partner')).send(draft).expect(403);
      await api().post('/conflicts/check').send(draft).expect(401);
      const elsewhere = await book(b, day, 'Y');
      await check('partner', a, { ...draft, assignedLawyerId: ids.assoc, excludeHearingId: elsewhere.id }).expect(404);
    });

    it('validates its input', async () => {
      const good = { date: '2099-01-01', court: 'X' };
      for (const bad of [{ date: '2099-02-30' }, { date: '01/01/2099' }, { court: '' }, { court: 'x'.repeat(192) }, { time: '25:00' }, { session: 'NIGHT' }, { extra: 1 }]) {
        await check('assoc', 'personal', { ...good, ...bad }).expect(400);
      }
      for (const query of ['', '?from=2099-01-01', '?from=2099-02-30&to=2099-03-01', '?from=2099-01-02&to=2099-01-01', '?from=2099-01-01&to=2101-01-01']) {
        await api().get(`/conflicts${query}`).set(as('assoc', 'personal')).expect(400);
      }
    });
  });
});
