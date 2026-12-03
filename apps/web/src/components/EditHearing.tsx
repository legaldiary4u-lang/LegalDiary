'use client';
import { useEffect, useState } from 'react';
import { AssigneeSelect } from '@/components/AssigneeSelect';
import { DraftConflicts } from '@/components/Conflicts';
import { Select } from '@/components/Select';
import { errorCls, inputCls, overlayCls, panelCls, primaryBtn, quietBtn } from '@/components/ui';
import type { Hearing } from '@/lib/api';
import { useDiary } from '@/lib/diary';
import { useMembers } from '@/lib/members';
import { useApi, useWorkspace } from '@/lib/workspace';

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
    <div className={overlayCls} onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <form onSubmit={save} role="dialog" aria-label="Edit hearing" className={panelCls}>
        <div>
          <h2 className="text-lg font-semibold">Edit hearing</h2>
          <p className="text-sm text-fg-muted">{hearing.case.title}</p>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <label className="text-sm">Date<input type="date" required className={inputCls} value={date} onChange={(e) => setDate(e.target.value)} /></label>
          <label className="text-sm">Status
            <Select value={status} onChange={(e) => setStatus(e.target.value as Hearing['status'])}>
              {(['SCHEDULED', 'HEARD', 'ADJOURNED', 'CANCELLED'] as const).map((s) => <option key={s} value={s}>{s[0] + s.slice(1).toLowerCase()}</option>)}
            </Select></label>
          <label className="col-span-2 text-sm">Court<input required className={inputCls} value={court} onChange={(e) => setCourt(e.target.value)} /></label>
          <label className="text-sm">Session
            <Select value={session} onChange={(e) => setSession(e.target.value as Hearing['session'])}>
              <option value="UNSPECIFIED">Any</option><option value="MORNING">Morning</option><option value="AFTERNOON">Afternoon</option>
            </Select></label>
          <label className="text-sm">Time<input type="time" className={inputCls} value={time} onChange={(e) => setTime(e.target.value)} /></label>
          <label className="text-sm">Courtroom<input className={inputCls} value={courtroom} onChange={(e) => setCourtroom(e.target.value)} /></label>
          <label className="text-sm">Judge<input className={inputCls} value={judge} onChange={(e) => setJudge(e.target.value)} /></label>
          {current.chamberId && (
            <div className="col-span-2">
              <AssigneeSelect members={members} value={assignee} onChange={setAssignee} current={hearing.assignedLawyer} disabled={!can('hearing:reassign')} />
              {!can('hearing:reassign') && <p className="mt-1 text-xs text-fg-muted">Only a Partner can change the lawyer.</p>}
            </div>
          )}
        </div>
        {/* Only a scheduled hearing can clash. */}
        <DraftConflicts draft={status === 'SCHEDULED' && court.trim() && date
          ? { date, court: court.trim(), session, time: time || null, excludeHearingId: hearing.id, ...(current.chamberId ? { assignedLawyerId: assignee } : {}) }
          : null} />
        {error && <p role="alert" className={errorCls}>{error}</p>}
        <div className="flex justify-end gap-2">
          <button type="button" onClick={onClose} className={quietBtn}>Cancel</button>
          <button disabled={saving} className={primaryBtn}>{saving ? 'Saving…' : 'Save changes'}</button>
        </div>
      </form>
    </div>
  );
}
