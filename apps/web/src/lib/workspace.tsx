'use client';
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { ApiError, workspaceApi, type Api, type ChamberRole, type Me, type Permission } from './api';
import { useAuth } from './auth';

export interface Workspace {
  /** The X-Workspace value: "personal" or "chamber:<id>". */
  id: string; label: string; chamberId: string | null; role: ChamberRole | null; permissions: Permission[];
}
interface WorkspaceCtx {
  current: Workspace; all: Workspace[];
  select(id: string): void;
  can(permission: Permission): boolean;
  /** Set when the chosen chamber stopped being available. */
  notice: string; dismissNotice(): void;
}
const Ctx = createContext<WorkspaceCtx | null>(null);

const PERSONAL: Workspace = { id: 'personal', label: 'Personal diary', chamberId: null, role: null, permissions: [] };

function workspacesOf(me: Me | null): Workspace[] {
  if (!me) return [PERSONAL];
  return [
    { ...PERSONAL, permissions: me.personalPermissions },
    ...me.memberships.map((m) => ({ id: `chamber:${m.chamberId}`, label: m.chamberName, chamberId: m.chamberId, role: m.role, permissions: m.permissions })),
  ];
}

// The choice is kept per tab, so two tabs can show different workspaces. A new tab starts with the last one used.
const key = (userId: string) => `diary.workspace.${userId}`;
function stored(userId: string) {
  try { return sessionStorage.getItem(key(userId)) ?? localStorage.getItem(key(userId)) ?? PERSONAL.id; }
  catch { return PERSONAL.id; }
}

export function WorkspaceProvider({ children }: { children: ReactNode }) {
  const { me } = useAuth();
  const all = useMemo(() => workspacesOf(me), [me]);
  const [choice, setChoice] = useState<{ user: string; id: string } | null>(null);
  const [notice, setNotice] = useState('');

  // Adjusting state during render: pin this user's choice, and leave a workspace that is no longer available.
  if (me && choice?.user !== me.id) {
    setChoice({ user: me.id, id: stored(me.id) });
    setNotice('');
  } else if (me && choice && !all.some((w) => w.id === choice.id)) {
    setChoice({ user: me.id, id: PERSONAL.id });
    setNotice('You no longer have access to that chamber. Showing your personal diary.');
  }
  const current = all.find((w) => w.id === choice?.id) ?? all[0];

  useEffect(() => {
    if (!choice) return;
    try { sessionStorage.setItem(key(choice.user), choice.id); localStorage.setItem(key(choice.user), choice.id); } catch { /* storage blocked */ }
  }, [choice]);

  const select = useCallback((id: string) => {
    setNotice('');
    setChoice((c) => (c ? { user: c.user, id } : c));
  }, []);

  const value: WorkspaceCtx = {
    current, all, select, notice, dismissNotice: () => setNotice(''),
    can: (permission) => current.permissions.includes(permission),
  };
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export const useWorkspace = () => {
  const c = useContext(Ctx);
  if (!c) throw new Error('useWorkspace outside WorkspaceProvider');
  return c;
};

/**
 * The client for one workspace (the current one by default). A refusal may mean that the role or
 * membership changed, so the profile is reloaded and the screen follows it.
 */
export function useApi(workspaceId?: string): Api {
  const { current } = useWorkspace();
  const { refreshMe } = useAuth();
  const id = workspaceId ?? current.id;
  return useMemo(() => {
    const client = workspaceApi(id);
    return <T,>(path: string, init?: Parameters<Api>[1]) =>
      client<T>(path, init).catch((error: unknown) => {
        if (error instanceof ApiError && error.status === 403) refreshMe().catch(() => {});
        throw error;
      });
  }, [id, refreshMe]);
}
