import { harness } from './helpers.js';

// The settings are read when the app module is imported, so they are set before the imports run.
vi.hoisted(() => {
  process.env.TRUST_PROXY = '1';
  process.env.AUTH_COOKIE_PATH = '/api/auth';
});

describe('behind a proxy', () => {
  const h = harness('deploy');
  let app: Awaited<ReturnType<typeof h.start>>['app'];

  beforeAll(async () => { ({ app } = await h.start([])); });
  afterAll(() => app.close());

  const remaining = async (forwardedFor: string) =>
    Number((await h.api().get('/health').set('X-Forwarded-For', forwardedFor).expect(200)).headers['x-ratelimit-remaining']);

  it('limits each client address separately', async () => {
    const first = await remaining('203.0.113.1');
    expect(await remaining('203.0.113.1')).toBe(first - 1);
    expect(await remaining('203.0.113.2')).toBe(first);
  });

  it('ignores addresses a client adds in front of the one the proxy saw', async () => {
    const first = await remaining('198.51.100.1, 203.0.113.9');
    expect(await remaining('198.51.100.2, 203.0.113.9')).toBe(first - 1);
  });

  it('sets the sign-in cookie on the configured path', async () => {
    const res = await h.api().post('/auth/signup')
      .send({ name: 'Proxy', email: h.email('proxy'), password: 'correct-horse-battery' }).expect(201);
    expect(res.headers['set-cookie'][0]).toContain('Path=/api/auth;');
  });
});
