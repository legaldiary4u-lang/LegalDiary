'use client';
import { useEffect, useState } from 'react';
import { ROLES } from '@/components/Members';
import { inputCls, primaryBtn, quietBtn } from '@/components/Modal';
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
    setError('');
    try {
      await api(`/invites/${i.id}`, { method: 'DELETE' });
      if (link?.id === i.id) setLink(null);
      bump();
    } catch (err) { setError((err as Error).message); }
  }

  return (
    <section className="space-y-3">
      <h2 className="font-medium">Invite someone</h2>
      <form onSubmit={invite} className="flex flex-wrap gap-2">
        <div className="min-w-60 max-w-sm flex-1">
          <input type="email" required maxLength={191} value={email} onChange={(e) => setEmail(e.target.value)} aria-label="Email to invite" placeholder="colleague@example.com" className={inputCls} />
        </div>
        <div className="w-36">
          <select aria-label="Invite as" value={role} onChange={(e) => setRole(e.target.value as ChamberRole)} className={inputCls}>
            {ROLES.map((r) => <option key={r} value={r}>{ROLE_LABEL[r]}</option>)}
          </select>
        </div>
        <button disabled={busy} className={primaryBtn}>{busy ? 'Creating…' : 'Create invite link'}</button>
      </form>
      {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
      {link && (
        <div className="space-y-2 rounded-lg border border-indigo-200 bg-indigo-50 p-3 text-sm dark:border-stone-700 dark:bg-stone-900">
          <p>Send this link to <span className="font-medium">{link.email}</span> yourself. No email is sent, and the link is shown only now.</p>
          <input readOnly value={link.url} aria-label="Invite link" onFocus={(e) => e.target.select()} className={inputCls} />
          <button type="button" className={quietBtn} onClick={() => navigator.clipboard?.writeText(link.url).then(() => setCopied(true)).catch(() => {})}>{copied ? 'Copied' : 'Copy link'}</button>
        </div>
      )}
      {items && items.length > 0 && (
        <ul className="divide-y divide-stone-200 rounded-lg border border-stone-200 bg-white dark:divide-stone-800 dark:border-stone-800 dark:bg-stone-900">
          {items.map((i) => (
            <li key={i.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 text-sm">
              <div>
                <p className="font-medium">{i.email} · {ROLE_LABEL[i.role]}</p>
                <p className="text-stone-500">{i.expired ? 'Expired' : `Expires ${fmtStamp(i.expiresAt)}`}{i.invitedBy && ` · invited by ${i.invitedBy.name}`}</p>
              </div>
              <button onClick={() => revoke(i)} className="text-stone-500 hover:text-red-600">{i.expired ? 'Clear' : 'Revoke'}</button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
