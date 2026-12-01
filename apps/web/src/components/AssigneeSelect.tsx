'use client';
import { inputCls } from '@/components/Modal';
import type { Member, Person } from '@/lib/api';

/** Chooses the lawyer for a chamber hearing. `current` keeps showing someone who can no longer be chosen. */
export function AssigneeSelect({ members, value, onChange, current, disabled, label = 'Assigned lawyer' }: {
  members: Member[] | null; value: string; onChange(userId: string): void; current?: Person | null; disabled?: boolean; label?: string;
}) {
  const eligible = (members ?? []).filter((m) => m.canBeAssigned);
  const keep = current && !eligible.some((m) => m.userId === current.id) ? current : null;
  return (
    <label className="text-sm">{label}
      <select className={inputCls} value={value} disabled={disabled || members === null} onChange={(e) => onChange(e.target.value)}>
        <option value="">{members === null ? 'Loading…' : 'Choose…'}</option>
        {keep && <option value={keep.id}>{keep.name}</option>}
        {eligible.map((m) => <option key={m.userId} value={m.userId}>{m.name}</option>)}
      </select>
    </label>
  );
}
