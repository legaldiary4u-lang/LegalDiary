'use client';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useState, type ReactNode } from 'react';
import { QuickAdd } from '@/components/QuickAdd';
import { useAuth } from '@/lib/auth';
import { DiaryProvider, useDiary } from '@/lib/diary';

const NAV = [{ href: '/', label: 'Cause list' }, { href: '/calendar', label: 'Calendar' }, { href: '/cases', label: 'Cases' }];

function Shell({ children }: { children: ReactNode }) {
  const { me, logout } = useAuth();
  const path = usePathname();
  const { setQuickAddOpen } = useDiary();
  const [signOutError, setSignOutError] = useState('');
  const signOut = () => {
    setSignOutError('');
    logout().catch(() => setSignOutError('Could not sign out, so you are still signed in. Check your connection and try again.'));
  };
  return (
    <div className="min-h-screen">
      <header className="sticky top-0 z-30 border-b border-stone-200 bg-white/90 backdrop-blur dark:border-stone-800 dark:bg-stone-950/90">
        <div className="mx-auto flex max-w-5xl items-center gap-6 px-4 py-3">
          <span className="font-semibold">Legal Diary</span>
          <nav className="flex gap-1">
            {NAV.map((n) => (
              <Link key={n.href} href={n.href} className={`rounded-md px-3 py-1.5 text-sm ${path === n.href ? 'bg-indigo-50 font-medium text-indigo-700 dark:bg-stone-800 dark:text-indigo-300' : 'text-stone-600 hover:bg-stone-100 dark:text-stone-300 dark:hover:bg-stone-900'}`}>{n.label}</Link>
            ))}
          </nav>
          <div className="ml-auto flex items-center gap-3 text-sm">
            <span className="rounded bg-stone-100 px-2 py-0.5 text-xs text-stone-600 dark:bg-stone-800 dark:text-stone-300">Personal Diary</span>
            <span className="hidden text-stone-500 sm:inline">{me?.name}</span>
            <button onClick={signOut} className="text-stone-600 hover:underline dark:text-stone-300">Sign out</button>
          </div>
        </div>
        {signOutError && <p role="alert" className="mx-auto max-w-5xl px-4 pb-2 text-right text-sm text-red-600">{signOutError}</p>}
      </header>
      <main className="mx-auto max-w-5xl px-4 py-6">{children}</main>
      <button onClick={() => setQuickAddOpen(true)} aria-label="Add hearing date (n)" title="Add hearing date (n)"
        className="fixed bottom-6 right-6 z-40 flex h-14 w-14 items-center justify-center rounded-full bg-indigo-600 text-3xl leading-none text-white shadow-lg hover:bg-indigo-700">+</button>
      <QuickAdd />
    </div>
  );
}

export default function AppLayout({ children }: { children: ReactNode }) {
  const { me, loading, unreachable, retry } = useAuth();
  const router = useRouter();
  useEffect(() => { if (!loading && !unreachable && !me) router.replace('/login'); }, [me, loading, unreachable, router]);
  // Not knowing is not the same as signed out: offer a retry instead of the sign-in form.
  if (unreachable && !me) {
    return (
      <div className="p-8 text-sm">
        <p role="alert" className="text-stone-600 dark:text-stone-300">Can’t reach the server.</p>
        <button onClick={retry} className="mt-2 font-medium text-indigo-600 hover:underline">Try again</button>
      </div>
    );
  }
  if (loading || !me) return <p className="p-8 text-sm text-stone-500">Loading…</p>;
  return <DiaryProvider><Shell>{children}</Shell></DiaryProvider>;
}
