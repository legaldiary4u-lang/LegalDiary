'use client';
import { useState } from 'react';
import { ActionButton } from '@/components/ActionButton';
import { AssigneeSelect } from '@/components/AssigneeSelect';
import { Avatar, RolePill } from '@/components/Details';
import { Modal } from '@/components/Modal';
import { Select } from '@/components/Select';
import { SkeletonRows } from '@/components/Skeleton';
import { dangerBtn, errorCls, headingCls, listCls, pillCls, primaryBtn, quietBtn, toneCls } from '@/components/ui';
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
      <h2 className={`mb-2 text-lg ${headingCls}`}>Members</h2>
      {loadError && <p role="alert" className={`mb-2 ${errorCls}`}>{loadError}</p>}
      {members === null ? <SkeletonRows rows={2} /> : (
        <ul className={listCls}>
          {members.map((m) => (
            <li key={m.userId} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
              <div className="flex min-w-0 items-center gap-3">
                <Avatar name={m.name} className="size-10 text-base" />
                <div className="min-w-0">
                  <p className="break-words font-semibold text-fg">{m.name}{m.userId === me?.id && <span className="ml-1 text-sm font-normal text-fg-muted">(you)</span>}</p>
                  <p className="break-all text-sm text-fg-muted">{m.email}</p>
                  {m.upcomingHearings > 0 && <span className={`mt-1 ${pillCls} ${toneCls.primary}`}>{m.upcomingHearings} upcoming hearing{m.upcomingHearings > 1 ? 's' : ''}</span>}
                </div>
              </div>
              {manage ? (
                <div className="flex items-center gap-2">
                  {/* The role pill, which whoever may manage members can change. */}
                  <Select aria-label={`Role of ${m.name}`} tone={m.role === 'PARTNER' ? toneCls.primary : toneCls.neutral} value={m.role}
                    onChange={(e) => setPending({ member: m, role: e.target.value as ChamberRole })}>
                    {ROLES.map((r) => <option key={r} value={r}>{ROLE_LABEL[r]}</option>)}
                  </Select>
                  <ActionButton icon="userMinus" label="Remove" tone="danger" onClick={() => setPending({ member: m, role: null })} />
                </div>
              ) : <RolePill role={m.role} />}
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
        {role === null && <p className="text-sm text-fg-soft">{self ? 'You lose' : 'They lose'} access to this chamber at once. Past hearings and history are kept.</p>}
        {self && role !== null && <p className="text-sm text-fg-soft">This changes what you can do here.</p>}
        {needsReplacement && (
          <>
            <p className="text-sm">{member.upcomingHearings} upcoming hearing{member.upcomingHearings > 1 ? 's need' : ' needs'} a new lawyer.</p>
            <AssigneeSelect label="Hand over to" members={members.filter((m) => m.userId !== member.userId)} value={replacement} onChange={setReplacement} />
          </>
        )}
        {error && <p role="alert" className={errorCls}>{error}</p>}
        <div className="flex justify-end gap-2">
          <button type="button" autoFocus={role === null} onClick={onClose} className={quietBtn}>Cancel</button>
          <button disabled={busy} className={role === null ? dangerBtn : primaryBtn}>{busy ? 'Saving…' : role === null ? 'Remove' : 'Change role'}</button>
        </div>
      </form>
    </Modal>
  );
}
