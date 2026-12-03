import { z } from 'zod';

const schema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().default(3001),
  DB_HOST: z.string().min(1),
  DB_PORT: z.coerce.number().int().positive().default(3306),
  DB_USERNAME: z.string().min(1),
  DB_PASSWORD: z.string(),
  DB_NAME: z.string().min(1),
  DB_SSL: z.enum(['true', 'false']).default('false'),
  JWT_ACCESS_SECRET: z.string().min(32),
  JWT_REFRESH_SECRET: z.string().min(32),
  JWT_ACCESS_TTL: z.string().default('15m'),
  JWT_REFRESH_TTL_DAYS: z.coerce.number().int().positive().default(30),
  // Requests carry the login cookie, so every allowed origin must be named.
  CORS_ORIGIN: z.string().default('http://localhost:3000').refine((v) => !v.includes('*'), 'Wildcard origins are not allowed'),
  THROTTLE_LIMIT: z.coerce.number().int().positive().default(100),
  // Number of proxies in front of the API. Rate limits use the client address the outermost of them saw.
  TRUST_PROXY: z.coerce.number().int().min(0).default(0),
  // The path under which the browser reaches the auth routes, for example /api/auth behind a rewrite.
  AUTH_COOKIE_PATH: z.string().startsWith('/').default('/auth'),
});

export type Env = z.infer<typeof schema>;

/** CORS_ORIGIN is a comma-separated list. */
export const parseOrigins = (value: string) => value.split(',').map((o) => o.trim()).filter(Boolean);

export function validateEnv(raw: Record<string, unknown>): Env {
  const parsed = schema.safeParse(raw);
  if (!parsed.success) {
    throw new Error(`Invalid environment: ${JSON.stringify(parsed.error.flatten().fieldErrors)}`);
  }
  return parsed.data;
}
