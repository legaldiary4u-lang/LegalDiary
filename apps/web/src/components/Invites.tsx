'use client';
import { useEffect, useState } from 'react';
import { ConfirmDialog } from '@/components/ConfirmDialog';
import { RolePill } from '@/components/Details';
import { ROLES } from '@/components/Members';
import { ActionButton } from '@/components/ActionButton';
import { Select } from '@/components/Select';
import { errorCls, inputCls, listCls, pillCls, primaryBtn, secondaryBtn, toneCls } from '@/components/ui';
import { ROLE_LABEL, type ChamberRole, type Invite } from '@/lib/api';
import { fmtStamp } from '@/lib/dates';
import { useDiary } from '@/lib/diary';
import { useApi } from '@/lib/workspace';

export function Invites() {
  const api = useApi();
  const { version, bump } = useDiary();
  const [items, setItems] = useState<Invite[] | null>(null);
  const [email, setEmail] = useState('');
  const [role, setRole] = useState<ChamberRole>('ASSOCIATE');
  const [link, setLink] = useState<{ id: string; email: string; url: string } | null>(null);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [revoking, setRevoking] = useState<Invite | null>(null);

  useEffect(() => {
    let live = true;
    api<Invite[]>('/invites').then((r) => live && setItems(r)).catch((e: Error) => live && setError(e.message));
    return () => { live = false; };
  }, [api, version]);

  async function invite(e: React.FormEvent) {
    e.preventDefault(); setError(''); setBusy(true);
    try {
      const made = await api<{ id: string; email: string; token: string }>('/invites', { method: 'POST', body: { email: email.trim(), role } });
      // The token goes after "#", which browsers never send to a server.
      setLink({ id: made.id, email: made.email, url: `${window.location.origin}/invite#token=${made.token}` });
      setCopied(false); setEmail(''); bump();
    } catch (err) { setError((err as Error).message); }
    finally { setBusy(false); }
  }

  async function revoke(i: Invite) {
    await api(`/invites/${i.id}`, { method: 'DELETE' });
    if (link?.id === i.id) setLink(null);
    setRevoking(null); bump();
  }

  return (
    <section className="space-y-3">
      <h2 className="font-medium">Invite someone</h2>
      <form onSubmit={invite} className="flex flex-wrap gap-2">
        <div className="min-w-60 max-w-sm flex-1">
          <input type="email" required maxLength={191} value={email} onChange={(e) => setEmail(e.target.value)} aria-label="Email to invite" placeholder="colleague@example.com" className={inputCls} />
        </div>
        <div className="w-36">
          <Select aria-label="Invite as" value={role} onChange={(e) => setRole(e.target.value as ChamberRole)}>
            {ROLES.map((r) => <option key={r} value={r}>{ROLE_LABEL[r]}</option>)}
          </Select>
        </div>
        <button disabled={busy} className={primaryBtn}>{busy ? 'Creating…' : 'Create invite link'}</button>
      </form>
      {error && <p role="alert" className={errorCls}>{error}</p>}
      {link && (
        <div className="space-y-2 rounded-lg border border-primary bg-primary-soft p-3 text-sm">
          <p>Send this link to <span className="font-medium">{link.email}</span> yourself. No email is sent, and the link is shown only now.</p>
          <input readOnly value={link.url} aria-label="Invite link" onFocus={(e) => e.target.select()} className={inputCls} />
          <button type="button" className={secondaryBtn} onClick={() => navigator.clipboard?.writeText(link.url).then(() => setCopied(true)).catch(() => {})}>{copied ? 'Copied' : 'Copy link'}</button>
        </div>
      )}
      {items && items.length > 0 && (
        <ul className={listCls}>
          {items.map((i) => (
            <li key={i.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 text-sm">
              <div className="min-w-0 space-y-1">
                <p className="flex flex-wrap items-center gap-2">
                  <span className="min-w-0 break-all font-semibold text-fg">{i.email}</span>
                  <RolePill role={i.role} />
                </p>
                <p className="flex flex-wrap items-center gap-2 text-fg-muted">
                  <span className={`${pillCls} ${i.expired ? toneCls.warning : toneCls.neutral}`}>{i.expired ? 'Expired' : `Expires ${fmtStamp(i.expiresAt)}`}</span>
                  {i.invitedBy && <span className="text-xs">invited by {i.invitedBy.name}</span>}
                </p>
              </div>
              <ActionButton icon="xCircle" label={i.expired ? 'Clear' : 'Revoke'} tone="danger" onClick={() => setRevoking(i)} />
            </li>
          ))}
        </ul>
      )}
      {revoking && (
        <ConfirmDialog title={revoking.expired ? 'Clear this invite?' : 'Revoke this invite?'} confirmLabel={revoking.expired ? 'Clear invite' : 'Revoke invite'}
          onClose={() => setRevoking(null)} onConfirm={() => revoke(revoking)}>
          {revoking.expired ? `The expired invite for ${revoking.email} will be removed from this list.` : `The link sent to ${revoking.email} will stop working.`}
        </ConfirmDialog>
      )}
    </section>
  );
}
