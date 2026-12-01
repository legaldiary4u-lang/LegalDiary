'use client';
import { useCallback, useEffect, useState } from 'react';
import { HistoryDialog } from '@/components/HistoryDialog';
import type { Case } from '@/lib/api';
import { fmtStamp } from '@/lib/dates';
import { useDiary } from '@/lib/diary';
import { useApi, useWorkspace } from '@/lib/workspace';

const inputCls = 'rounded-md border border-stone-300 bg-white px-3 py-2 text-sm dark:border-stone-700 dark:bg-stone-900';

export function CaseDirectory() {
  const { version, bump } = useDiary();
  const api = useApi();
  const { current, can } = useWorkspace();
  const [history, setHistory] = useState<Case | null>(null);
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
    if (!confirm(`Delete “${c.title}” and all its hearings? This cannot be undone.`)) return;
    try { await api(`/cases/${c.id}`, { method: 'DELETE' }); bump(); } catch (err) { setError((err as Error).message); }
  }

  return (
    <div>
      <h1 className="mb-4 text-xl font-semibold">Case directory</h1>
      {can('case:create') && <form onSubmit={add} className="mb-4 flex flex-wrap gap-2">
        <input required value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Case title (e.g. Sharma v. State)" className={`${inputCls} min-w-64 flex-1`} />
        <input value={caseNumber} onChange={(e) => setCaseNumber(e.target.value)} placeholder="Case no. (optional)" className={inputCls} />
        <button className="rounded-md bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700">Add case</button>
      </form>}
      <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search cases" aria-label="Search cases" className={`${inputCls} mb-4 w-full`} />
      {error && <p role="alert" className="mb-3 text-sm text-red-600">{error}</p>}
      {items === null ? <p className="text-sm text-stone-500">Loading…</p> : items.length === 0 ? <p className="text-sm text-stone-500">No cases found.</p> : (
        <ul className="divide-y divide-stone-200 rounded-lg border border-stone-200 bg-white dark:divide-stone-800 dark:border-stone-800 dark:bg-stone-900">
          {items.map((c) => (
            <li key={c.id} className="flex items-center justify-between gap-3 px-4 py-3">
              <div>
                <p className="font-medium">{c.title}</p>
                <p className="text-sm text-stone-500">{[c.caseNumber, c.court].filter(Boolean).join(' · ')}</p>
                {current.chamberId && c.updatedBy && <p className="text-xs text-stone-500">Last updated by {c.updatedBy.name} · {fmtStamp(c.updatedAt)}</p>}
              </div>
              <div className="flex gap-3">
                {can('audit:read') && <button onClick={() => setHistory(c)} className="text-sm text-stone-500 hover:text-indigo-600">History</button>}
                {can('case:delete') && <button onClick={() => remove(c)} className="text-sm text-stone-500 hover:text-red-600">Delete</button>}
              </div>
            </li>
          ))}
        </ul>
      )}
      {history && <HistoryDialog path={`/cases/${history.id}/history`} subtitle={history.title} onClose={() => setHistory(null)} />}
    </div>
  );
}
