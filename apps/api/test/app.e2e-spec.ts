import type { INestApplication } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Test } from '@nestjs/testing';
import type { Response } from 'express';
import request from 'supertest';
import { DataSource } from 'typeorm';
import { AppModule } from '../src/app.module.js';
import { AuditService } from '../src/audit/audit.service.js';
import { RefreshCookie } from '../src/auth/refresh-cookie.js';
import { parseOrigins } from '../src/config/env.js';
import { AuditLog, Case, Chamber, ChamberMember } from '../src/database/entities.js';
import { setupApp } from '../src/setup-app.js';

describe('tenancy, roles, audit (e2e)', () => {
  let app: INestApplication;
  let db: DataSource;
  const tok: Record<string, string> = {};
  const ids: Record<string, string> = {};
  let chamberA: string, chamberB: string;
  const sfx = Date.now();

  const api = () => request(app.getHttpServer());
  const as = (u: string, ws: string) => ({ Authorization: `Bearer ${tok[u]}`, 'X-Workspace': ws });

  async function signup(key: string) {
    const r = await api().post('/auth/signup').send({ name: key, email: `${key}-${sfx}@t.test`, password: 'correct-horse-battery' }).expect(201);
    tok[key] = r.body.accessToken;
    ids[key] = (await api().get('/auth/me').set('Authorization', `Bearer ${tok[key]}`).expect(200)).body.id;
  }

  beforeAll(async () => {
    const mod = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = mod.createNestApplication();
    setupApp(app);
    await app.init();
    db = app.get(DataSource);
    await db.runMigrations();

    for (const u of ['alice', 'bob', 'partnerA', 'clerkA', 'assocA', 'partnerB', 'outsider']) await signup(u);
    const chambers = db.getRepository(Chamber);
    chamberA = (await chambers.save(chambers.create({ name: 'A', adminUserId: ids.partnerA }))).id;
    chamberB = (await chambers.save(chambers.create({ name: 'B', adminUserId: ids.partnerB }))).id;
    await db.getRepository(ChamberMember).insert([
      { chamberId: chamberA, userId: ids.partnerA, role: 'PARTNER' },
      { chamberId: chamberA, userId: ids.clerkA, role: 'CLERK' },
      { chamberId: chamberA, userId: ids.assocA, role: 'ASSOCIATE' },
      { chamberId: chamberB, userId: ids.partnerB, role: 'PARTNER' },
    ]);
  });
  afterAll(() => app.close());

  it('rejects unauthenticated and missing/invalid workspace', async () => {
    await api().get('/cases').expect(401);
    await api().get('/cases').set('Authorization', `Bearer ${tok.alice}`).expect(403);
    await api().get('/cases').set({ Authorization: `Bearer ${tok.alice}`, 'X-Workspace': 'chamber:not-a-uuid' }).expect(403);
  });

  it('personal workspaces are isolated between users', async () => {
    const c = await api().post('/cases').set(as('alice', 'personal')).send({ title: 'Alice v State' }).expect(201);
    expect((await api().get('/cases').set(as('bob', 'personal')).expect(200)).body).toHaveLength(0);
    await api().get(`/cases/${c.body.id}`).set(as('bob', 'personal')).expect(404);
    await api().patch(`/cases/${c.body.id}`).set(as('bob', 'personal')).send({ title: 'x' }).expect(404);
    await api().delete(`/cases/${c.body.id}`).set(as('bob', 'personal')).expect(404);
    await api().get(`/cases/${c.body.id}`).set(as('alice', 'personal')).expect(200);
  });

  it('case search stays inside the workspace and treats wildcards literally', async () => {
    await api().post('/cases').set(as('alice', 'personal')).send({ title: 'Searchable Matter', caseNumber: 'CS/42' }).expect(201);
    const search = async (user: string, q: string) =>
      (await api().get('/cases').query({ q }).set(as(user, 'personal')).expect(200)).body as { title: string }[];
    expect(await search('alice', 'searchable')).toHaveLength(1);
    expect(await search('alice', 'cs/42')).toHaveLength(1);
    expect(await search('bob', 'searchable')).toHaveLength(0);
    expect(await search('bob', 'CS/42')).toHaveLength(0);
    expect(await search('alice', '%')).toHaveLength(0);
    expect(await search('alice', '_')).toHaveLength(0);
  });

  it('a missing tenant id fails loudly instead of widening a query', async () => {
    await expect(db.getRepository(Case).findBy({ ownerUserId: undefined })).rejects.toThrow();
  });

  it('timestamps are stored in UTC and a failed audit write rolls the change back', async () => {
    const before = Date.now();
    const c = (await api().post('/cases').set(as('alice', 'personal')).send({ title: 'Clock' }).expect(201)).body;
    expect(Math.abs(new Date(c.createdAt).getTime() - before)).toBeLessThan(60_000);
    const [row] = await db.query('SELECT TIMESTAMPDIFF(SECOND, created_at, UTC_TIMESTAMP()) AS age FROM `case` WHERE id = ?', [c.id]);
    expect(Math.abs(Number(row.age))).toBeLessThan(60);

    const audit = vi.spyOn(app.get(AuditService), 'record').mockRejectedValueOnce(new Error('audit down'));
    await api().patch(`/cases/${c.id}`).set(as('alice', 'personal')).send({ title: 'Changed' }).expect(500);
    audit.mockRestore();
    expect((await api().get(`/cases/${c.id}`).set(as('alice', 'personal')).expect(200)).body.title).toBe('Clock');
  });

  it('non-members cannot enter a chamber workspace', async () => {
    await api().get('/cases').set(as('outsider', `chamber:${chamberA}`)).expect(403);
    await api().get('/cases').set(as('partnerB', `chamber:${chamberA}`)).expect(403);
    await api().post('/cases').set(as('alice', `chamber:${chamberA}`)).send({ title: 'x' }).expect(403);
  });

  it('chambers and personal diaries do not leak into each other', async () => {
    const c = await api().post('/cases').set(as('partnerA', `chamber:${chamberA}`)).send({ title: 'Firm matter' }).expect(201);
    expect((await api().get('/cases').set(as('partnerA', 'personal')).expect(200)).body).toHaveLength(0);
    expect((await api().get('/cases').set(as('partnerB', `chamber:${chamberB}`)).expect(200)).body).toHaveLength(0);
    // Same case id, wrong workspace -> not found, even for a member of both kinds of space.
    await api().get(`/cases/${c.body.id}`).set(as('partnerA', 'personal')).expect(404);
    await api().get(`/cases/${c.body.id}`).set(as('partnerB', `chamber:${chamberB}`)).expect(404);
  });

  it('role matrix is enforced: clerk adds/edits but cannot delete', async () => {
    const ws = `chamber:${chamberA}`;
    const c = await api().post('/cases').set(as('clerkA', ws)).send({ title: 'Clerk entry' }).expect(201);
    await api().patch(`/cases/${c.body.id}`).set(as('clerkA', ws)).send({ title: 'Clerk edit' }).expect(200);
    await api().delete(`/cases/${c.body.id}`).set(as('clerkA', ws)).expect(403);
    await api().delete(`/cases/${c.body.id}`).set(as('assocA', ws)).expect(403);
    await api().delete(`/cases/${c.body.id}`).set(as('partnerA', ws)).expect(204);
  });

  it('audit trail records who did what, and is immutable', async () => {
    const ws = `chamber:${chamberA}`;
    const c = await api().post('/cases').set(as('clerkA', ws)).send({ title: 'Audited' }).expect(201);
    await api().patch(`/cases/${c.body.id}`).set(as('assocA', ws)).send({ title: 'Audited 2' }).expect(200);
    await api().delete(`/cases/${c.body.id}`).set(as('partnerA', ws)).expect(204);
    const logs = await db.getRepository(AuditLog).find({ where: { entityId: c.body.id }, order: { createdAt: 'ASC' } });
    expect(logs.map((l) => [l.action, l.userId])).toEqual([
      ['CREATE', ids.clerkA], ['UPDATE', ids.assocA], ['DELETE', ids.partnerA],
    ]);
    // TiDB has no triggers; there the app user's grants protect the log, and these tests connect as an admin.
    const [{ version }] = await db.query('SELECT VERSION() AS version');
    if (version.includes('TiDB')) return;
    await expect(db.getRepository(AuditLog).update({ id: logs[0].id }, { action: 'DELETE' })).rejects.toThrow('append-only');
    await expect(db.getRepository(AuditLog).delete({ id: logs[0].id })).rejects.toThrow('append-only');
  });

  describe('hearings', () => {
    let aliceCase: string, firmCase: string;
    const h = (caseId: string, date = '2026-12-05', extra = {}) => ({ caseId, date, court: 'Delhi HC', ...extra });

    beforeAll(async () => {
      aliceCase = (await api().post('/cases').set(as('alice', 'personal')).send({ title: 'H case' }).expect(201)).body.id;
      firmCase = (await api().post('/cases').set(as('partnerA', `chamber:${chamberA}`)).send({ title: 'Firm H case' }).expect(201)).body.id;
    });

    it('creates, lists the cause list, and counts days for the calendar', async () => {
      const mk = (extra = {}) => api().post('/hearings').set(as('alice', 'personal')).send(h(aliceCase, '2026-12-05', extra)).expect(201);
      const first = (await mk({ session: 'MORNING', time: '10:30', judge: 'J. Rao' })).body;
      expect(first.assignedLawyerId).toBe(ids.alice);
      await mk();
      await api().post('/hearings').set(as('alice', 'personal')).send(h(aliceCase, '2026-12-09')).expect(201);
      const day = await api().get('/hearings?date=2026-12-05').set(as('alice', 'personal')).expect(200);
      expect(day.body).toHaveLength(2);
      expect(day.body[0].case.title).toBe('H case');
      const cal = await api().get('/hearings/calendar?month=2026-12').set(as('alice', 'personal')).expect(200);
      expect(cal.body).toEqual(expect.arrayContaining([{ date: '2026-12-05', count: 2 }, { date: '2026-12-09', count: 1 }]));
      expect((await api().get('/hearings/calendar?month=2026-12').set(as('bob', 'personal')).expect(200)).body).toEqual([]);
    });

    it('cannot see or touch another user\'s hearings', async () => {
      const id = (await api().post('/hearings').set(as('alice', 'personal')).send(h(aliceCase, '2026-12-20')).expect(201)).body.id;
      await api().get(`/hearings/${id}`).set(as('bob', 'personal')).expect(404);
      await api().patch(`/hearings/${id}`).set(as('bob', 'personal')).send({ judge: 'x' }).expect(404);
      await api().delete(`/hearings/${id}`).set(as('bob', 'personal')).expect(404);
      await api().get(`/hearings/${id}`).set(as('partnerA', `chamber:${chamberA}`)).expect(404);
    });

    it('rejects attaching a hearing to a case from another workspace', async () => {
      await api().post('/hearings').set(as('alice', 'personal')).send(h(firmCase)).expect(404);
      await api().post('/hearings').set(as('partnerA', `chamber:${chamberA}`)).send(h(aliceCase)).expect(404);
      await api().post('/hearings').set(as('bob', 'personal')).send(h(aliceCase)).expect(404);
    });

    it('edits a hearing: reschedule, clear optional fields, never null a required one', async () => {
      const ws = as('alice', 'personal');
      const id = (await api().post('/hearings').set(ws).send(h(aliceCase, '2026-12-22', { judge: 'J. Rao', courtroom: '3', time: '11:00' })).expect(201)).body.id;
      const r = await api().patch(`/hearings/${id}`).set(ws).send({ date: '2026-12-23', judge: null, courtroom: null, time: null }).expect(200);
      expect(r.body).toMatchObject({ judge: null, courtroom: null, time: null });
      expect(r.body.date.slice(0, 10)).toBe('2026-12-23');
      await api().patch(`/hearings/${id}`).set(ws).send({ court: null }).expect(400);
      await api().patch(`/hearings/${id}`).set(ws).send({ court: '' }).expect(400);
      await api().patch(`/hearings/${id}`).set(ws).send({ date: null }).expect(400);
    });

    it('validates input', async () => {
      const ws = as('alice', 'personal');
      await api().post('/hearings').set(ws).send(h(aliceCase, '2026-13-45x')).expect(400);
      await api().post('/hearings').set(ws).send(h(aliceCase, '2026-12-05', { time: '25:00' })).expect(400);
      await api().post('/hearings').set(ws).send(h(aliceCase, '2026-12-05', { assignedLawyerId: ids.bob })).expect(400);
      await api().get('/hearings').set(ws).expect(400);
    });

    it('answers 400, not 500, to a date that does not exist or text the database cannot hold', async () => {
      const ws = as('alice', 'personal');
      const long = 'x'.repeat(192);
      const id = (await api().post('/hearings').set(ws).send(h(aliceCase, '2096-02-29', { court: 'x'.repeat(191), judge: 'x'.repeat(191) })).expect(201)).body.id;
      for (const bad of [{ date: '2026-02-30' }, { date: '2027-02-29' }, { court: long }, { judge: long }, { courtroom: 'x'.repeat(101) }]) {
        await api().post('/hearings').set(ws).send({ ...h(aliceCase), ...bad }).expect(400);
        await api().patch(`/hearings/${id}`).set(ws).send(bad).expect(400);
      }
      for (const query of ['date=2026-02-30', 'from=2026-02-01&to=2026-02-30']) await api().get(`/hearings?${query}`).set(ws).expect(400);
      await api().post('/cases').set(ws).send({ title: 'x'.repeat(191), court: 'x'.repeat(191) }).expect(201);
      for (const bad of [{ title: long }, { court: long }, { caseNumber: 'x'.repeat(101) }]) {
        await api().post('/cases').set(ws).send({ title: 'ok', ...bad }).expect(400);
        await api().patch(`/cases/${aliceCase}`).set(ws).send(bad).expect(400);
      }
    });

    it('chamber: clerk edits but cannot delete or reassign; partner can; audit shows who', async () => {
      const ws = `chamber:${chamberA}`;
      // A clerk is never the assigned lawyer, so must choose one.
      await api().post('/hearings').set(as('clerkA', ws)).send(h(firmCase)).expect(400);
      const id = (await api().post('/hearings').set(as('clerkA', ws)).send(h(firmCase, '2026-12-05', { assignedLawyerId: ids.partnerA })).expect(201)).body.id;
      await api().patch(`/hearings/${id}`).set(as('clerkA', ws)).send({ courtroom: '12' }).expect(200);
      await api().patch(`/hearings/${id}`).set(as('clerkA', ws)).send({ assignedLawyerId: ids.assocA }).expect(403);
      await api().patch(`/hearings/${id}`).set(as('partnerA', ws)).send({ assignedLawyerId: ids.outsider }).expect(400);
      await api().patch(`/hearings/${id}`).set(as('partnerA', ws)).send({ assignedLawyerId: ids.assocA }).expect(200);
      await api().delete(`/hearings/${id}`).set(as('clerkA', ws)).expect(403);
      await api().delete(`/hearings/${id}`).set(as('partnerA', ws)).expect(204);
      const logs = await db.getRepository(AuditLog).find({ where: { hearingId: id }, order: { createdAt: 'ASC' } });
      expect(logs.map((l) => [l.action, l.userId])).toEqual([
        ['CREATE', ids.clerkA], ['UPDATE', ids.clerkA], ['REASSIGN', ids.partnerA], ['DELETE', ids.partnerA],
      ]);
    });
  });

  describe('login cookie', () => {
    const credentials = () => ({ email: `alice-${sfx}@t.test`, password: 'correct-horse-battery' });
    const setCookies = (r: request.Response) => [r.headers['set-cookie'] ?? []].flat() as string[];
    /** The `name=value` part, as a browser would send it back. */
    const sent = (r: request.Response) => setCookies(r)[0].split(';')[0];
    const login = () => api().post('/auth/login').send(credentials()).expect(200);
    const refresh = (cookie: string) => api().post('/auth/refresh').set('Cookie', cookie);

    function expectRefreshCookie(r: request.Response) {
      const days = app.get(ConfigService).getOrThrow<number>('JWT_REFRESH_TTL_DAYS');
      expect(Object.keys(r.body)).toEqual(['accessToken']);
      expect(setCookies(r)).toHaveLength(1);
      const [pair, ...attributes] = setCookies(r)[0].split('; ');
      expect(pair).toMatch(/^diary_refresh=[\w-]{64}$/);
      expect(attributes).toEqual(expect.arrayContaining(['HttpOnly', 'SameSite=Strict', 'Path=/auth', `Max-Age=${days * 86_400}`]));
      // Plain http outside production; no Domain, so the cookie stays on the API host.
      expect(attributes.join()).not.toMatch(/Secure|Domain/);
    }

    it('is the only way the refresh token is handed out', async () => {
      const signedUp = await api().post('/auth/signup').send({ name: 'cookie', email: `cookie-${sfx}@t.test`, password: 'correct-horse-battery' }).expect(201);
      expectRefreshCookie(signedUp);
      const loggedIn = await login();
      expectRefreshCookie(loggedIn);
      const refreshed = await refresh(sent(loggedIn)).expect(200);
      expectRefreshCookie(refreshed);
      expect(sent(refreshed)).not.toBe(sent(loggedIn));
      await api().get('/auth/me').set('Authorization', `Bearer ${refreshed.body.accessToken}`).expect(200);
    });

    it('is marked Secure in production', () => {
      const config = { getOrThrow: (key: string) => ({ NODE_ENV: 'production', JWT_REFRESH_TTL_DAYS: 30 })[key] };
      const res = { cookie: vi.fn() };
      new RefreshCookie(config as unknown as ConfigService).set(res as unknown as Response, 'token');
      expect(res.cookie).toHaveBeenCalledWith('diary_refresh', 'token', expect.objectContaining({ secure: true, httpOnly: true, sameSite: 'strict' }));
    });

    it('rotates, and reuse revokes the family', async () => {
      const first = sent(await login());
      const second = sent(await refresh(first).expect(200));
      const reused = await refresh(first).expect(401);
      // A failed refresh must not clear a cookie that another request may have just set.
      expect(setCookies(reused)).toHaveLength(0);
      await refresh(second).expect(401);
    });

    it('is required: a missing, unknown or body-supplied token is rejected', async () => {
      const token = sent(await login()).split('=')[1];
      await api().post('/auth/refresh').expect(401);
      await refresh('diary_refresh=unknown').expect(401);
      await refresh('diary_refresh=j:{"a":1}').expect(401);
      await api().post('/auth/refresh').send({ refreshToken: token }).expect(401);
    });

    it('is revoked and cleared by logout, which also succeeds without it', async () => {
      const cookie = sent(await login());
      const out = await api().post('/auth/logout').set('Cookie', cookie).expect(204);
      expect(setCookies(out)[0]).toMatch(/^diary_refresh=; Path=\/auth; Expires=Thu, 01 Jan 1970/);
      await refresh(cookie).expect(401);
      await api().post('/auth/logout').expect(204);
    });

    it('is protected from other origins', async () => {
      const allowed = parseOrigins(app.get(ConfigService).getOrThrow<string>('CORS_ORIGIN'))[0];
      const cookie = sent(await login());
      for (const origin of ['https://evil.example', 'null']) {
        for (const path of ['signup', 'login', 'refresh', 'logout']) {
          const r = await api().post(`/auth/${path}`).set({ Origin: origin, Cookie: cookie }).send(credentials()).expect(403);
          expect(setCookies(r)).toHaveLength(0);
        }
      }
      // The rejected requests changed nothing: the cookie still works from the web app.
      const ok = await refresh(cookie).set('Origin', allowed).expect(200);
      expect(ok.headers['access-control-allow-origin']).toBe(allowed);
      expect(ok.headers['access-control-allow-credentials']).toBe('true');
      // The API's own pages (Swagger) are same-origin.
      await refresh(sent(ok)).set({ Origin: 'http://localhost:3001', 'Sec-Fetch-Site': 'same-origin' }).expect(200);
    });
  });

  it('rejects wrong password and unknown fields', async () => {
    await api().post('/auth/login').send({ email: `alice-${sfx}@t.test`, password: 'nope' }).expect(401);
    await api().post('/cases').set(as('alice', 'personal')).send({ title: 't', ownerUserId: ids.bob }).expect(400);
  });
});
