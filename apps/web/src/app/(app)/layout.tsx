'use client';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useState, type ReactNode } from 'react';
import { QuickAdd } from '@/components/QuickAdd';
import { useAuth } from '@/lib/auth';
import { DiaryProvider, useDiary } from '@/lib/diary';
import { useWorkspace } from '@/lib/workspace';


function Shell({ children }: { children: ReactNode }) {
  const { me, logout } = useAuth();
  const path = usePathname();
  const { setQuickAddOpen } = useDiary();
  const { current, all, select, can, notice, dismissNotice } = useWorkspace();
  const nav = [
    { href: '/', label: 'Cause list' }, { href: '/calendar', label: 'Calendar' }, { href: '/cases', label: 'Cases' },
    ...(can('import:run') ? [{ href: '/import', label: 'Import' }] : []),
    { href: '/chamber', label: current.chamberId ? 'Chamber' : 'Chambers' },
    ...(can('audit:read') ? [{ href: '/activity', label: 'Activity' }] : []),
  ];
  const [signOutError, setSignOutError] = useState('');
  const signOut = () => {
    setSignOutError('');
    logout().catch(() => setSignOutError('Could not sign out, so you are still signed in. Check your connection and try again.'));
  };
  return (
    <div className="min-h-screen">
      {/* A chamber has its own colour, so it is clear which diary an entry goes into. */}
      <header className={`sticky top-0 z-30 border-b bg-white/90 backdrop-blur dark:bg-stone-950/90 ${current.chamberId ? 'border-t-4 border-b-stone-200 border-t-amber-500 dark:border-b-stone-800' : 'border-stone-200 dark:border-stone-800'}`}>
        <div className="mx-auto flex max-w-5xl flex-wrap items-center gap-x-6 gap-y-2 px-4 py-3">
          <span className="font-semibold">Legal Diary</span>
          <nav className="order-last flex w-full gap-1 overflow-x-auto whitespace-nowrap sm:order-none sm:w-auto">
            {nav.map((n) => (
              <Link key={n.href} href={n.href} className={`rounded-md px-3 py-1.5 text-sm ${path === n.href ? 'bg-indigo-50 font-medium text-indigo-700 dark:bg-stone-800 dark:text-indigo-300' : 'text-stone-600 hover:bg-stone-100 dark:text-stone-300 dark:hover:bg-stone-900'}`}>{n.label}</Link>
            ))}
          </nav>
          <div className="ml-auto flex items-center gap-3 text-sm">
            <select aria-label="Workspace" value={current.id} onChange={(e) => select(e.target.value)}
              className={`max-w-52 truncate rounded border-0 px-2 py-1 text-xs font-medium ${current.chamberId ? 'bg-amber-100 text-amber-900 dark:bg-amber-950 dark:text-amber-200' : 'bg-stone-100 text-stone-700 dark:bg-stone-800 dark:text-stone-200'}`}>
              {all.map((w) => <option key={w.id} value={w.id}>{w.label}</option>)}
            </select>
            <span className="hidden text-stone-500 sm:inline">{me?.name}</span>
            <button onClick={signOut} className="text-stone-600 hover:underline dark:text-stone-300">Sign out</button>
          </div>
        </div>
        {signOutError && <p role="alert" className="mx-auto max-w-5xl px-4 pb-2 text-right text-sm text-red-600">{signOutError}</p>}
      </header>
      {notice && (
        <p role="status" className="mx-auto mt-3 flex max-w-5xl items-center justify-between gap-3 rounded-md bg-amber-50 px-4 py-2 text-sm text-amber-900 dark:bg-amber-950 dark:text-amber-200">
          {notice}<button onClick={dismissNotice} className="font-medium hover:underline">Dismiss</button>
        </p>
      )}
      <main className="mx-auto max-w-5xl px-4 py-6">{children}</main>
      {can('hearing:create') && (
        <>
          <button onClick={() => setQuickAddOpen(true)} aria-label="Add hearing date (n)" title="Add hearing date (n)"
            className="fixed bottom-6 right-6 z-40 flex h-14 w-14 items-center justify-center rounded-full bg-indigo-600 text-3xl leading-none text-white shadow-lg hover:bg-indigo-700">+</button>
          <QuickAdd />
        </>
      )}
    </div>
  );
}

export default function AppLayout({ children }: { children: ReactNode }) {
  const { me, loading, unreachable, retry } = useAuth();
  const { current } = useWorkspace();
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
  // The key throws away everything on screen on a switch, including pages Next keeps hidden and any open form.
  return <DiaryProvider key={current.id}><Shell>{children}</Shell></DiaryProvider>;
}
