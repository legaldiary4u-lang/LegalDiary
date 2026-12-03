'use client';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useState, type ReactNode } from 'react';
import { EmptyState } from '@/components/EmptyState';
import { Icon, LogoMark } from '@/components/Icon';
import { useNavItems } from '@/components/AppNav';
import { SkeletonRows } from '@/components/Skeleton';
import { Sidebar } from '@/components/Sidebar';
import { TabBar } from '@/components/TabBar';
import { chipSelectCls, errorCls, focusCls, linkBtn, tapCls, toneCls } from '@/components/ui';
import { QuickAdd } from '@/components/QuickAdd';
import { useAuth } from '@/lib/auth';
import { DiaryProvider, useDiary } from '@/lib/diary';
import { useWorkspace } from '@/lib/workspace';


// A quiet text button in a banner.
const quietLinkCls = `rounded underline-offset-2 transition-colors hover:text-fg hover:underline ${focusCls} ${tapCls}`;
const COLLAPSED_KEY = 'diary.sidebar.collapsed';
/** The sidebar's width is kept on this device. The shell renders only after sign-in, so reading it while rendering is safe. */
function storedCollapsed() {
  try { return localStorage.getItem(COLLAPSED_KEY) === '1'; } catch { return false; }
}

function Shell({ children }: { children: ReactNode }) {
  const { logout } = useAuth();
  const path = usePathname();
  const { setQuickAddOpen } = useDiary();
  const { current, all, select, can, notice, dismissNotice } = useWorkspace();
  const nav = useNavItems();
  const [collapsed, setCollapsed] = useState(storedCollapsed);
  const [signOutError, setSignOutError] = useState('');
  const toggleSidebar = () => {
    const next = !collapsed;
    setCollapsed(next);
    try { localStorage.setItem(COLLAPSED_KEY, next ? '1' : '0'); } catch { /* storage blocked */ }
  };
  const signOut = () => {
    setSignOutError('');
    logout().catch(() => setSignOutError('Could not sign out, so you are still signed in. Check your connection and try again.'));
  };
  return (
    <div className={`min-h-screen transition-[padding] ${collapsed ? 'lg:pl-[4.5rem]' : 'lg:pl-64'}`}>
      <Sidebar items={nav} path={path} collapsed={collapsed} onToggle={toggleSidebar} onSignOut={signOut} />
      {/* Below `lg` the sidebar gives way to a slim top bar and a tab bar. The chamber colour marks the top bar too. */}
      <header className={`sticky top-0 z-30 flex items-center justify-between gap-3 border-b border-line bg-surface/90 px-4 py-2 shadow-sm backdrop-blur lg:hidden [@media(max-height:500px)]:static ${current.chamberId ? 'border-t-4 border-t-chamber' : ''}`}>
        <span className="flex items-center gap-2 whitespace-nowrap font-display text-lg font-semibold tracking-tight"><LogoMark className="size-7" />Legal Diary</span>
        <select aria-label="Workspace" value={current.id} onChange={(e) => select(e.target.value)}
          className={`min-w-0 max-w-52 truncate rounded px-2 py-1 text-sm ${chipSelectCls} ${current.chamberId ? toneCls.chamber : toneCls.neutral}`}>
          {all.map((w) => <option key={w.id} value={w.id}>{w.label}</option>)}
        </select>
      </header>
      {signOutError && <p role="alert" className={`mx-auto max-w-7xl px-4 pt-3 text-right ${errorCls}`}>{signOutError}</p>}
      {notice && (
        <p role="status" className={`mx-auto mt-3 flex max-w-7xl items-center justify-between gap-3 rounded-md border border-warning-line px-4 py-2 text-sm ${toneCls.warning}`}>
          {notice}<button onClick={dismissNotice} className={`font-medium ${quietLinkCls}`}>Dismiss</button>
        </p>
      )}
      {/* The bottom space lets the last item scroll clear of the tab bar and the "+" button. */}
      <main className={`mx-auto max-w-7xl px-4 py-6 lg:pb-8 ${can('hearing:create') ? 'pb-36' : 'pb-24'}`}>{children}</main>
      <TabBar items={nav} path={path} onSignOut={signOut} />
      {can('hearing:create') && (
        <>
          {/* From `lg` the sidebar has its own "Add hearing" button. */}
          <button onClick={() => setQuickAddOpen(true)} aria-label="Add hearing date (n)" title="Add hearing date (n)"
            className={`fixed bottom-[calc(4.5rem+env(safe-area-inset-bottom))] right-4 z-40 flex h-14 w-14 items-center justify-center rounded-full bg-primary text-on-primary shadow-pop transition-colors hover:bg-primary-hover active:shadow-md lg:hidden ${focusCls}`}><Icon name="plus" className="size-7" /></button>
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
      <div className="mx-auto max-w-md p-8" role="alert">
        <EmptyState icon="alert" title="Can’t reach the server."><button onClick={retry} className={linkBtn}>Try again</button></EmptyState>
      </div>
    );
  }
  if (loading || !me) return <div className="mx-auto max-w-md p-8"><SkeletonRows rows={2} /></div>;
  // The key throws away everything on screen on a switch, including pages Next keeps hidden and any open form.
  return <DiaryProvider key={current.id}><Shell>{children}</Shell></DiaryProvider>;
}
