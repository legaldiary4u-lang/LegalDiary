import type { INestApplication } from '@nestjs/common';
import { DiscoveryService, MetadataScanner } from '@nestjs/core';
import { createHash } from 'node:crypto';
import request from 'supertest';
import type { DataSource } from 'typeorm';
import { AuditService } from '../src/audit/audit.service.js';
import { IS_PUBLIC, NO_WORKSPACE, PERMISSION_KEY } from '../src/auth/decorators.js';
import { CasesRepository } from '../src/cases/cases.repository.js';
import { ChambersService } from '../src/chambers/chambers.service.js';
import { AuditLog, Case, Chamber, ChamberInvite, ChamberMember, Hearing } from '../src/database/entities.js';
import type { ChamberRole } from '../src/database/enums.js';
import { chamber, FUTURE, harness, PAST } from './helpers.js';

const byText = (a: unknown, b: unknown) => String(a).localeCompare(String(b));

describe('chambers, invites, members, history and copy (e2e)', () => {
  let app: INestApplication;
  let db: DataSource;
  const t = harness('p2');
  const { ids, sfx, email, api, auth, as, seed, standard, newCase, newHearing, logsFor, breakAudit } = t;

  const memberRows = (chamberId: string) => db.getRepository(ChamberMember).findBy({ chamberId });
  const partnerCount = async (id: string) => (await memberRows(id)).filter((m) => m.role === 'PARTNER').length;

  beforeAll(async () => {
    ({ app, db } = await t.start(['partner', 'assoc', 'clerk', 'partner2', 'other', 'outsider', 'temp', 'invitee']));
  });
  afterAll(() => app.close());

  it('every workspace route declares a permission', () => {
    const missing: string[] = [];
    let checked = 0;
    for (const { instance, metatype } of app.get(DiscoveryService).getControllers()) {
      const proto = Object.getPrototypeOf(instance);
      for (const name of app.get(MetadataScanner, { strict: false })?.getAllMethodNames(proto) ?? []) {
        const handler = proto[name];
        if (Reflect.getMetadata('path', handler) === undefined) continue;
        const meta = (key: string) => Reflect.getMetadata(key, handler) ?? Reflect.getMetadata(key, metatype!);
        if (meta(IS_PUBLIC) || meta(NO_WORKSPACE)) continue;
        checked++;
        if (!meta(PERMISSION_KEY)) missing.push(`${metatype!.name}.${name}`);
      }
    }
    expect(checked).toBeGreaterThan(20);
    expect(missing).toEqual([]);
  });

  describe('creating a chamber and inviting', () => {
    let id: string;
    const invite = async (who: string, role: ChamberRole = 'ASSOCIATE') =>
      (await api().post('/invites').set(as('partner', chamber(id))).send({ email: email(who).toUpperCase(), role }).expect(201)).body as { id: string; token: string };
    const accept = (u: string, token: string) => api().post('/invites/accept').set(auth(u)).send({ token });

    beforeAll(async () => {
      id = (await api().post('/chambers').set(auth('partner')).send({ name: '  Rao Chambers  ' }).expect(201)).body.id;
    });

    it('makes the creator its only Partner, audited, and reports it from /auth/me', async () => {
      const members = (await api().get('/members').set(as('partner', chamber(id))).expect(200)).body;
      expect(members).toMatchObject([{ userId: ids.partner, role: 'PARTNER', canBeAssigned: true, upcomingHearings: 0 }]);
      expect(Object.keys(members[0])).not.toContain('passwordHash');
      expect((await logsFor(id)).map((l) => [l.entity, l.action])).toEqual(expect.arrayContaining([['Chamber', 'CREATE'], ['ChamberMember', 'CREATE']]));
      const me = (await api().get('/auth/me').set(auth('partner')).expect(200)).body;
      expect(me.memberships).toEqual([expect.objectContaining({ chamberId: id, chamberName: 'Rao Chambers', role: 'PARTNER' })]);
      expect(me.memberships[0].permissions).toContain('member:manage');
      expect(me.personalPermissions).not.toContain('member:manage');
      await api().post('/chambers').set(auth('partner')).send({ name: '   ' }).expect(400);
      await api().post('/chambers').send({ name: 'x' }).expect(401);
    });

    it('needs both the secret link and the invited email, works once, and stores only a hash', async () => {
      const { token, id: inviteId } = await invite('invitee');
      const row = await db.getRepository(ChamberInvite).findOneByOrFail({ id: inviteId });
      expect(row.tokenHash).toBe(createHash('sha256').update(token).digest('hex'));
      expect(row.email).toBe(email('invitee'));
      const listed = (await api().get('/invites').set(as('partner', chamber(id))).expect(200)).body;
      expect(JSON.stringify(listed)).not.toContain(row.tokenHash);
      expect(JSON.stringify(listed)).not.toContain(token);

      await api().post('/invites/preview').set(auth('outsider')).send({ token }).expect(403);
      await accept('outsider', token).expect(403);
      await accept('invitee', 'wrong-token').expect(404);
      await api().post('/invites/accept').send({ token }).expect(401);
      expect((await api().post('/invites/preview').set(auth('invitee')).send({ token }).expect(200)).body).toMatchObject({ chamberName: 'Rao Chambers', role: 'ASSOCIATE' });
      await api().get('/cases').set(as('invitee', chamber(id))).expect(403);
      await accept('invitee', token).expect(200);
      await api().get('/cases').set(as('invitee', chamber(id))).expect(200);
      await accept('invitee', token).expect(404);
      await api().post('/invites').set(as('partner', chamber(id))).send({ email: email('invitee'), role: 'CLERK' }).expect(409);
      const audit = JSON.stringify(await logsFor(id));
      expect(audit).not.toContain(token);
      expect(audit).not.toContain(row.tokenHash);
    });

    it('refuses revoked, replaced and expired invites', async () => {
      const revoked = await invite('temp');
      await api().delete(`/invites/${revoked.id}`).set(as('partner', chamber(id))).expect(204);
      await api().delete(`/invites/${revoked.id}`).set(as('partner', chamber(id))).expect(404);
      await accept('temp', revoked.token).expect(404);
      const replaced = await invite('temp');
      const latest = await invite('temp');
      await accept('temp', replaced.token).expect(404);
      await db.getRepository(ChamberInvite).update({ id: latest.id }, { expiresAt: new Date(Date.now() - 1000) });
      await accept('temp', latest.token).expect(404);
      expect((await memberRows(id)).map((m) => m.userId)).not.toContain(ids.temp);
    });

    it('creates one membership when the same invite is accepted twice at once', async () => {
      for (let round = 0; round < 4; round++) {
        await db.getRepository(ChamberMember).delete({ chamberId: id, userId: ids.temp });
        const { token } = await invite('temp');
        const results = await Promise.all([accept('temp', token), accept('temp', token)]);
        expect(results.map((r) => r.status).sort(byText)).toEqual([200, 404]);
        expect((await memberRows(id)).filter((m) => m.userId === ids.temp)).toHaveLength(1);
      }
    });

    it('rolls back when the audit write fails', async () => {
      await db.getRepository(ChamberMember).delete({ chamberId: id, userId: ids.temp });
      const { token } = await invite('temp');
      let spy = breakAudit(1);
      await accept('temp', token).expect(500);
      spy.mockRestore();
      expect((await memberRows(id)).map((m) => m.userId)).not.toContain(ids.temp);
      await accept('temp', token).expect(200);

      const before = await db.getRepository(Chamber).count();
      spy = breakAudit(2);
      await api().post('/chambers').set(auth('outsider')).send({ name: 'Never' }).expect(500);
      spy.mockRestore();
      expect(await db.getRepository(Chamber).count()).toBe(before);
    });
  });

  describe('chamber names', () => {
    const create = (u: string, name: string) => api().post('/chambers').set(auth(u)).send({ name });
    const rename = (u: string, id: string, name: string) => api().patch('/chambers/current').set(as(u, chamber(id))).send({ name });
    /** Through the service, so the limit on creating chambers does not apply. */
    const made = async (u: string, name: string) => (await app.get(ChambersService).create(ids[u], name)).id;
    const nameOf = async (id: string) => (await db.getRepository(Chamber).findOneByOrFail({ id })).name;

    it('refuses a second chamber of the same name for one user, ignoring case and spacing', async () => {
      await create('partner', 'Iyer  Chambers').expect(201);
      const refused = await create('partner', '  iyer chambers ').expect(409);
      expect(refused.body.message).toBe('You already have a chamber with this name');
      await create('partner', 'IyerChambers').expect(201);
      // Another user's list is their own.
      await create('outsider', 'Iyer Chambers').expect(201);
    });

    it('counts a chamber the user joined, not only ones they created', async () => {
      const id = await seed([['partner', 'PARTNER'], ['assoc', 'ASSOCIATE']]);
      await rename('partner', id, 'Shared Name').expect(204);
      await create('assoc', 'shared name').expect(409);
    });

    it('lets a Partner rename, audited, and refuses a taken or invalid name', async () => {
      const taken = await made('partner', 'Taken');
      const id = await made('partner', 'Before');
      await rename('partner', id, 'taken').expect(409);
      await rename('partner', id, '   ').expect(400);
      await rename('partner', id, 'x'.repeat(121)).expect(400);
      await rename('partner', id, '  After  ').expect(204);
      expect(await nameOf(id)).toBe('After');
      // Its own name in other capitals is not a clash, and an unchanged name records nothing.
      await rename('partner', id, 'AFTER').expect(204);
      await rename('partner', id, 'AFTER').expect(204);
      const updates = (await logsFor(id)).filter((l) => l.entity === 'Chamber' && l.action === 'UPDATE');
      expect(updates.map((l) => [l.before, l.after])).toEqual([[{ name: 'Before' }, { name: 'After' }], [{ name: 'After' }, { name: 'AFTER' }]]);
      expect(await nameOf(taken)).toBe('Taken');
    });

    it('is for Partners of that chamber only', async () => {
      const id = await standard();
      const before = await nameOf(id);
      for (const u of ['assoc', 'clerk', 'outsider']) await rename(u, id, 'Mine now').expect(403);
      await api().patch('/chambers/current').set(as('partner', 'personal')).send({ name: 'Mine now' }).expect(403);
      expect(await nameOf(id)).toBe(before);
    });

    it('keeps the old name when the audit write fails', async () => {
      const id = await made('partner', 'Unchanged');
      const spy = breakAudit(1);
      await rename('partner', id, 'Changed').expect(500);
      spy.mockRestore();
      expect(await nameOf(id)).toBe('Unchanged');
    });

    it('lets only one of two simultaneous requests take a name', async () => {
      const a = await made('partner', 'Race A');
      const b = await made('partner', 'Race B');
      for (let round = 0; round < 4; round++) {
        const twins = await Promise.allSettled([made('partner', `Twin ${round}`), made('partner', `Twin ${round}`)]);
        expect(twins.map((r) => r.status).sort(byText)).toEqual(['fulfilled', 'rejected']);
        const renamed = await Promise.all([rename('partner', a, `Pick ${round}`), rename('partner', b, `Pick ${round}`)]);
        expect(renamed.map((r) => r.status).sort((x, y) => x - y)).toEqual([204, 409]);
      }
    });

    it('does not deadlock a rename against an invite being accepted', async () => {
      const id = await seed([['partner', 'PARTNER']]);
      for (let round = 0; round < 4; round++) {
        await db.getRepository(ChamberMember).delete({ chamberId: id, userId: ids.temp });
        const { token } = (await api().post('/invites').set(as('partner', chamber(id))).send({ email: email('temp'), role: 'ASSOCIATE' }).expect(201)).body;
        const results = await Promise.all([rename('partner', id, `Busy ${round}`), api().post('/invites/accept').set(auth('temp')).send({ token })]);
        expect(results.map((r) => r.status)).toEqual([204, 200]);
      }
    });
  });

  describe('role matrix on every route', () => {
    let ws: string, chamberId: string;
    beforeAll(async () => { chamberId = await standard(); ws = chamber(chamberId); });

    const hearing = async () => {
      const c = await newCase('partner', ws);
      return { c, h: await newHearing('partner', ws, c.id) };
    };
    const tempMember = async () => {
      await db.getRepository(ChamberMember).delete({ chamberId, userId: ids.temp });
      await db.getRepository(ChamberMember).insert({ chamberId, userId: ids.temp, role: 'CLERK' });
      return ids.temp;
    };
    const openInvite = async () => (await api().post('/invites').set(as('partner', ws)).send({ email: email('outsider'), role: 'CLERK' }).expect(201)).body.id as string;

    type Send = (u: string) => Promise<request.Response>;
    const call = (method: 'get' | 'post' | 'patch' | 'delete', path: string, u: string, body?: object) => {
      const r = api()[method](path).set(as(u, ws));
      return body ? r.send(body) : r;
    };
    /** A file upload to the import routes. A commit first needs the token from a dry run. */
    const upload = async (step: 'inspect' | 'dry-run' | 'commit', u: string) => {
      const file = Buffer.from(`Title,Date,Court\nImport ${Math.random()},01/06/2099,HC\n`);
      const send = (path: string, who: string, fields: Record<string, string>) =>
        api().post(`/imports/${path}`).set(as(who, ws)).field(fields).attach('file', file, 'diary.csv');
      const fields: Record<string, string> = { mapping: '{"title":0,"date":1,"court":2}', defaultLawyerId: ids.assoc };
      if (step === 'inspect') return send(step, u, {});
      if (step === 'commit') fields.token = (await send('dry-run', 'partner', fields).expect(200)).body.token;
      return send(step, u, fields);
    };
    // [route, success status, Partner, Associate, Clerk, request]
    const ROUTES: [string, number, boolean, boolean, boolean, Send][] = [
      ['GET /cases', 200, true, true, true, async (u) => call('get', '/cases', u)],
      ['GET /cases/:id', 200, true, true, true, async (u) => call('get', `/cases/${(await hearing()).c.id}`, u)],
      ['POST /cases', 201, true, true, true, async (u) => call('post', '/cases', u, { title: 'x' })],
      ['PATCH /cases/:id', 200, true, true, true, async (u) => call('patch', `/cases/${(await hearing()).c.id}`, u, { title: 'y' })],
      ['DELETE /cases/:id', 204, true, false, false, async (u) => call('delete', `/cases/${(await hearing()).c.id}`, u)],
      ['GET /hearings', 200, true, true, true, async (u) => call('get', `/hearings?date=${FUTURE}`, u)],
      ['GET /hearings/calendar', 200, true, true, true, async (u) => call('get', '/hearings/calendar?month=2099-06', u)],
      ['GET /hearings/:id', 200, true, true, true, async (u) => call('get', `/hearings/${(await hearing()).h.id}`, u)],
      ['POST /hearings', 201, true, true, true, async (u) => call('post', '/hearings', u, { caseId: (await hearing()).c.id, date: FUTURE, court: 'X', assignedLawyerId: ids.assoc })],
      ['PATCH /hearings/:id', 200, true, true, true, async (u) => call('patch', `/hearings/${(await hearing()).h.id}`, u, { judge: 'J' })],
      ['PATCH /hearings/:id (reassign)', 200, true, false, false, async (u) => call('patch', `/hearings/${(await hearing()).h.id}`, u, { assignedLawyerId: ids.assoc })],
      ['DELETE /hearings/:id', 204, true, false, false, async (u) => call('delete', `/hearings/${(await hearing()).h.id}`, u)],
      ['POST /hearings/:id/duplicate', 201, true, true, false, async (u) => call('post', `/hearings/${(await hearing()).h.id}/duplicate`, u, { target: 'personal' })],
      ['GET /cases/:id/history', 200, true, false, false, async (u) => call('get', `/cases/${(await hearing()).c.id}/history`, u)],
      ['GET /hearings/:id/history', 200, true, false, false, async (u) => call('get', `/hearings/${(await hearing()).h.id}/history`, u)],
      ['GET /audit', 200, true, false, false, async (u) => call('get', '/audit', u)],
      ['GET /members', 200, true, true, true, async (u) => call('get', '/members', u)],
      ['PATCH /members/:userId', 204, true, false, false, async (u) => call('patch', `/members/${await tempMember()}`, u, { role: 'ASSOCIATE' })],
      ['DELETE /members/:userId', 204, true, false, false, async (u) => call('delete', `/members/${await tempMember()}`, u)],
      ['GET /conflicts', 200, true, true, true, async (u) => call('get', `/conflicts?from=${FUTURE}&to=${FUTURE}`, u)],
      ['POST /conflicts/check', 200, true, true, true, async (u) => call('post', '/conflicts/check', u, { date: FUTURE, court: 'X', assignedLawyerId: ids.assoc })],
      ['POST /imports/inspect', 200, true, false, false, (u) => upload('inspect', u)],
      ['POST /imports/dry-run', 200, true, false, false, (u) => upload('dry-run', u)],
      ['POST /imports/commit', 200, true, false, false, (u) => upload('commit', u)],
      ['GET /invites', 200, true, false, false, async (u) => call('get', '/invites', u)],
      ['POST /invites', 201, true, false, false, async (u) => call('post', '/invites', u, { email: email('outsider'), role: 'CLERK' })],
      ['DELETE /invites/:id', 204, true, false, false, async (u) => call('delete', `/invites/${await openInvite()}`, u)],
    ];

    it.each(ROUTES)('%s', async (_route, ok, partner, assoc, clerk, send) => {
      for (const [u, allowed] of [['clerk', clerk], ['assoc', assoc], ['partner', partner]] as const) {
        expect([u, (await send(u)).status]).toEqual([u, allowed ? ok : 403]);
      }
    });
  });

  describe('isolation', () => {
    let a: string, b: string, caseId: string, hearingId: string, inviteId: string;
    beforeAll(async () => {
      a = await standard();
      b = await seed([['other', 'PARTNER']]);
      caseId = (await newCase('partner', chamber(a), 'Chamber A secret')).id;
      hearingId = (await newHearing('partner', chamber(a), caseId)).id;
      inviteId = (await api().post('/invites').set(as('partner', chamber(a))).send({ email: email('temp'), role: 'CLERK' }).expect(201)).body.id;
    });

    it('keeps non-members out of every route', async () => {
      for (const u of ['other', 'outsider']) {
        for (const path of ['/cases', `/hearings?date=${FUTURE}`, '/members', '/invites', '/audit', `/hearings/${hearingId}/history`]) {
          await api().get(path).set(as(u, chamber(a))).expect(403);
        }
        await api().delete(`/members/${ids.clerk}`).set(as(u, chamber(a))).expect(403);
        await api().post(`/hearings/${hearingId}/duplicate`).set(as(u, chamber(a))).send({ target: 'personal' }).expect(403);
      }
    });

    it('does not reach another chamber\'s records from one\'s own workspace', async () => {
      const own = as('other', chamber(b));
      await api().get(`/cases/${caseId}`).set(own).expect(404);
      await api().patch(`/hearings/${hearingId}`).set(own).send({ judge: 'x' }).expect(404);
      await api().patch(`/members/${ids.clerk}`).set(own).send({ role: 'PARTNER' }).expect(404);
      await api().delete(`/members/${ids.clerk}`).set(own).expect(404);
      await api().delete(`/invites/${inviteId}`).set(own).expect(404);
      await api().post(`/hearings/${hearingId}/duplicate`).set(own).send({ target: 'personal' }).expect(404);
      for (const path of [`/cases/${caseId}/history`, `/hearings/${hearingId}/history`]) {
        expect((await api().get(path).set(own).expect(200)).body.items).toEqual([]);
      }
      const activity = (await api().get('/audit').set(own).expect(200)).body;
      expect(JSON.stringify(activity)).not.toContain('Chamber A secret');
      const foreign = (await db.getRepository(AuditLog).findOneByOrFail({ entityId: caseId })).id;
      expect((await api().get(`/audit?after=${foreign}`).set(own).expect(200)).body.items).toEqual([]);
      expect((await api().get('/members').set(own).expect(200)).body).toHaveLength(1);
      expect((await api().get('/invites').set(own).expect(200)).body).toEqual([]);
      expect((await api().get(`/audit`).set(as('other', 'personal')).expect(200)).body.items).toEqual([]);
      await api().get('/members').set(as('partner', 'personal')).expect(403);
    });
  });

  describe('assigned lawyer, history and last updated by', () => {
    let ws: string, id: string, caseId: string;
    beforeAll(async () => { id = await standard(); ws = chamber(id); caseId = (await newCase('partner', ws)).id; });

    it('lets any role choose a Partner or Associate, but only a Partner change it', async () => {
      const post = (extra: object) => api().post('/hearings').set(as('clerk', ws)).send({ caseId, date: FUTURE, court: 'HC', ...extra });
      await post({}).expect(400);
      await post({ assignedLawyerId: ids.clerk }).expect(400);
      await post({ assignedLawyerId: ids.outsider }).expect(400);
      const h = (await post({ assignedLawyerId: ids.assoc }).expect(201)).body;
      expect(h).toMatchObject({ assignedLawyer: { id: ids.assoc, name: 'assoc' }, updatedBy: { name: 'clerk' } });
      await api().patch(`/hearings/${h.id}`).set(as('assoc', ws)).send({ assignedLawyerId: ids.partner }).expect(403);
      await api().patch(`/hearings/${h.id}`).set(as('partner', ws)).send({ assignedLawyerId: ids.clerk }).expect(400);

      // A lawyer who can no longer be assigned stays on old hearings, and does not block other edits.
      await db.getRepository(ChamberMember).update({ chamberId: id, userId: ids.assoc }, { role: 'CLERK' });
      await api().patch(`/hearings/${h.id}`).set(as('clerk', ws)).send({ judge: 'J. Rao', assignedLawyerId: ids.assoc }).expect(200);
      await db.getRepository(ChamberMember).update({ chamberId: id, userId: ids.assoc }, { role: 'ASSOCIATE' });
    });

    it('shows who changed what, and names the last editor', async () => {
      const h = await newHearing('partner', ws, caseId, { assignedLawyerId: ids.assoc });
      await api().patch(`/hearings/${h.id}`).set(as('clerk', ws)).send({ courtroom: '7' }).expect(200);
      expect((await api().get(`/hearings/${h.id}`).set(as('partner', ws)).expect(200)).body.updatedBy).toEqual({ id: ids.clerk, name: 'clerk' });
      const history = (await api().get(`/hearings/${h.id}/history`).set(as('partner', ws)).expect(200)).body;
      expect(history.items.map((i: { action: string; user: { name: string } }) => [i.action, i.user.name])).toEqual([['UPDATE', 'clerk'], ['CREATE', 'partner']]);
      expect(history.items[0].before.courtroom).toBeNull();
      expect(history.items[0].after.courtroom).toBe('7');
      expect(history.names[ids.assoc]).toBe('assoc');
      expect(history.cases[caseId]).toMatch(/^Matter /);

      await api().patch(`/cases/${caseId}`).set(as('assoc', ws)).send({ court: 'Saket' }).expect(200);
      expect((await api().get(`/cases/${caseId}`).set(as('clerk', ws)).expect(200)).body.updatedBy.name).toBe('assoc');
    });

    it('records each hearing removed along with its case, and keeps them in the activity list', async () => {
      const c = await newCase('partner', ws);
      const hearings = [await newHearing('partner', ws, c.id), await newHearing('partner', ws, c.id, { date: PAST })];
      await api().delete(`/cases/${c.id}`).set(as('partner', ws)).expect(204);
      for (const h of hearings) {
        const history = (await api().get(`/hearings/${h.id}/history`).set(as('partner', ws)).expect(200)).body;
        expect(history.items[0].action).toBe('DELETE');
      }
      const caseHistory = (await api().get(`/cases/${c.id}/history`).set(as('partner', ws)).expect(200)).body;
      expect(caseHistory.items[0].action).toBe('DELETE');
      const activity = (await api().get('/audit').set(as('partner', ws)).expect(200)).body;
      expect(activity.cases[c.id]).toBe(c.title);
      expect(activity.items.filter((i: { action: string }) => i.action === 'DELETE').length).toBeGreaterThanOrEqual(3);
    });

    it('pages through activity without gaps or repeats', async () => {
      for (let i = 0; i < 55; i++) await newCaseDirect(i);
      const seen: string[] = [];
      let after = '';
      do {
        const page = (await api().get(`/audit${after}`).set(as('partner', ws)).expect(200)).body;
        seen.push(...page.items.map((i: { id: string }) => i.id));
        after = page.next ? `?after=${page.next}` : '';
      } while (after);
      expect(seen).toHaveLength((await logsFor(id)).length);
      expect(new Set(seen).size).toBe(seen.length);
    });
    /** Audit rows written directly: faster than 55 requests, and several share a timestamp. */
    async function newCaseDirect(i: number) {
      await db.transaction((tx) => app.get(AuditService).record(tx, { type: 'CHAMBER', userId: ids.partner, chamberId: id, role: 'PARTNER' },
        { entity: 'Case', entityId: `bulk-${i}`, action: 'UPDATE' }));
    }

    it('gives the owner of a personal diary their own history', async () => {
      const c = await newCase('outsider', 'personal');
      expect((await api().get(`/cases/${c.id}/history`).set(as('outsider', 'personal')).expect(200)).body.items).toHaveLength(1);
      expect((await api().get(`/cases/${c.id}/history`).set(as('other', 'personal')).expect(200)).body.items).toEqual([]);
    });
  });

  describe('changing roles and removing members', () => {
    const remove = (by: string, chamberId: string, target: string, query = '') =>
      api().delete(`/members/${ids[target]}${query}`).set(as(by, chamber(chamberId)));
    const setRole = (by: string, chamberId: string, target: string, role: ChamberRole, extra = {}) =>
      api().patch(`/members/${ids[target]}`).set(as(by, chamber(chamberId))).send({ role, ...extra });

    it('always keeps one Partner', async () => {
      const id = await standard();
      await remove('partner', id, 'partner').expect(409);
      await setRole('partner', id, 'partner', 'ASSOCIATE').expect(409);
      await setRole('partner', id, 'partner', 'PARTNER').expect(204);
      expect(await partnerCount(id)).toBe(1);
    });

    it('keeps one Partner when two requests race', async () => {
      for (let round = 0; round < 6; round++) {
        const both: [string, ChamberRole][] = [['partner', 'PARTNER'], ['partner2', 'PARTNER']];
        const removals = await seed(both);
        const first = await Promise.all([remove('partner', removals, 'partner2'), remove('partner2', removals, 'partner')]);
        expect(first.map((r) => r.status).sort(byText)).toEqual([204, 403]);
        expect(await partnerCount(removals)).toBe(1);

        const demotions = await seed(both);
        const second = await Promise.all([setRole('partner', demotions, 'partner', 'CLERK'), setRole('partner2', demotions, 'partner2', 'CLERK')]);
        expect(second.map((r) => r.status).sort(byText)).toEqual([204, 409]);
        expect(await partnerCount(demotions)).toBe(1);
      }
    });

    it('hands upcoming hearings to a replacement and keeps history', async () => {
      const id = await seed([['partner', 'PARTNER'], ['assoc', 'ASSOCIATE'], ['clerk', 'CLERK'], ['partner2', 'PARTNER']]);
      const ws = chamber(id);
      const c = await newCase('assoc', ws);
      const upcoming = await newHearing('assoc', ws, c.id);
      const past = await newHearing('assoc', ws, c.id, { date: PAST });
      const heard = await newHearing('assoc', ws, c.id, { status: 'HEARD' });
      const members = (await api().get('/members').set(as('partner', ws)).expect(200)).body as { userId: string; upcomingHearings: number }[];
      expect(members.find((m) => m.userId === ids.assoc)!.upcomingHearings).toBe(1);

      await remove('partner', id, 'assoc').expect(409);
      await setRole('partner', id, 'assoc', 'CLERK').expect(409);
      await remove('partner', id, 'assoc', `?reassignTo=${ids.clerk}`).expect(400);
      await remove('partner', id, 'assoc', `?reassignTo=${ids.outsider}`).expect(400);
      await remove('partner', id, 'assoc', `?reassignTo=${ids.assoc}`).expect(400);

      // A failure on the very last audit write undoes the reassignment too.
      const spy = breakAudit(2);
      await remove('partner', id, 'assoc', `?reassignTo=${ids.partner2}`).expect(500);
      spy.mockRestore();
      const assignee = async (h: { id: string }) => (await db.getRepository(Hearing).findOneByOrFail({ id: h.id })).assignedLawyerId;
      expect(await assignee(upcoming)).toBe(ids.assoc);
      expect((await memberRows(id)).map((m) => m.userId)).toContain(ids.assoc);

      await remove('partner', id, 'assoc', `?reassignTo=${ids.partner2}`).expect(204);
      expect([await assignee(upcoming), await assignee(past), await assignee(heard)]).toEqual([ids.partner2, ids.assoc, ids.assoc]);
      await api().get('/cases').set(as('assoc', ws)).expect(403);
      const me = (await api().get('/auth/me').set(auth('assoc')).expect(200)).body;
      expect(me.memberships.map((m: { chamberId: string }) => m.chamberId)).not.toContain(id);
      expect((await api().get(`/hearings/${past.id}`).set(as('partner', ws)).expect(200)).body.assignedLawyer.name).toBe('assoc');
      const history = (await api().get(`/hearings/${upcoming.id}/history`).set(as('partner', ws)).expect(200)).body;
      expect(history.items.map((i: { action: string }) => i.action)).toEqual(['REASSIGN', 'CREATE']);
    });

    it('revokes invites that could let a removed or demoted member back, and moves the chamber admin', async () => {
      const id = await seed([['partner', 'PARTNER'], ['partner2', 'PARTNER']]);
      const ws = chamber(id);
      const send = async () => (await api().post('/invites').set(as('partner', ws)).send({ email: email('temp'), role: 'PARTNER' }).expect(201)).body.token as string;
      const demoted = await send();
      await setRole('partner2', id, 'partner', 'ASSOCIATE').expect(204);
      await api().post('/invites/accept').set(auth('temp')).send({ token: demoted }).expect(404);
      await setRole('partner2', id, 'partner', 'PARTNER').expect(204);
      const removed = await send();
      await remove('partner2', id, 'partner').expect(204);
      await api().post('/invites/accept').set(auth('temp')).send({ token: removed }).expect(404);
      expect((await db.getRepository(Chamber).findOneByOrFail({ id })).adminUserId).toBe(ids.partner2);
    });

    it('never leaves an upcoming hearing with a member removed while it was being added', async () => {
      const id = await standard();
      const ws = chamber(id);
      const c = await newCase('partner', ws);
      // Hold the new hearing just after its assignee has been checked, and remove that member meanwhile.
      // oxlint-disable-next-line typescript/unbound-method -- applied to the right instance below
      const real = CasesRepository.prototype.findForShare;
      let reached!: () => void;
      const checked = new Promise<void>((resolve) => { reached = resolve; });
      const spy = vi.spyOn(CasesRepository.prototype, 'findForShare').mockImplementationOnce(async function (this: CasesRepository, ...args) {
        reached();
        await new Promise((resolve) => setTimeout(resolve, 400));
        return real.apply(this, args);
      });
      const adding = api().post('/hearings').set(as('clerk', ws)).send({ caseId: c.id, date: FUTURE, court: 'HC', assignedLawyerId: ids.assoc }).then((r) => r);
      await checked;
      const removed = await remove('partner', id, 'assoc', `?reassignTo=${ids.partner}`);
      const added = await adding;
      spy.mockRestore();
      expect([added.status, removed.status]).toEqual([201, 204]);
      expect(await db.getRepository(Hearing).countBy({ chamberId: id, assignedLawyerId: ids.assoc })).toBe(0);
    });

    it('survives a case being deleted while a hearing is added to it', async () => {
      const id = await standard();
      const ws = chamber(id);
      for (let round = 0; round < 6; round++) {
        const c = await newCase('partner', ws);
        const [added, deleted] = await Promise.all([
          api().post('/hearings').set(as('partner', ws)).send({ caseId: c.id, date: FUTURE, court: 'HC' }),
          api().delete(`/cases/${c.id}`).set(as('partner', ws)),
        ]);
        expect(deleted.status).toBe(204);
        expect([201, 404]).toContain(added.status);
        if (added.status === 201) {
          const logs = await db.getRepository(AuditLog).findBy({ hearingId: added.body.id });
          expect(logs.map((l) => l.action).sort()).toEqual(['CREATE', 'DELETE']);
        }
      }
    });
  });

  describe('copying a hearing to another workspace', () => {
    let ws: string, id: string;
    const copy = (u: string, from: string, hearingId: string, body: object) => api().post(`/hearings/${hearingId}/duplicate`).set(as(u, from)).send(body);
    async function source(title: string) {
      const c = await newCase('partner', ws, title, { caseNumber: 'CS/99', court: 'Old Court' });
      const h = await newHearing('partner', ws, c.id, {
        court: 'Delhi HC', courtroom: '4', judge: 'J. Rao', session: 'MORNING', time: '10:30', status: 'ADJOURNED', assignedLawyerId: ids.assoc,
      });
      return { c, h };
    }
    beforeAll(async () => { id = await standard(); ws = chamber(id); });

    it('carries over only title, court, courtroom, judge and date', async () => {
      const { c, h } = await source(`Copy me ${sfx}`);
      const made = (await copy('partner', ws, h.id, { target: 'personal' }).expect(201)).body;
      expect(made).toMatchObject({
        workspaceType: 'PERSONAL', ownerUserId: ids.partner, chamberId: null, date: FUTURE, court: 'Delhi HC', courtroom: '4', judge: 'J. Rao',
        session: 'UNSPECIFIED', time: null, status: 'SCHEDULED', assignedLawyerId: ids.partner,
      });
      const madeCase = await db.getRepository(Case).findOneByOrFail({ id: made.caseId });
      expect(madeCase).toMatchObject({ title: c.title, court: 'Delhi HC', caseNumber: null, ownerUserId: ids.partner, chamberId: null });
      expect(made.caseId).not.toBe(c.id);
      const logs = await db.getRepository(AuditLog).findBy([{ entityId: made.id }, { entityId: made.caseId }]);
      expect(logs.map((l) => [l.entity, l.action, l.ownerUserId, l.chamberId]).sort(byText)).toEqual([
        ['Case', 'CREATE', ids.partner, null], ['Hearing', 'CREATE', ids.partner, null],
      ]);

      await copy('partner', ws, h.id, { target: 'personal' }).expect(409);
      const next = await newHearing('partner', ws, c.id, { date: '2099-07-01' });
      expect((await copy('partner', ws, next.id, { target: 'personal' }).expect(201)).body.caseId).toBe(made.caseId);
    });

    it('checks the target workspace and writes nothing when refused', async () => {
      const foreign = await seed([['other', 'PARTNER']]);
      const { h } = await source(`Refused ${sfx}`);
      const count = async () => [await db.getRepository(Case).count(), await db.getRepository(Hearing).count()];
      const before = await count();
      await copy('partner', ws, h.id, { target: chamber(foreign) }).expect(403);
      await copy('partner', ws, h.id, { target: 'chamber:nope' }).expect(403);
      await copy('partner', ws, h.id, { target: ws }).expect(400);
      await copy('partner', ws, h.id, { target: 'personal', assignedLawyerId: ids.assoc }).expect(400);
      await copy('clerk', ws, h.id, { target: 'personal' }).expect(403);
      await copy('partner', ws, h.id, { target: 'personal', notes: 'x' }).expect(400);
      for (const nth of [1, 2]) {
        const spy = breakAudit(nth);
        await copy('partner', ws, h.id, { target: 'personal' }).expect(500);
        spy.mockRestore();
      }
      expect(await count()).toEqual(before);
    });

    it('lets a clerk copy from personal into the chamber, choosing the lawyer', async () => {
      const c = await newCase('clerk', 'personal', `Clerk own ${sfx}`);
      const h = await newHearing('clerk', 'personal', c.id);
      await copy('clerk', 'personal', h.id, { target: ws }).expect(400);
      await copy('clerk', 'personal', h.id, { target: ws, assignedLawyerId: ids.clerk }).expect(400);
      const made = (await copy('clerk', 'personal', h.id, { target: ws, assignedLawyerId: ids.partner }).expect(201)).body;
      expect(made).toMatchObject({ chamberId: id, ownerUserId: null, assignedLawyerId: ids.partner });
    });

    it('creates one copy when asked twice at once', async () => {
      for (let round = 0; round < 4; round++) {
        const { h } = await source(`Race ${round} ${sfx}`);
        const results = await Promise.all([copy('partner', ws, h.id, { target: 'personal' }), copy('partner', ws, h.id, { target: 'personal' })]);
        expect(results.map((r) => r.status).sort(byText)).toEqual([201, 409]);
      }
    });
  });
});
