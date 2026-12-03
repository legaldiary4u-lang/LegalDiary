'use client';
import { useEffect, useState } from 'react';
import { useDayConflicts } from '@/components/Conflicts';
import { Skeleton } from '@/components/Skeleton';
import { headingCls, insetFocusCls, linkBtn, surfaceCls, toneCls } from '@/components/ui';
import type { Hearing } from '@/lib/api';
import { addDays, fmtSlot, fromISO, today } from '@/lib/dates';
import { useDiary } from '@/lib/diary';
import { useApi } from '@/lib/workspace';

/** When a hearing with only a session is taken to start, to tell whether it is still ahead. */
const SESSION_START = { UNSPECIFIED: '', MORNING: '10:00', AFTERNOON: '14:00' } as const;
const startOf = (h: Hearing) => (h.time ? h.time.slice(0, 5) : SESSION_START[h.session]);
export const nowHHMM = () => { const d = new Date(); return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`; };

/** The first hearing still ahead today, in time order. One with neither time nor session counts as ahead and comes last. */
export function nextHearing(items: Hearing[], now: string) {
  return items
    .filter((h) => h.status === 'SCHEDULED' && (startOf(h) === '' || startOf(h) >= now))
    .sort((a, b) => (startOf(a) || '99:99').localeCompare(startOf(b) || '99:99'))[0] ?? null;
}

function useTodayHearings() {
  const api = useApi();
  const { version } = useDiary();
  const [state, setState] = useState<{ items: Hearing[] | null; failed: boolean }>({ items: null, failed: false });
  useEffect(() => {
    let live = true;
    api<Hearing[]>(`/hearings?date=${today()}`)
      .then((items) => live && setState({ items, failed: false }))
      .catch(() => live && setState((s) => ({ ...s, failed: true })));
    return () => { live = false; };
  }, [api, version]);
  return state;
}

/** The seven days (Monday first) around a date, with how many hearings each has. */
function useWeek(date: string) {
  const api = useApi();
  const { version } = useDiary();
  const monday = addDays(date, -((fromISO(date).getDay() + 6) % 7));
  const days = Array.from({ length: 7 }, (_, i) => addDays(monday, i));
  // A week can cross a month end, and the calendar answers one month at a time.
  const months = [...new Set(days.map((d) => d.slice(0, 7)))];
  const key = months.join();
  const [loaded, setLoaded] = useState<{ key: string; counts: Record<string, number>; failed: boolean } | null>(null);
  useEffect(() => {
    let live = true;
    Promise.all(months.map((m) => api<{ date: string; count: number }[]>(`/hearings/calendar?month=${m}`)))
      .then((all) => live && setLoaded({ key, counts: Object.fromEntries(all.flat().map((x) => [x.date, x.count])), failed: false }))
      .catch(() => live && setLoaded({ key, counts: {}, failed: true }));
    return () => { live = false; };
    // `months` is rebuilt every render; `key` says when it changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [api, key, version]);
  const current = loaded?.key === key ? loaded : null;
  return { days, counts: current && !current.failed ? current.counts : null, failed: current?.failed ?? false };
}

function Stat({ label, children, sub }: { label: string; children: React.ReactNode; sub?: React.ReactNode }) {
  return (
    <div className={`min-w-0 p-3 sm:p-4 ${surfaceCls}`}>
      <p className="text-xs font-medium uppercase tracking-wide text-fg-muted">{label}</p>
      <div className={`mt-1 truncate text-xl sm:text-2xl ${headingCls}`}>{children}</div>
      <div className="mt-0.5 line-clamp-2 min-h-8 text-xs text-fg-soft sm:min-h-0">{sub}</div>
    </div>
  );
}

/** Today at a glance, and the week around the chosen date. It never blocks the cause list below it. */
export function DaySummary() {
  const { date, setDate } = useDiary();
  const t = today();
  const hearings = useTodayHearings();
  const conflicts = useDayConflicts(t);
  const week = useWeek(date);
  const items = hearings.items;
  const next = items ? nextHearing(items, nowHHMM()) : null;
  const scheduled = items?.filter((h) => h.status === 'SCHEDULED').length ?? 0;

  return (
    <section aria-label="Today" className="mb-6 space-y-3">
      <div className="grid grid-cols-3 gap-2 sm:gap-3">
        <Stat label="Today" sub={items === null ? null : items.length === 0 ? 'You’re free' : `${scheduled} scheduled`}>
          {items === null ? <Skeleton className="h-8 w-10" /> : items.length}
        </Stat>
        <Stat label="Next" sub={items === null ? null : next ? next.case.title : items.length ? 'None left today' : '—'}>
          {items === null ? <Skeleton className="h-8 w-16" /> : next ? (next.time?.slice(0, 5) ?? (fmtSlot(next.session, null) || 'Any time')) : '—'}
        </Stat>
        <Stat label="Conflicts"
          sub={conflicts.ready && conflicts.count > 0 ? (date === t ? 'Marked below' : <button onClick={() => setDate(t)} className={`rounded underline-offset-2 hover:underline ${linkBtn}`}>Review</button>) : conflicts.ready ? 'None today' : null}>
          {!conflicts.ready ? <Skeleton className="h-8 w-10" /> : <span className={conflicts.count > 0 ? 'text-warning' : ''}>{conflicts.count}</span>}
        </Stat>
      </div>
      {(hearings.failed || conflicts.failed || week.failed) && <p role="status" className="text-sm text-fg-muted">Some of today’s summary couldn’t be loaded.</p>}

      <div role="group" aria-label="This week" className="grid grid-cols-7 gap-1 sm:gap-2">
        {week.days.map((d) => {
          const on = d === date;
          // The calendar lists only days that have hearings, so a day it leaves out has none.
          const n = week.counts ? (week.counts[d] ?? 0) : undefined;
          const day = fromISO(d);
          const name = `${day.toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long' })}, ${n === undefined ? (week.failed ? 'count unavailable' : 'loading') : `${n} hearing${n === 1 ? '' : 's'}`}`;
          return (
            <button key={d} onClick={() => setDate(d)} aria-pressed={on} aria-label={name} title={name}
              className={`flex min-h-16 flex-col items-center justify-center gap-0.5 rounded-lg border px-1 py-1.5 text-xs transition-colors pointer-coarse:min-h-16 ${insetFocusCls} ${on ? 'border-primary bg-primary-soft text-primary-fg' : 'border-line bg-surface text-fg-soft hover:bg-secondary hover:text-fg'}`}>
              <span aria-hidden="true">{day.toLocaleDateString('en-IN', { weekday: 'short' })}</span>
              <span aria-hidden="true" className={`flex size-7 items-center justify-center rounded-full text-sm ${d === t ? 'bg-primary font-semibold text-on-primary' : 'font-medium'}`}>{day.getDate()}</span>
              <span aria-hidden="true" className={`min-w-5 rounded-full px-1.5 text-[11px] leading-5 ${n ? toneCls.neutral : ''}`}>{n === undefined ? '' : n || '·'}</span>
            </button>
          );
        })}
      </div>
    </section>
  );
}
