'use client';
import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { api, onSessionEnd, session, type Me } from './api';

interface AuthCtx {
  me: Me | null; loading: boolean;
  /** The API could not be asked whether we are signed in. */
  unreachable: boolean;
  retry(): void;
  /** Reloads the profile after memberships or roles may have changed, without unmounting anything. */
  refreshMe(): Promise<void>;
  login(email: string, password: string): Promise<void>;
  signup(name: string, email: string, password: string): Promise<void>;
  logout(): Promise<void>;
}
const Ctx = createContext<AuthCtx | null>(null);

async function currentUser(): Promise<Me | null> {
  return (await session.refresh()) ? api<Me>('/auth/me') : null;
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [me, setMe] = useState<Me | null>(null);
  const [loading, setLoading] = useState(true);
  const [unreachable, setUnreachable] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const channel = useRef<BroadcastChannel | null>(null);

  /** Asks the API again who is signed in. Clearing `me` first unmounts the diary, so no old data stays on screen. */
  const reload = useCallback(() => {
    session.forget();
    setMe(null); setUnreachable(false); setLoading(true); setAttempt((a) => a + 1);
  }, []);

  useEffect(() => onSessionEnd(() => setMe(null)), []);

  useEffect(() => {
    // Earlier versions kept both tokens here.
    try { localStorage.removeItem('diary.tokens'); } catch { /* storage blocked */ }
  }, []);

  // Another tab signed in or out.
  useEffect(() => {
    if (typeof BroadcastChannel === 'undefined') return;
    const c = new BroadcastChannel('diary.session');
    c.onmessage = reload;
    channel.current = c;
    return () => { c.close(); channel.current = null; };
  }, [reload]);

  useEffect(() => {
    let live = true;
    currentUser()
      .then((m) => { if (live) { setMe(m); setLoading(false); } })
      .catch(() => { if (live) { setUnreachable(true); setLoading(false); } });
    return () => { live = false; };
  }, [attempt]);

  const refreshMe = useCallback(async () => {
    const next = await api<Me>('/auth/me');
    // Ignore an answer that arrives after sign-out or for a different account.
    setMe((current) => (current?.id === next.id ? next : current));
  }, []);

  const announce = () => channel.current?.postMessage('changed');
  const start = async (path: '/auth/login' | '/auth/signup', body: unknown) => {
    await session.signIn(path, body);
    setMe(await api<Me>('/auth/me'));
    setUnreachable(false); setLoading(false);
    announce();
  };
  const value: AuthCtx = {
    me, loading, unreachable, retry: reload, refreshMe,
    login: (email, password) => start('/auth/login', { email, password }),
    signup: (name, email, password) => start('/auth/signup', { name, email, password }),
    logout: async () => {
      await session.signOut();
      setMe(null);
      announce();
    },
  };
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export const useAuth = () => {
  const c = useContext(Ctx);
  if (!c) throw new Error('useAuth outside AuthProvider');
  return c;
};
