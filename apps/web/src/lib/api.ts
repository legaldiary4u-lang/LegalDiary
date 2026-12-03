// On this computer the API is called directly. On any other domain it is reached through this site's /api
// rewrite (next.config.ts), so the sign-in cookie stays first-party.
const onThisComputer = typeof window === 'undefined' || ['localhost', '127.0.0.1'].includes(window.location.hostname);
const BASE = process.env.NEXT_PUBLIC_API_URL || (onThisComputer ? 'http://localhost:3001' : '/api');
// Long enough for a sleeping free-tier API to wake, which takes about a minute.
const AUTH_TIMEOUT_MS = 90_000;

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

interface RequestOptions { method?: string; body?: unknown }

/** `workspace` becomes the X-Workspace header. Without one, only the routes that belong to no workspace work. */
async function request<T>(workspace: string | null, path: string, init: RequestOptions, retry = true): Promise<T> {
  // A file upload is sent as it is: the browser sets its content type, with the boundary between the parts.
  const upload = init.body instanceof FormData ? init.body : null;
  const headers: Record<string, string> = upload ? {} : { 'Content-Type': 'application/json' };
  if (workspace) headers['X-Workspace'] = workspace;
  if (accessToken) headers.Authorization = `Bearer ${accessToken}`;
  const body = upload ?? (init.body === undefined ? undefined : JSON.stringify(init.body));
  const res = await fetch(`${BASE}${path}`, { method: init.method ?? 'GET', headers, body });
  if (res.status === 401 && retry) {
    if (await session.refresh()) return request<T>(workspace, path, init, false);
    sessionEnded();
  }
  return read<T>(res);
}

/** For routes outside any workspace: who am I, create a chamber, accept an invite. */
export const api = <T,>(path: string, init: RequestOptions = {}) => request<T>(null, path, init);

export type Api = <T>(path: string, init?: RequestOptions) => Promise<T>;

/** A client tied to one workspace, so a chain of calls can never be split across two. */
export const workspaceApi = (workspace: string): Api =>
  <T,>(path: string, init: RequestOptions = {}) => request<T>(workspace, path, init);

export type ChamberRole = 'PARTNER' | 'ASSOCIATE' | 'CLERK';
export const ROLE_LABEL: Record<ChamberRole, string> = { PARTNER: 'Partner', ASSOCIATE: 'Associate', CLERK: 'Clerk' };

/** Granted by the API; the web app never decides what a role may do. */
export type Permission =
  | 'case:create' | 'case:read' | 'case:update' | 'case:delete'
  | 'hearing:create' | 'hearing:read' | 'hearing:update' | 'hearing:delete'
  | 'hearing:assign' | 'hearing:reassign' | 'hearing:duplicate' | 'import:run'
  | 'audit:read' | 'member:read' | 'member:manage' | 'chamber:update' | 'chamber:delete';

export interface Person { id: string; name: string }
export interface Membership { chamberId: string; chamberName: string; role: ChamberRole; permissions: Permission[] }
export interface Me {
  id: string; name: string; email: string; subscriptionTier: 'FREE' | 'PREMIUM';
  personalPermissions: Permission[]; memberships: Membership[];
}
export interface Member {
  userId: string; name: string; email: string; role: ChamberRole; joinedAt: string;
  canBeAssigned: boolean; upcomingHearings: number;
}
export interface Invite { id: string; email: string; role: ChamberRole; expiresAt: string; expired: boolean; invitedBy: Person | null }

export interface Case {
  id: string; title: string; caseNumber: string | null; court: string | null;
  updatedAt: string; updatedBy: Person | null;
}
export interface Hearing {
  id: string; caseId: string; date: string; session: 'UNSPECIFIED' | 'MORNING' | 'AFTERNOON'; time: string | null;
  court: string; courtroom: string | null; judge: string | null;
  status: 'SCHEDULED' | 'HEARD' | 'ADJOURNED' | 'CANCELLED';
  case: { id: string; title: string; caseNumber: string | null };
  assignedLawyerId: string; assignedLawyer: Person | null;
  updatedAt: string; updatedBy: Person | null;
}
/** One side of a conflict. A diary you cannot open shows only when the lawyer is busy. */
export type ConflictSide = Pick<Hearing, 'date' | 'session' | 'time'> & (
  | { visible: true; hearingId: string; workspace: string; caseTitle: string; court: string }
  | { visible: false }
);
export type Certainty = 'CONFIRMED' | 'POSSIBLE';
export interface Conflict { certainty: Certainty; date: string; lawyer: Person | null; hearings: [ConflictSide, ConflictSide] }
/** A conflict that a hearing not yet saved would cause. */
export interface DraftClash { certainty: Certainty; hearing: ConflictSide }

export type ImportField =
  | 'title' | 'caseNumber' | 'date' | 'court' | 'courtroom' | 'judge' | 'session' | 'time' | 'status' | 'lawyerEmail';
export type ImportMapping = Partial<Record<ImportField, number>>;
export interface ImportInspection {
  headers: string[]; sample: { row: number; cells: string[] }[]; rowCount: number; suggestedMapping: ImportMapping;
}
export interface ImportRow {
  row: number; outcome: 'CREATE' | 'DUPLICATE' | 'ERROR'; errors: string[]; note?: string; newCase?: boolean;
  title?: string; date?: string; court?: string; session?: Hearing['session']; time?: string | null; lawyer?: Person | null;
  conflicts: DraftClash[]; fileConflicts: { row: number; certainty: Certainty }[];
}
export interface ImportReport {
  token: string;
  totals: { rows: number; create: number; duplicate: number; error: number; newCases: number; withConflicts: number };
  rows: ImportRow[];
}
export interface AuditEntry {
  id: string; entity: 'Case' | 'Hearing' | 'Chamber' | 'ChamberMember' | 'ChamberInvite'; entityId: string;
  action: 'CREATE' | 'UPDATE' | 'DELETE' | 'REASSIGN';
  before: Record<string, unknown> | null; after: Record<string, unknown> | null;
  createdAt: string; user: Person | null;
}
export interface AuditList {
  items: AuditEntry[];
  /** User names and case titles for the ids inside the entries. */
  names: Record<string, string>; cases: Record<string, string>;
}
