'use client';
import { useEffect, useState } from 'react';
import { ActionButton } from '@/components/ActionButton';
import { ConfirmDialog } from '@/components/ConfirmDialog';
import { CopyHearing, useCopyTargets } from '@/components/CopyHearing';
import { ConflictNotes, useDayConflicts } from '@/components/Conflicts';
import { EmptyState } from '@/components/EmptyState';
import { CaseNo, Meta, PersonChip, TimeBlock } from '@/components/Details';
import { nextHearing, nowHHMM } from '@/components/DaySummary';
import { EditHearing } from '@/components/EditHearing';
import { HistoryDialog } from '@/components/HistoryDialog';
import { Select } from '@/components/Select';
import { SkeletonRows } from '@/components/Skeleton';
import { arrowBtn, controlCls, errorCls, headingCls, linkBtn, surfaceCls, pillCls, toneCls } from '@/components/ui';
import type { Hearing } from '@/lib/api';
import { addDays, fmtDay, fmtLong, fmtStamp, today } from '@/lib/dates';
import { useDiary } from '@/lib/diary';
import { useApi, useWorkspace } from '@/lib/workspace';

const STATUS: Hearing['status'][] = ['SCHEDULED', 'HEARD', 'ADJOURNED', 'CANCELLED'];
const STATUS_TONE: Record<Hearing['status'], string> = {
  SCHEDULED: toneCls.primary, HEARD: toneCls.success, ADJOURNED: toneCls.warning, CANCELLED: toneCls.neutral,
};

