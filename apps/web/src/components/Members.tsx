'use client';
import { useState } from 'react';
import { AssigneeSelect } from '@/components/AssigneeSelect';
import { inputCls, Modal, primaryBtn, quietBtn } from '@/components/Modal';
import { ROLE_LABEL, type ChamberRole, type Member } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { useDiary } from '@/lib/diary';
import { useMembers } from '@/lib/members';
import { useApi, useWorkspace } from '@/lib/workspace';

export const ROLES = Object.keys(ROLE_LABEL) as ChamberRole[];

/** A removal, or a change to the given role, waiting for confirmation. */
interface Pending { member: Member; role: ChamberRole | null }

export function Members() {
  const api = useApi();
  const { me, refreshMe } = useAuth();
  const { current, can } = useWorkspace();
  const { version, bump } = useDiary();
  const { members, error: loadError } = useMembers(current.id, version);
  const [pending, setPending] = useState<Pending | null>(null);
  const manage = can('member:manage');

  return (
    <section>
      <h2 className="mb-2 font-medium">Members</h2>
      {loadError && <p role="alert" className="mb-2 text-sm text-red-600">{loadError}</p>}
      {members === null ? <p className="text-sm text-stone-500">Loading…</p> : (
        <ul className="divide-y divide-stone-200 rounded-lg border border-stone-200 bg-white dark:divide-stone-800 dark:border-stone-800 dark:bg-stone-900">
          {members.map((m) => (
            <li key={m.userId} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
              <div>
                <p className="font-medium">{m.name}{m.userId === me?.id && <span className="ml-1 text-sm font-normal text-stone-500">(you)</span>}</p>
                <p className="text-sm text-stone-500">{m.email}{m.upcomingHearings > 0 && ` · ${m.upcomingHearings} upcoming hearing${m.upcomingHearings > 1 ? 's' : ''}`}</p>
              </div>
              {manage ? (
                <div className="flex items-center gap-2">
                  <div className="w-36">
                    <select aria-label={`Role of ${m.name}`} className={inputCls} value={m.role}
                      onChange={(e) => setPending({ member: m, role: e.target.value as ChamberRole })}>
                      {ROLES.map((r) => <option key={r} value={r}>{ROLE_LABEL[r]}</option>)}
                    </select>
                  </div>
                  <button onClick={() => setPending({ member: m, role: null })} className="text-sm text-stone-500 hover:text-red-600">Remove</button>
                </div>
              ) : <span className="text-sm text-stone-600 dark:text-stone-300">{ROLE_LABEL[m.role]}</span>}
            </li>
          ))}
        </ul>
      )}
      {pending && (
        <ConfirmChange key={`${pending.member.userId}:${pending.role}`} pending={pending} members={members ?? []}
          onClose={() => setPending(null)}
          onConfirm={async (reassignTo) => {
            const { member, role } = pending;
            if (role === null) await api(`/members/${member.userId}${reassignTo ? `?reassignTo=${reassignTo}` : ''}`, { method: 'DELETE' });
            else await api(`/members/${member.userId}`, { method: 'PATCH', body: { role, ...(reassignTo ? { reassignTo } : {}) } });
            setPending(null);
            // Changing yourself changes what this screen may show.
            if (member.userId === me?.id) await refreshMe(); else bump();
          }} />
      )}
    </section>
  );
}

function ConfirmChange({ pending: { member, role }, members, onClose, onConfirm }: {
  pending: Pending; members: Member[]; onClose(): void; onConfirm(reassignTo: string): Promise<void>;
}) {
  const { me } = useAuth();
  const [replacement, setReplacement] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  // Clerks cannot be the assigned lawyer, so upcoming hearings need a new one.
  const needsReplacement = member.upcomingHearings > 0 && (role === null || role === 'CLERK');
  const self = member.userId === me?.id;

  async function submit(e: React.FormEvent) {
    e.preventDefault(); setError('');
    if (needsReplacement && !replacement) return setError('Choose who takes over the upcoming hearings');
    setBusy(true);
    try { await onConfirm(needsReplacement ? replacement : ''); }
    catch (err) { setError((err as Error).message); setBusy(false); }
  }

  const title = role === null ? `Remove ${member.name}?` : `Make ${member.name} ${role === 'ASSOCIATE' ? 'an' : 'a'} ${ROLE_LABEL[role]}?`;
  return (
    <Modal title={title} onClose={onClose}>
      <form onSubmit={submit} className="space-y-4">
        {role === null && <p className="text-sm text-stone-600 dark:text-stone-300">{self ? 'You lose' : 'They lose'} access to this chamber at once. Past hearings and history are kept.</p>}
        {self && role !== null && <p className="text-sm text-stone-600 dark:text-stone-300">This changes what you can do here.</p>}
        {needsReplacement && (
          <>
            <p className="text-sm">{member.upcomingHearings} upcoming hearing{member.upcomingHearings > 1 ? 's need' : ' needs'} a new lawyer.</p>
            <AssigneeSelect label="Hand over to" members={members.filter((m) => m.userId !== member.userId)} value={replacement} onChange={setReplacement} />
          </>
        )}
        {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
        <div className="flex justify-end gap-2">
          <button type="button" onClick={onClose} className={quietBtn}>Cancel</button>
          <button disabled={busy} className={primaryBtn}>{busy ? 'Saving…' : role === null ? 'Remove' : 'Change role'}</button>
        </div>
      </form>
    </Modal>
  );
}
