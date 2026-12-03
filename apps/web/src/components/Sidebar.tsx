'use client';
import Link from 'next/link';
import { Icon, LogoMark } from '@/components/Icon';
import type { NavItem } from '@/components/AppNav';
import { insetFocusCls, toneCls } from '@/components/ui';
import { useAuth } from '@/lib/auth';
import { useDiary } from '@/lib/diary';
import { useWorkspace } from '@/lib/workspace';

// Rows are at least 40px high, and 44px on a touch screen. Focus is drawn inside: the scrolling sidebar would clip a ring around a row.
const rowCls = `flex min-h-10 w-full items-center rounded-md text-sm transition-colors pointer-coarse:min-h-11 ${insetFocusCls}`;
const navCls = `${rowCls} text-fg-soft hover:bg-secondary hover:text-fg aria-[current=page]:bg-primary-soft aria-[current=page]:font-medium aria-[current=page]:text-primary-fg`;

/** The navigation from the `lg` width up. Collapsed, it is a narrow rail of icons. */
export function Sidebar({ items, path, collapsed, onToggle, onSignOut }: {
  items: NavItem[]; path: string; collapsed: boolean; onToggle(): void; onSignOut(): void;
}) {
  const { me } = useAuth();
  const { current, all, select, can } = useWorkspace();
  const { setQuickAddOpen } = useDiary();
  const pad = collapsed ? 'justify-center' : 'gap-3 px-3';
  return (
    <aside className={`fixed inset-y-0 left-0 z-30 hidden flex-col border-r border-line bg-surface transition-[width] lg:flex ${collapsed ? 'w-[4.5rem]' : 'w-64'} ${current.chamberId ? 'border-t-4 border-t-chamber' : ''}`}>
      <div className={`flex h-16 shrink-0 items-center gap-2 ${collapsed ? 'justify-center' : 'px-5'}`}>
        <LogoMark className="size-8" />
        {!collapsed && <span className="font-display text-lg font-semibold tracking-tight">Legal Diary</span>}
      </div>

      <div className="flex-1 space-y-5 overflow-y-auto px-3 py-2">
        {/* A chamber has its own colour, so it is clear which diary an entry goes into. */}
        <div role="group" aria-label="Workspace" className="space-y-1">
          {!collapsed && <p className="px-3 pb-1 text-xs font-medium uppercase tracking-wide text-fg-muted">Diary</p>}
          {all.map((w) => {
            const on = w.id === current.id;
            return (
              <button key={w.id} onClick={() => select(w.id)} aria-pressed={on} title={w.label}
                className={`${rowCls} ${pad} ${on ? (w.chamberId ? toneCls.chamber : toneCls.primary) + ' font-medium' : 'text-fg-soft hover:bg-secondary hover:text-fg'}`}>
                {collapsed && w.chamberId
                  ? <span aria-hidden="true" className="flex size-5 items-center justify-center text-sm font-semibold">{w.label.charAt(0).toUpperCase()}</span>
                  : <Icon name={w.chamberId ? 'chamber' : 'user'} />}
                <span className={collapsed ? 'sr-only' : 'truncate'}>{w.label}</span>
              </button>
            );
          })}
        </div>

        {can('hearing:create') && (
          <button onClick={() => setQuickAddOpen(true)} aria-label={collapsed ? 'Add hearing date (n)' : undefined} title="Add hearing date (n)"
            className={`${rowCls} ${pad} justify-center bg-primary font-medium text-on-primary shadow-sm hover:bg-primary-hover`}>
            <Icon name="plus" />{!collapsed && 'Add hearing'}
          </button>
        )}

        <nav aria-label="Main" className="space-y-1">
          {items.map((n) => (
            <Link key={n.href} href={n.href} aria-current={path === n.href ? 'page' : undefined} title={n.label} className={`${navCls} ${pad}`}>
              <Icon name={n.icon} /><span className={collapsed ? 'sr-only' : ''}>{n.label}</span>
            </Link>
          ))}
        </nav>
      </div>

      <div className="shrink-0 space-y-1 border-t border-line p-3">
        <button onClick={onToggle} aria-expanded={!collapsed} aria-label={collapsed ? 'Expand sidebar' : undefined} title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          className={`${navCls} ${pad}`}>
          <Icon name={collapsed ? 'chevronRight' : 'chevronLeft'} />{!collapsed && 'Collapse'}
        </button>
        <div className={`flex items-center ${collapsed ? 'flex-col gap-1' : 'gap-2 px-1'}`}>
          <span aria-hidden="true" title={me?.name} className={`flex size-9 shrink-0 items-center justify-center rounded-full text-sm font-semibold ${toneCls.primary}`}>{me?.name.charAt(0).toUpperCase()}</span>
          {!collapsed && <span className="min-w-0 flex-1 truncate text-sm text-fg-soft">{me?.name}</span>}
          <button onClick={onSignOut} aria-label="Sign out" title="Sign out"
            className={`flex size-9 shrink-0 items-center justify-center rounded-md text-fg-soft transition-colors hover:bg-secondary hover:text-fg pointer-coarse:size-11 ${insetFocusCls}`}>
            <Icon name="signOut" />
          </button>
        </div>
      </div>
    </aside>
  );
}