export function CauseList() {
  const { date, setDate, version, bump, setQuickAddOpen } = useDiary();
  const [loaded, setLoaded] = useState<{ date: string; items: Hearing[] } | null>(null);
  const [error, setError] = useState('');
  const [editing, setEditing] = useState<Hearing | null>(null);
  const [copying, setCopying] = useState<Hearing | null>(null);
  const [history, setHistory] = useState<Hearing | null>(null);
  const [deleting, setDeleting] = useState<Hearing | null>(null);
  const api = useApi();
  const { current, can } = useWorkspace();
  const canCopy = useCopyTargets().length > 0 && can('hearing:duplicate');
  const conflicts = useDayConflicts(date);
  // Treat data for another date as "still loading" instead of resetting state in an effect.
  const items = loaded?.date === date ? loaded.items : null;
  // Only today has a "next" hearing; the rule is the one the day summary uses.
  const nextId = items && date === today() ? nextHearing(items, nowHHMM())?.id : undefined;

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
    await api(`/hearings/${h.id}`, { method: 'DELETE' });
    setDeleting(null); bump();
  }

  return (
    <div>
      <div className="mb-5 flex flex-wrap items-center gap-1 sm:gap-2">
        <button onClick={() => setDate(addDays(date, -1))} aria-label="Previous day" className={arrowBtn}>←</button>
        <input type="date" value={date} onChange={(e) => e.target.value && setDate(e.target.value)} aria-label="Date" className={`px-3 py-1.5 pointer-coarse:px-2 ${controlCls}`} />
        <button onClick={() => setDate(addDays(date, 1))} aria-label="Next day" className={arrowBtn}>→</button>
        <button onClick={() => setDate(today())} className={`px-3 py-1.5 hover:bg-primary-soft pointer-coarse:px-2 ${linkBtn}`}>Today</button>
      </div>
      <h1 className={`mb-4 text-xl ${headingCls}`}>{fmtLong(date)}</h1>
      {error && <p role="alert" className={`mb-3 ${errorCls}`}>{error}</p>}
      {conflicts.failed && <p role="alert" className="mb-3 text-sm text-warning">Couldn’t check this day for conflicts.</p>}
      {items === null ? <SkeletonRows /> : items.length === 0 ? (
        <EmptyState icon="calendar" title="No hearings on this day — you’re free.">
          {can('hearing:create') && <button onClick={() => setQuickAddOpen(true)} className={linkBtn}>Add a hearing</button>}
        </EmptyState>
      ) : (
        <ul className="space-y-3">
          {items.map((h) => {
            // A finished or cancelled hearing steps back, so the ones still to come are read first.
            const quiet = h.status === 'HEARD' || h.status === 'CANCELLED';
            return (
              <li key={h.id} className={`p-3 sm:p-4 ${surfaceCls}`}>
                <div className="flex flex-col gap-3 sm:flex-row sm:gap-4">
                  <TimeBlock session={h.session} time={h.time} status={h.status} />
                  <div className="flex min-w-0 flex-1 flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0 flex-1 basis-64 space-y-1.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className={`min-w-0 break-words text-lg font-semibold leading-snug ${quiet ? 'text-fg-muted' : 'text-fg'}`}>{h.case.title}</p>
                        {h.id === nextId && <span className={`${pillCls} bg-primary text-on-primary forced-colors:border`}>Next</span>}
                      </div>
                      <div className={`flex flex-wrap items-center gap-x-3 gap-y-1 text-sm ${quiet ? 'text-fg-muted' : 'text-fg-soft'}`}>
                        {h.case.caseNumber && <CaseNo>{h.case.caseNumber}</CaseNo>}
                        <Meta icon="chamber">{h.court}</Meta>
                        {h.courtroom && <Meta icon="door">Room {h.courtroom}</Meta>}
                        {h.judge && <Meta icon="user">Hon. {h.judge}</Meta>}
                      </div>
                      {current.chamberId && (
                        <>
                          <p className="flex max-w-full"><span className="sr-only">Lawyer: </span><PersonChip name={h.assignedLawyer?.name ?? 'Unknown'} /></p>
                          {h.updatedBy && <p className="text-xs text-fg-muted">Last updated by {h.updatedBy.name} · {fmtStamp(h.updatedAt)}</p>}
                        </>
                      )}
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <Select value={h.status} disabled={!can('hearing:update')} onChange={(e) => setStatus(h, e.target.value as Hearing['status'])} aria-label="Status" tone={STATUS_TONE[h.status]}>
                        {STATUS.map((s) => <option key={s} value={s}>{s[0] + s.slice(1).toLowerCase()}</option>)}
                      </Select>
                      {/* Kept together, so on a phone they move under the status as one row. */}
                      <div className="flex flex-wrap items-center gap-1">
                        {can('hearing:update') && <ActionButton icon="pencil" label="Edit" onClick={() => setEditing(h)} />}
                        {canCopy && <ActionButton icon="copy" label="Copy" onClick={() => setCopying(h)} />}
                        {can('audit:read') && <ActionButton icon="history" label="History" onClick={() => setHistory(h)} />}
                        {can('hearing:delete') && <ActionButton icon="trash" label="Delete" tone="danger" onClick={() => setDeleting(h)} />}
                      </div>
                    </div>
                  </div>
                </div>
                <ConflictNotes clashes={conflicts.of(h.id)} />
              </li>
            );
          })}
        </ul>
      )}
      {deleting && (
        <ConfirmDialog title="Delete this hearing?" confirmLabel="Delete hearing" onClose={() => setDeleting(null)} onConfirm={() => remove(deleting)}>
          The hearing for “{deleting.case.title}” on {fmtDay(deleting.date)} at {deleting.court} will be deleted. The case stays. This cannot be undone.
        </ConfirmDialog>
      )}
      {editing && <EditHearing key={editing.id} hearing={editing} onClose={() => setEditing(null)} />}
      {copying && <CopyHearing key={copying.id} hearing={copying} onClose={() => setCopying(null)} />}
      {history && <HistoryDialog path={`/hearings/${history.id}/history`} subtitle={`${history.case.title} · ${fmtDay(history.date)}`} onClose={() => setHistory(null)} />}
    </div>
  );
}
