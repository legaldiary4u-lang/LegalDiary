'use client';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { LogoMark } from '@/components/Icon';
import { errorCls, headingCls, inputCls, insetFocusCls, primaryBtn, tapCls } from '@/components/ui';
import { useAuth } from '@/lib/auth';
import { pendingInvite } from '@/lib/invite';

const SCREENS = [
  { mode: 'login', href: '/login', label: 'Sign in' },
  { mode: 'signup', href: '/signup', label: 'Create account' },
] as const;

export function AuthForm({ mode }: { mode: 'login' | 'signup' }) {
  const { me, loading, login, signup } = useAuth();
  const router = useRouter();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const isSignup = mode === 'signup';

  // Someone who arrived through an invite link returns to it; there is no other redirect target.
  useEffect(() => { if (!loading && me) router.replace(pendingInvite.get() ? '/invite' : '/'); }, [me, loading, router]);

  async function submit(e: React.FormEvent) {
    e.preventDefault(); setError('');
    if (isSignup && !name.trim()) { setError('Enter your name'); return; }
    if (isSignup && password !== confirm) { setError('Passwords do not match'); return; }
    setBusy(true);
    try {
      await (isSignup ? signup(name.trim(), email, password) : login(email, password));
      // Next keeps hidden routes mounted, so don't leave the password in the form.
      setPassword(''); setConfirm('');
    }
    catch (err) { setError(err instanceof Error ? err.message : 'Something went wrong'); }
    finally { setBusy(false); }
  }

  return (
    <main className="mx-auto flex min-h-screen max-w-sm flex-col justify-center px-4">
      <div className="mb-1 flex items-center gap-3"><LogoMark className="size-10" /><h1 className={`text-2xl ${headingCls}`}>Legal Diary</h1></div>
      <p className="mb-4 text-sm text-fg-muted">{isSignup ? 'Create your account' : 'Sign in to your diary'}</p>
      <nav aria-label="Account" className="mb-6 grid grid-cols-2 gap-1 rounded-lg bg-secondary-hover p-1">
        {SCREENS.map((s) => (
          <Link key={s.mode} href={s.href} aria-current={s.mode === mode ? 'page' : undefined}
            className={`rounded-md py-1.5 text-center text-sm text-fg-soft transition-colors hover:bg-surface/60 hover:text-fg aria-[current=page]:bg-surface aria-[current=page]:font-medium aria-[current=page]:text-primary-fg aria-[current=page]:shadow-sm ${insetFocusCls} ${tapCls}`}>{s.label}</Link>
        ))}
      </nav>
      <form onSubmit={submit} className="space-y-3">
        {isSignup && <label className="block text-sm">Name<input required maxLength={100} autoComplete="name" className={`mt-1 ${inputCls}`} value={name} onChange={(e) => setName(e.target.value)} /></label>}
        <label className="block text-sm">Email<input type="email" required maxLength={254} autoComplete="email" className={`mt-1 ${inputCls}`} value={email} onChange={(e) => setEmail(e.target.value)} /></label>
        <label className="block text-sm">Password<input type="password" required minLength={isSignup ? 10 : undefined} maxLength={128} autoComplete={isSignup ? 'new-password' : 'current-password'} className={`mt-1 ${inputCls}`} value={password} onChange={(e) => setPassword(e.target.value)} />
          {isSignup && <span className="text-xs text-fg-muted">At least 10 characters</span>}</label>
        {isSignup && <label className="block text-sm">Confirm password<input type="password" required maxLength={128} autoComplete="new-password" className={`mt-1 ${inputCls}`} value={confirm} onChange={(e) => setConfirm(e.target.value)} /></label>}
        {error && <p role="alert" className={errorCls}>{error}</p>}
        <button disabled={busy} className={`w-full ${primaryBtn}`}>{busy ? 'Please wait…' : isSignup ? 'Sign up' : 'Sign in'}</button>
      </form>
    </main>
  );
}
