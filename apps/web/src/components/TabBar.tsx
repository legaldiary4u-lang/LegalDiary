'use client';
import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { Icon } from '@/components/Icon';
import type { NavItem } from '@/components/AppNav';
import { insetFocusCls } from '@/components/ui';
import { useAuth } from '@/lib/auth';

const tabCls = `flex min-h-14 flex-col items-center justify-center gap-0.5 text-xs text-fg-soft transition-colors hover:bg-secondary hover:text-fg aria-[current=page]:font-medium aria-[current=page]:text-primary-fg aria-[current=page]:shadow-[inset_0_2px_0_var(--primary-fg)] [@media(max-height:500px)]:min-h-11 ${insetFocusCls}`;
const sheetRowCls = `flex min-h-11 w-full items-center gap-3 rounded-md px-3 text-sm text-fg-soft hover:bg-secondary hover:text-fg aria-[current=page]:bg-primary-soft aria-[current=page]:font-medium aria-[current=page]:text-primary-fg ${insetFocusCls}`;

/** The navigation below the `lg` width: the main pages, and a "More" sheet for the rest and for signing out. */
export function TabBar({ items, path, onSignOut }: { items: NavItem[]; path: string; onSignOut(): void }) {
  const { me } = useAuth();
  const main = items.filter((i) => i.main);
  const rest = items.filter((i) => !i.main);
  const [open, setOpen] = useState(false);
  const [seenPath, setSeenPath] = useState(path);
  const moreRef = useRef<HTMLButtonElement>(null);
  const sheetRef = useRef<HTMLDivElement>(null);

  // Going to another page closes the sheet.
  if (seenPath !== path) { setSeenPath(path); setOpen(false); }

  useEffect(() => {
    if (!open) return;
    sheetRef.current?.querySelector<HTMLElement>('a, button')?.focus();
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') { setOpen(false); moreRef.current?.focus(); } };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open]);

  return (
    <>
      {open && <div aria-hidden="true" className="fixed inset-0 z-40" onMouseDown={() => setOpen(false)} />}
      {open && (
        <div ref={sheetRef} id="more-sheet" aria-label="More" className="animate-rise fixed inset-x-2 bottom-[calc(4rem+env(safe-area-inset-bottom))] z-50 space-y-1 rounded-xl border border-line bg-surface p-2 shadow-pop lg:hidden">
          {rest.map((n) => (
            <Link key={n.href} href={n.href} aria-current={path === n.href ? 'page' : undefined} className={sheetRowCls}><Icon name={n.icon} />{n.label}</Link>
          ))}
          <div className="mt-1 flex items-center justify-between gap-3 border-t border-line px-3 pt-2">
            <span className="min-w-0 truncate text-sm text-fg-muted">{me?.name}</span>
            <button onClick={onSignOut} className={`flex min-h-11 items-center gap-2 rounded-md px-2 text-sm text-fg-soft hover:bg-secondary hover:text-fg ${insetFocusCls}`}><Icon name="signOut" />Sign out</button>
          </div>
        </div>
      )}
      <nav aria-label="Main" className="fixed inset-x-0 bottom-0 z-40 grid grid-cols-4 border-t border-line bg-surface/95 pb-[env(safe-area-inset-bottom)] backdrop-blur lg:hidden">
        {main.map((n) => (
          <Link key={n.href} href={n.href} aria-current={path === n.href ? 'page' : undefined} className={tabCls}>
            <Icon name={n.icon} /><span>{n.label}</span>
          </Link>
        ))}
        <button ref={moreRef} onClick={() => setOpen((o) => !o)} aria-expanded={open} aria-controls="more-sheet"
          aria-current={rest.some((n) => n.href === path) ? 'page' : undefined} className={tabCls}>
          <Icon name="more" /><span>More</span>
        </button>
      </nav>
    </>
  );
}
