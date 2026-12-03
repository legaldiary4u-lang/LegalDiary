'use client';
import { useCallback, useEffect, useState } from 'react';
import { ActionButton } from '@/components/ActionButton';
import { ConfirmDialog } from '@/components/ConfirmDialog';
import { CaseNo, Meta } from '@/components/Details';
import { EmptyState } from '@/components/EmptyState';
import { HistoryDialog } from '@/components/HistoryDialog';
import { SkeletonRows } from '@/components/Skeleton';
import { errorCls, headingCls, inputCls, listCls, primaryBtn } from '@/components/ui';
import type { Case } from '@/lib/api';
import { fmtStamp } from '@/lib/dates';
import { useDiary } from '@/lib/diary';
import { useApi, useWorkspace } from '@/lib/workspace';

export function CaseDirectory() {
  const { version, bump } = useDiary();
  const api = useApi();
  const { current, can } = useWorkspace();
  const [history, setHistory] = useState<Case | null>(null);
  const [deleting, setDeleting] = useState<Case | null>(null);
  const [q, setQ] = useState('');
  const [items, setItems] = useState<Case[] | null>(null);
  const [title, setTitle] = useState('');
  const [caseNumber, setCaseNumber] = useState('');
  const [error, setError] = useState('');

  const load = useCallback(() => {
    api<Case[]>(`/cases?q=${encodeURIComponent(q.trim())}`).then(setItems).catch((e) => setError(e.message));
  }, [api, q]);
  useEffect(() => { const t = setTimeout(load, 150); return () => clearTimeout(t); }, [load, version]);

  async function add(e: React.FormEvent) {
    e.preventDefault(); setError('');
    try { await api('/cases', { method: 'POST', body: { title: title.trim(), ...(caseNumber.trim() ? { caseNumber: caseNumber.trim() } : {}) } }); setTitle(''); setCaseNumber(''); bump(); }
    catch (err) { setError((err as Error).message); }
  }
  async function remove(c: Case) {
    await api(`/cases/${c.id}`, { method: 'DELETE' });
    setDeleting(null); bump();
  }

  return (
    <div>
      <h1 className={`mb-4 text-xl ${headingCls}`}>Case directory</h1>
      {can('case:create') && <form onSubmit={add} className="mb-4 flex max-w-3xl flex-wrap gap-2">
        <div className="min-w-64 flex-1">
          <input required value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Case title (e.g. Sharma v. State)" className={inputCls} />
        </div>
        <div className="w-48">
          <input value={caseNumber} onChange={(e) => setCaseNumber(e.target.value)} placeholder="Case no. (optional)" className={inputCls} />
        </div>
        <button className={primaryBtn}>Add case</button>
      </form>}
      <div className="mb-4 max-w-3xl">
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search cases" aria-label="Search cases" className={inputCls} />
      </div>
      {error && <p role="alert" className={`mb-3 ${errorCls}`}>{error}</p>}
      {items === null ? <SkeletonRows /> : items.length === 0 ? <EmptyState icon="cases" title="No cases found." /> : (
        <ul className={listCls}>
          {items.map((c) => (
            <li key={c.id} className="flex flex-col gap-2 px-4 py-3 sm:flex-row sm:items-center sm:justify-between sm:gap-3">
              <div className="min-w-0 space-y-1">
                <p className="break-words font-semibold text-fg">{c.title}</p>
                {(c.caseNumber || c.court) && (
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-fg-soft">
                    {c.caseNumber && <CaseNo>{c.caseNumber}</CaseNo>}
                    {c.court && <Meta icon="chamber">{c.court}</Meta>}
                  </div>
                )}
                {current.chamberId && c.updatedBy && <p className="text-xs text-fg-muted">Last updated by {c.updatedBy.name} · {fmtStamp(c.updatedAt)}</p>}
              </div>
              <div className="flex gap-1">
                {can('audit:read') && <ActionButton icon="history" label="History" onClick={() => setHistory(c)} />}
                {can('case:delete') && <ActionButton icon="trash" label="Delete" tone="danger" onClick={() => setDeleting(c)} />}
              </div>
            </li>
          ))}
        </ul>
      )}
      {deleting && (
        <ConfirmDialog title="Delete this case?" confirmLabel="Delete case" onClose={() => setDeleting(null)} onConfirm={() => remove(deleting)}>
          “{deleting.title}” and all its hearings will be deleted. This cannot be undone.
        </ConfirmDialog>
      )}
      {history && <HistoryDialog path={`/cases/${history.id}/history`} subtitle={history.title} onClose={() => setHistory(null)} />}
    </div>
  );
}
