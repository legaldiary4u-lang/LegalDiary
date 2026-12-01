'use client';
import { useEffect, useState } from 'react';
import { CopyHearing, useCopyTargets } from '@/components/CopyHearing';
import { ConflictNotes, useDayConflicts } from '@/components/Conflicts';
import { EditHearing } from '@/components/EditHearing';
import { HistoryDialog } from '@/components/HistoryDialog';
import type { Hearing } from '@/lib/api';
import { addDays, fmtDay, fmtLong, fmtSlot, fmtStamp, today } from '@/lib/dates';
import { useDiary } from '@/lib/diary';
import { useApi, useWorkspace } from '@/lib/workspace';

const STATUS: Hearing['status'][] = ['SCHEDULED', 'HEARD', 'ADJOURNED', 'CANCELLED'];
const badge: Record<Hearing['status'], string> = {
  SCHEDULED: 'bg-indigo-50 text-indigo-700 dark:bg-indigo-950 dark:text-indigo-300',
  HEARD: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300',
  ADJOURNED: 'bg-amber-50 text-amber-800 dark:bg-amber-950 dark:text-amber-300',
  CANCELLED: 'bg-stone-100 text-stone-500 dark:bg-stone-800 dark:text-stone-400',
};

export function CauseList() {
  const { date, setDate, version, bump, setQuickAddOpen } = useDiary();
  const [loaded, setLoaded] = useState<{ date: string; items: Hearing[] } | null>(null);
  const [error, setError] = useState('');
  const [editing, setEditing] = useState<Hearing | null>(null);
  const [copying, setCopying] = useState<Hearing | null>(null);
  const [history, setHistory] = useState<Hearing | null>(null);
  const api = useApi();
  const { current, can } = useWorkspace();
  const canCopy = useCopyTargets().length > 0 && can('hearing:duplicate');
  const conflicts = useDayConflicts(date);
  // Treat data for another date as "still loading" instead of resetting state in an effect.
  const items = loaded?.date === date ? loaded.items : null;

  useEffect(() => {
    let live = true;
    api<Hearing[]>(`/hearings?date=${date}`)
      .then((r) => { if (live) { setLoaded({ date, items: r }); setError(''); } })
      .catch((e) => live && setError(e.message));
    return () => { live = false; };
  }, [api, date, version]);

  async function setStatus(h: Hearing, status: Hearing['status']) {
    try { await api(`/hearings/${h.id}`, { method: 'PATCH', body: { status } }); bump(); } catch (e) { setError((e as Error).message); }
  }
  async function remove(h: Hearing) {
    if (!confirm(`Delete this hearing for “${h.case.title}”?`)) return;
    try { await api(`/hearings/${h.id}`, { method: 'DELETE' }); bump(); } catch (e) { setError((e as Error).message); }
  }

  return (
    <div>
      <div className="mb-5 flex flex-wrap items-center gap-2">
        <button onClick={() => setDate(addDays(date, -1))} aria-label="Previous day" className="rounded-md border border-stone-300 px-3 py-1.5 text-sm dark:border-stone-700">←</button>
        <input type="date" value={date} onChange={(e) => e.target.value && setDate(e.target.value)} aria-label="Date" className="rounded-md border border-stone-300 bg-white px-3 py-1.5 text-sm dark:border-stone-700 dark:bg-stone-900" />
        <button onClick={() => setDate(addDays(date, 1))} aria-label="Next day" className="rounded-md border border-stone-300 px-3 py-1.5 text-sm dark:border-stone-700">→</button>
        <button onClick={() => setDate(today())} className="rounded-md px-3 py-1.5 text-sm text-indigo-600 hover:bg-indigo-50 dark:hover:bg-stone-800">Today</button>
      </div>
      <h1 className="mb-4 text-xl font-semibold">{fmtLong(date)}</h1>
      {error && <p role="alert" className="mb-3 text-sm text-red-600">{error}</p>}
      {conflicts.failed && <p role="alert" className="mb-3 text-sm text-amber-800 dark:text-amber-300">Couldn’t check this day for conflicts.</p>}
      {items === null ? <p className="text-sm text-stone-500">Loading…</p> : items.length === 0 ? (
        <div className="rounded-lg border border-dashed border-stone-300 p-8 text-center dark:border-stone-700">
          <p className="text-stone-600 dark:text-stone-300">No hearings on this day — you’re free.</p>
          {can('hearing:create') && <button onClick={() => setQuickAddOpen(true)} className="mt-3 text-sm font-medium text-indigo-600 hover:underline">Add a hearing</button>}
        </div>
      ) : (
        <ul className="space-y-3">
          {items.map((h) => (
            <li key={h.id} className="rounded-lg border border-stone-200 bg-white p-4 dark:border-stone-800 dark:bg-stone-900">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <p className="font-medium">{h.case.title}</p>
                  <p className="text-sm text-stone-500">
                    {[h.case.caseNumber, h.court, h.courtroom && `Room ${h.courtroom}`, h.judge && `Hon. ${h.judge}`].filter(Boolean).join(' · ')}
                  </p>
                  <p className="mt-1 text-sm text-stone-500">{fmtSlot(h.session, h.time)}</p>
                  {current.chamberId && (
                    <>
                      <p className="text-sm text-stone-600 dark:text-stone-300">Lawyer: {h.assignedLawyer?.name ?? 'Unknown'}</p>
                      {h.updatedBy && <p className="text-xs text-stone-500">Last updated by {h.updatedBy.name} · {fmtStamp(h.updatedAt)}</p>}
                    </>
                  )}
                </div>
                <div className="flex items-center gap-2">
                  <select value={h.status} disabled={!can('hearing:update')} onChange={(e) => setStatus(h, e.target.value as Hearing['status'])} aria-label="Status" className={`rounded-full border-0 px-3 py-1 text-xs font-medium ${badge[h.status]}`}>
                    {STATUS.map((s) => <option key={s} value={s}>{s[0] + s.slice(1).toLowerCase()}</option>)}
                  </select>
                  {can('hearing:update') && <button onClick={() => setEditing(h)} className="text-sm text-stone-500 hover:text-indigo-600">Edit</button>}
                  {canCopy && <button onClick={() => setCopying(h)} className="text-sm text-stone-500 hover:text-indigo-600">Copy</button>}
                  {can('audit:read') && <button onClick={() => setHistory(h)} className="text-sm text-stone-500 hover:text-indigo-600">History</button>}
                  {can('hearing:delete') && <button onClick={() => remove(h)} className="text-sm text-stone-500 hover:text-red-600">Delete</button>}
                </div>
              </div>
              <ConflictNotes clashes={conflicts.of(h.id)} />
            </li>
          ))}
        </ul>
      )}
      {editing && <EditHearing key={editing.id} hearing={editing} onClose={() => setEditing(null)} />}
      {copying && <CopyHearing key={copying.id} hearing={copying} onClose={() => setCopying(null)} />}
      {history && <HistoryDialog path={`/hearings/${history.id}/history`} subtitle={`${history.case.title} · ${fmtDay(history.date)}`} onClose={() => setHistory(null)} />}
    </div>
  );
}
