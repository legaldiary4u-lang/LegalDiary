'use client';
import { useEffect, useState } from 'react';
import { AuditList } from '@/components/AuditList';
import { quietBtn } from '@/components/Modal';
import type { AuditList as History } from '@/lib/api';
import { useDiary } from '@/lib/diary';
import { useApi, useWorkspace } from '@/lib/workspace';

type Page = History & { next: string | null };

export function ActivityView() {
  const api = useApi();
  const { can } = useWorkspace();
  const { version } = useDiary();
  const allowed = can('audit:read');
  const [page, setPage] = useState<Page | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!allowed) return;
    let live = true;
    api<Page>('/audit').then((p) => { if (live) { setPage(p); setError(''); } }).catch((e: Error) => live && setError(e.message));
    return () => { live = false; };
  }, [api, allowed, version]);

  async function more() {
    if (!page?.next) return;
    setBusy(true);
    try {
      const p = await api<Page>(`/audit?after=${page.next}`);
      setPage({ items: [...page.items, ...p.items], names: { ...page.names, ...p.names }, cases: { ...page.cases, ...p.cases }, next: p.next });
    } catch (e) { setError((e as Error).message); }
    finally { setBusy(false); }
  }

  if (!allowed) return <p className="text-sm text-stone-500">Only a Partner can see this chamber’s activity.</p>;
  return (
    <div>
      <h1 className="mb-4 text-xl font-semibold">Activity</h1>
      {error && <p role="alert" className="mb-3 text-sm text-red-600">{error}</p>}
      {page === null ? !error && <p className="text-sm text-stone-500">Loading…</p>
        : page.items.length === 0 ? <p className="text-sm text-stone-500">Nothing has happened yet.</p>
        : <AuditList {...page} />}
      {page?.next && <button onClick={more} disabled={busy} className={`${quietBtn} mt-3`}>{busy ? 'Loading…' : 'Show older'}</button>}
    </div>
  );
}
