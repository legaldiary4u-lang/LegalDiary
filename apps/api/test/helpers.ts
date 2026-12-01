import type { INestApplication } from '@nestjs/common';
import { DiscoveryModule } from '@nestjs/core';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { DataSource } from 'typeorm';
import { AppModule } from '../src/app.module.js';
import { AuditService } from '../src/audit/audit.service.js';
import { AuthService } from '../src/auth/auth.service.js';
import { AuditLog, Chamber, ChamberMember, User } from '../src/database/entities.js';
import type { ChamberRole } from '../src/database/enums.js';
import { setupApp } from '../src/setup-app.js';

export const FUTURE = '2099-06-01';
export const PAST = '2020-06-01';
export const chamber = (id: string) => `chamber:${id}`;

/**
 * The running app and the data helpers shared by the suites. Users are named by a short key
 * ("partner"), which also selects their token and id. Call `start` in beforeAll.
 */
export function harness(suite: string) {
  let app: INestApplication;
  let db: DataSource;
  const tok: Record<string, string> = {};
  const ids: Record<string, string> = {};
  const sfx = `${suite}-${Date.now()}`;
  const email = (u: string) => `${u}-${sfx}@t.test`.toLowerCase();

  const api = () => request(app.getHttpServer());
  const auth = (u: string) => ({ Authorization: `Bearer ${tok[u]}` });
  const as = (u: string, ws: string) => ({ ...auth(u), 'X-Workspace': ws });

  /** Through the service, so the signup rate limit does not apply. */
  async function user(key: string) {
    tok[key] = (await app.get(AuthService).signup(key, email(key), 'correct-horse-battery')).accessToken;
    ids[key] = (await db.getRepository(User).findOneByOrFail({ email: email(key) })).id;
  }

  /** A chamber seeded directly, so each test starts from known members. */
  async function seed(members: [string, ChamberRole][]) {
    const repo = db.getRepository(Chamber);
    const { id } = await repo.save(repo.create({ name: `C-${sfx}`, adminUserId: ids[members[0][0]] }));
    for (const [u, role] of members) await db.getRepository(ChamberMember).insert({ chamberId: id, userId: ids[u], role });
    return id;
  }
  const standard = () => seed([['partner', 'PARTNER'], ['assoc', 'ASSOCIATE'], ['clerk', 'CLERK']]);

  const newCase = async (u: string, ws: string, title = `Matter ${Math.random()}`, extra = {}) =>
    (await api().post('/cases').set(as(u, ws)).send({ title, ...extra }).expect(201)).body as { id: string; title: string };
  const newHearing = async (u: string, ws: string, caseId: string, extra = {}) =>
    (await api().post('/hearings').set(as(u, ws)).send({ caseId, date: FUTURE, court: 'Delhi HC', ...extra }).expect(201)).body as { id: string };
  const logsFor = (chamberId: string) => db.getRepository(AuditLog).find({ where: { chamberId }, order: { createdAt: 'ASC' } });

  /** Makes the n-th audit write from now fail. */
  function breakAudit(nth: number) {
    const audit = app.get(AuditService);
    const real = audit.record.bind(audit);
    let call = 0;
    return vi.spyOn(audit, 'record').mockImplementation((...args) => (++call === nth ? Promise.reject(new Error('audit down')) : real(...args)));
  }

  async function start(users: string[]) {
    const mod = await Test.createTestingModule({ imports: [AppModule, DiscoveryModule] }).compile();
    app = mod.createNestApplication();
    setupApp(app);
    await app.init();
    db = app.get(DataSource);
    for (const u of users) await user(u);
    return { app, db };
  }

  return { tok, ids, sfx, email, api, auth, as, seed, standard, newCase, newHearing, logsFor, breakAudit, start };
}
