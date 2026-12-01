'use client';
import { useEffect, useState } from 'react';
import { AssigneeSelect } from '@/components/AssigneeSelect';
import { DraftConflicts } from '@/components/Conflicts';
import type { Hearing } from '@/lib/api';
import { useDiary } from '@/lib/diary';
import { useMembers } from '@/lib/members';
import { useApi, useWorkspace } from '@/lib/workspace';

const inputCls = 'w-full rounded-md border border-stone-300 bg-white px-3 py-2 text-sm text-stone-900 focus:border-indigo-600 focus:outline-none focus:ring-1 focus:ring-indigo-600 dark:border-stone-700 dark:bg-stone-900 dark:text-stone-100';

export function EditHearing({ hearing, onClose }: { hearing: Hearing; onClose(): void }) {
  const { bump } = useDiary();
  const api = useApi();
  const { current, can } = useWorkspace();
  const { members } = useMembers();
  const [assignee, setAssignee] = useState(hearing.assignedLawyerId);
  const [date, setDate] = useState(hearing.date.slice(0, 10));
  const [court, setCourt] = useState(hearing.court);
  const [courtroom, setCourtroom] = useState(hearing.courtroom ?? '');
  const [judge, setJudge] = useState(hearing.judge ?? '');
  const [session, setSession] = useState(hearing.session);
  const [time, setTime] = useState(hearing.time ?? '');
  const [status, setStatus] = useState(hearing.status);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  async function save(e: React.FormEvent) {
    e.preventDefault(); setError(''); setSaving(true);
    try {
      await api(`/hearings/${hearing.id}`, { method: 'PATCH', body: {
        date, court: court.trim(), session, status,
        time: time || null, courtroom: courtroom.trim() || null, judge: judge.trim() || null,
        // Sent only when changed: reassigning needs its own permission.
        ...(assignee && assignee !== hearing.assignedLawyerId ? { assignedLawyerId: assignee } : {}),
      } });
      bump(); onClose();
    } catch (err) { setError(err instanceof Error ? err.message : 'Failed to save'); }
    finally { setSaving(false); }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center bg-black/40 p-4 pt-[10vh]" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <form onSubmit={save} role="dialog" aria-label="Edit hearing" className="max-h-[85vh] w-full max-w-lg space-y-4 overflow-auto rounded-xl bg-white p-5 shadow-xl dark:bg-stone-950">
        <div>
          <h2 className="text-lg font-semibold">Edit hearing</h2>
          <p className="text-sm text-stone-500">{hearing.case.title}</p>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <label className="text-sm">Date<input type="date" required className={inputCls} value={date} onChange={(e) => setDate(e.target.value)} /></label>
          <label className="text-sm">Status
            <select className={inputCls} value={status} onChange={(e) => setStatus(e.target.value as Hearing['status'])}>
              {(['SCHEDULED', 'HEARD', 'ADJOURNED', 'CANCELLED'] as const).map((s) => <option key={s} value={s}>{s[0] + s.slice(1).toLowerCase()}</option>)}
            </select></label>
          <label className="col-span-2 text-sm">Court<input required className={inputCls} value={court} onChange={(e) => setCourt(e.target.value)} /></label>
          <label className="text-sm">Session
            <select className={inputCls} value={session} onChange={(e) => setSession(e.target.value as Hearing['session'])}>
              <option value="UNSPECIFIED">Any</option><option value="MORNING">Morning</option><option value="AFTERNOON">Afternoon</option>
            </select></label>
          <label className="text-sm">Time<input type="time" className={inputCls} value={time} onChange={(e) => setTime(e.target.value)} /></label>
          <label className="text-sm">Courtroom<input className={inputCls} value={courtroom} onChange={(e) => setCourtroom(e.target.value)} /></label>
          <label className="text-sm">Judge<input className={inputCls} value={judge} onChange={(e) => setJudge(e.target.value)} /></label>
          {current.chamberId && (
            <div className="col-span-2">
              <AssigneeSelect members={members} value={assignee} onChange={setAssignee} current={hearing.assignedLawyer} disabled={!can('hearing:reassign')} />
              {!can('hearing:reassign') && <p className="mt-1 text-xs text-stone-500">Only a Partner can change the lawyer.</p>}
            </div>
          )}
        </div>
        {/* Only a scheduled hearing can clash. */}
        <DraftConflicts draft={status === 'SCHEDULED' && court.trim() && date
          ? { date, court: court.trim(), session, time: time || null, excludeHearingId: hearing.id, ...(current.chamberId ? { assignedLawyerId: assignee } : {}) }
          : null} />
        {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
        <div className="flex justify-end gap-2">
          <button type="button" onClick={onClose} className="rounded-md px-4 py-2 text-sm text-stone-600 hover:bg-stone-100 dark:text-stone-300 dark:hover:bg-stone-800">Cancel</button>
          <button disabled={saving} className="rounded-md bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700 disabled:opacity-60">{saving ? 'Saving…' : 'Save changes'}</button>
        </div>
      </form>
    </div>
  );
}
