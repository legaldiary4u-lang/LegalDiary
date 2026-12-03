'use client';
import { useState } from 'react';
import { AssigneeSelect } from '@/components/AssigneeSelect';
import { Modal } from '@/components/Modal';
import { Select } from '@/components/Select';
import { errorCls, primaryBtn, quietBtn } from '@/components/ui';
import type { Hearing } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { fmtDay } from '@/lib/dates';
import { useMembers } from '@/lib/members';
import { useApi, useWorkspace, type Workspace } from '@/lib/workspace';

/** Workspaces a hearing from the current one can be copied into. */
export function useCopyTargets(): Workspace[] {
  const { current, all } = useWorkspace();
  return all.filter((w) => w.id !== current.id && w.permissions.includes('case:create') && w.permissions.includes('hearing:create'));
}

export function CopyHearing({ hearing, onClose }: { hearing: Hearing; onClose(): void }) {
  const api = useApi();
  const { me } = useAuth();
  const targets = useCopyTargets();
  const [target, setTarget] = useState(targets[0]?.id ?? '');
  const [chosen, setChosen] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState('');
  const { members, error: membersError } = useMembers(target || 'personal');
  const toChamber = target.startsWith('chamber:');
  // Yourself, if you can be assigned there; otherwise someone has to be chosen.
  const assignee = chosen || (members?.some((m) => m.userId === me?.id && m.canBeAssigned) ? me!.id : '');

  async function copy(e: React.FormEvent) {
    e.preventDefault(); setError('');
    if (toChamber && !assignee) return setError('Choose the assigned lawyer');
    setBusy(true);
    try {
      await api(`/hearings/${hearing.id}/duplicate`, { method: 'POST', body: { target, ...(toChamber ? { assignedLawyerId: assignee } : {}) } });
      setDone(`Copied to ${targets.find((t) => t.id === target)?.label}.`);
    } catch (err) { setError((err as Error).message); }
    finally { setBusy(false); }
  }

  return (
    <Modal title="Copy to another diary" subtitle={`${hearing.case.title} · ${fmtDay(hearing.date)}`} onClose={onClose}>
      {done ? (
        <>
          <p role="status" className="text-sm">{done}</p>
          <div className="flex justify-end"><button type="button" onClick={onClose} className={primaryBtn}>Done</button></div>
        </>
      ) : (
        <form onSubmit={copy} className="space-y-4">
          <label className="block text-sm">Copy to
            <Select value={target} onChange={(e) => { setTarget(e.target.value); setChosen(''); setError(''); }}>
              {targets.map((t) => <option key={t.id} value={t.id}>{t.label}</option>)}
            </Select></label>
          {toChamber && <AssigneeSelect members={members} value={assignee} onChange={setChosen} />}
          <p className="text-sm text-fg-muted">Only the case title, court, courtroom, judge and date are copied. Nothing else leaves this diary.</p>
          {(error || membersError) && <p role="alert" className={errorCls}>{error || membersError}</p>}
          <div className="flex justify-end gap-2">
            <button type="button" onClick={onClose} className={quietBtn}>Cancel</button>
            <button disabled={busy || !target} className={primaryBtn}>{busy ? 'Copying…' : 'Copy'}</button>
          </div>
        </form>
      )}
    </Modal>
  );
}
