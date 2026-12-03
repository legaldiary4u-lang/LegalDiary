'use client';
import { useEffect, useState } from 'react';
import { AuditList } from '@/components/AuditList';
import { EmptyState } from '@/components/EmptyState';
import { SkeletonRows } from '@/components/Skeleton';
import { errorCls, headingCls, secondaryBtn } from '@/components/ui';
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

  if (!allowed) return <p className="text-sm text-fg-muted">Only a Partner can see this chamber’s activity.</p>;
  return (
    <div>
      <h1 className={`mb-4 text-xl ${headingCls}`}>Activity</h1>
      {error && <p role="alert" className={`mb-3 ${errorCls}`}>{error}</p>}
      {page === null ? !error && <SkeletonRows />
        : page.items.length === 0 ? <EmptyState icon="activity" title="Nothing has happened yet." />
        : <AuditList {...page} />}
      {page?.next && <button onClick={more} disabled={busy} className={`mt-3 ${secondaryBtn}`}>{busy ? 'Loading…' : 'Show older'}</button>}
    </div>
  );
}
