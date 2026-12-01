'use client';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { primaryBtn, quietBtn } from '@/components/Modal';
import { api, ApiError, ROLE_LABEL, type ChamberRole } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { pendingInvite } from '@/lib/invite';
import { useWorkspace } from '@/lib/workspace';

interface Preview { chamberName: string; role: ChamberRole }
/** What the API said about one invite, for one signed-in account. */
interface Answer { token: string; userId: string; preview?: Preview; error?: string; wrongAccount?: boolean }

export function InviteView() {
  const { me, loading, unreachable, retry, refreshMe, logout } = useAuth();
  const { select } = useWorkspace();
  const router = useRouter();
  const [token, setToken] = useState<string | null | undefined>(undefined);
  const [answer, setAnswer] = useState<Answer | null>(null);
  const [busy, setBusy] = useState(false);

  // Take the token out of the address bar, and keep it while the person signs in.
  useEffect(() => {
    const read = () => {
      const fromLink = new URLSearchParams(window.location.hash.slice(1)).get('token');
      if (fromLink) {
        pendingInvite.set(fromLink);
        window.history.replaceState(window.history.state, '', window.location.pathname);
      }
      setToken(fromLink ?? pendingInvite.get());
    };
    read();
    window.addEventListener('hashchange', read);
    return () => window.removeEventListener('hashchange', read);
  }, []);

  const userId = me?.id;
  useEffect(() => {
    if (!token || !userId) return;
    let live = true;
    api<Preview>('/invites/preview', { method: 'POST', body: { token } })
      .then((preview) => live && setAnswer({ token, userId, preview }))
      .catch((e: Error) => live && setAnswer({ token, userId, error: e.message, wrongAccount: e instanceof ApiError && e.status === 403 }));
    return () => { live = false; };
  }, [token, userId]);

  const dismiss = () => { pendingInvite.clear(); router.replace('/'); };

  async function accept(current: string) {
    setBusy(true);
    try {
      const joined = await api<{ chamberId: string }>('/invites/accept', { method: 'POST', body: { token: current } });
      pendingInvite.clear();
      await refreshMe();
      select(`chamber:${joined.chamberId}`);
      router.replace('/');
    } catch (e) { setAnswer({ token: current, userId: me!.id, error: (e as Error).message }); }
    finally { setBusy(false); }
  }

  // An answer about an earlier link or account does not apply now.
  const state = answer && answer.token === token && answer.userId === userId ? answer : null;

  let body;
  if (loading || token === undefined) body = <p className="text-sm text-stone-500">Loading…</p>;
  else if (unreachable && !me) body = <><p role="alert" className="text-sm">Can’t reach the server.</p><button onClick={retry} className={quietBtn}>Try again</button></>;
  else if (!token) body = <><p className="text-sm">Open the invite link you were sent.</p><Link href="/" className="text-sm text-indigo-600 hover:underline">Go to your diary</Link></>;
  else if (!me) {
    body = (
      <>
        <p className="text-sm">Sign in, or create an account, with the email address that was invited.</p>
        <div className="flex gap-2"><Link href="/login" className={primaryBtn}>Sign in</Link><Link href="/signup" className={quietBtn}>Create account</Link></div>
      </>
    );
  } else if (!state) body = <p className="text-sm text-stone-500">Checking the invite…</p>;
  else if (state.preview) {
    body = (
      <>
        <p className="text-sm">Join <span className="font-medium">{state.preview.chamberName}</span> as {ROLE_LABEL[state.preview.role]}. You are signed in as {me.email}.</p>
        <div className="flex gap-2">
          <button disabled={busy} onClick={() => accept(state.token)} className={primaryBtn}>{busy ? 'Joining…' : 'Accept invite'}</button>
          <button onClick={dismiss} className={quietBtn}>Not now</button>
        </div>
      </>
    );
  } else {
    body = (
      <>
        <p role="alert" className="text-sm text-red-600">{state.error}</p>
        {state.wrongAccount && <p className="text-sm">You are signed in as {me.email}. Sign out, then sign in with the invited address.</p>}
        <div className="flex gap-2">
          {state.wrongAccount && <button onClick={() => logout().then(() => router.replace('/login')).catch(() => {})} className={primaryBtn}>Sign out</button>}
          <button onClick={dismiss} className={quietBtn}>Go to your diary</button>
        </div>
      </>
    );
  }

  return (
    <main className="mx-auto flex min-h-screen max-w-sm flex-col justify-center gap-4 px-4">
      <h1 className="text-2xl font-semibold">Chamber invite</h1>
      {body}
    </main>
  );
}
