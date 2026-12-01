const BASE = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:3001';
const AUTH_TIMEOUT_MS = 15_000;

export class ApiError extends Error {
  constructor(public status: number, message: string) { super(message); }
}

async function read<T>(res: Response): Promise<T> {
  if (!res.ok) {
    const j = await res.json().catch(() => null);
    const m = j?.message;
    throw new ApiError(res.status, Array.isArray(m) ? m.join(', ') : (m ?? res.statusText));
  }
  return res.status === 204 ? (undefined as T) : res.json();
}

// The access token lives only in memory. The refresh token is an httpOnly cookie that scripts cannot read.
let accessToken: string | null = null;
let refreshing: Promise<boolean> | null = null;
let sessionEnded: () => void = () => {};

/** Runs `handler` when a request finds that the session is over. */
export function onSessionEnd(handler: () => void) {
  sessionEnded = handler;
  return () => { sessionEnded = () => {}; };
}

/** One cookie change at a time across all tabs: the API treats two refreshes with the same cookie as theft. */
function withSessionLock<T>(task: () => Promise<T>): Promise<T> {
  return navigator.locks ? (navigator.locks.request('diary.session', task) as Promise<T>) : task();
}

/** The only calls that send or receive the cookie. The timeout stops a hung request from holding the lock. */
async function authCall<T>(path: string, body?: unknown): Promise<T> {
  return read<T>(await fetch(`${BASE}${path}`, {
    method: 'POST', credentials: 'include', signal: AbortSignal.timeout(AUTH_TIMEOUT_MS),
    headers: { 'Content-Type': 'application/json' }, body: body === undefined ? undefined : JSON.stringify(body),
  }));
}

export const session = {
  signIn: (path: '/auth/login' | '/auth/signup', body: unknown) => withSessionLock(async () => {
    accessToken = (await authCall<{ accessToken: string }>(path, body)).accessToken;
  }),
  /** Throws unless the API confirms, because only the API can remove the cookie. */
  signOut: () => withSessionLock(async () => {
    await authCall('/auth/logout');
    accessToken = null;
  }),
  /** Gets a new access token. False: not signed in. Throws if the API could not say (offline, 429, 5xx). */
  refresh(): Promise<boolean> {
    refreshing ??= withSessionLock(async () => {
      try {
        accessToken = (await authCall<{ accessToken: string }>('/auth/refresh')).accessToken;
        return true;
      } catch (error) {
        if (!(error instanceof ApiError && error.status === 401)) throw error;
        accessToken = null;
        return false;
      }
    }).finally(() => { refreshing = null; });
    return refreshing;
  },
  /** Drops what this tab holds, after the session changed in another tab. */
  forget() { accessToken = null; refreshing = null; },
};

export async function api<T>(path: string, init: { method?: string; body?: unknown } = {}, retry = true): Promise<T> {
  const headers: Record<string, string> = { 'Content-Type': 'application/json', 'X-Workspace': 'personal' };
  if (accessToken) headers.Authorization = `Bearer ${accessToken}`;
  const res = await fetch(`${BASE}${path}`, { method: init.method ?? 'GET', headers, body: init.body === undefined ? undefined : JSON.stringify(init.body) });
  if (res.status === 401 && retry) {
    if (await session.refresh()) return api<T>(path, init, false);
    sessionEnded();
  }
  return read<T>(res);
}

export interface Case { id: string; title: string; caseNumber: string | null; court: string | null }
export interface Hearing {
  id: string; caseId: string; date: string; session: 'UNSPECIFIED' | 'MORNING' | 'AFTERNOON'; time: string | null;
  court: string; courtroom: string | null; judge: string | null;
  status: 'SCHEDULED' | 'HEARD' | 'ADJOURNED' | 'CANCELLED';
  case: { id: string; title: string; caseNumber: string | null };
  updatedAt: string;
}
