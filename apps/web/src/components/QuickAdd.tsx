'use client';
import { useEffect, useRef, useState } from 'react';
import { api, type Case, type Hearing } from '@/lib/api';
import { useDiary } from '@/lib/diary';

const inputCls = 'w-full rounded-md border border-stone-300 bg-white px-3 py-2 text-sm text-stone-900 focus:border-indigo-600 focus:outline-none focus:ring-1 focus:ring-indigo-600 dark:border-stone-700 dark:bg-stone-900 dark:text-stone-100';
const LAST_COURT = 'diary.lastCourt';

export function QuickAdd() {
  const { quickAddOpen, setQuickAddOpen } = useDiary();
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement;
      if (e.key === 'n' && !e.metaKey && !e.ctrlKey && !quickAddOpen && !['INPUT', 'TEXTAREA', 'SELECT'].includes(el.tagName)) {
        e.preventDefault(); setQuickAddOpen(true);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [quickAddOpen, setQuickAddOpen]);
  // Mounted fresh on every open, so form state resets without effects.
  return quickAddOpen ? <QuickAddForm /> : null;
}

function readLastCourt() {
  try { return localStorage.getItem(LAST_COURT) ?? ''; } catch { return ''; }
}

function QuickAddForm() {
  const { date, setQuickAddOpen, bump, setDate } = useDiary();
  const [hearingDate, setHearingDate] = useState(date);
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<Case[]>([]);
  const [picked, setPicked] = useState<Case | null>(null);
  const [court, setCourt] = useState(readLastCourt);
  const [courtroom, setCourtroom] = useState('');
  const [judge, setJudge] = useState('');
  const [session, setSession] = useState<Hearing['session']>('UNSPECIFIED');
  const [time, setTime] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const searchRef = useRef<HTMLInputElement>(null);

  useEffect(() => { searchRef.current?.focus(); }, []);

  useEffect(() => {
    if (picked) return;
    const t = setTimeout(() => {
      api<Case[]>(`/cases?q=${encodeURIComponent(query.trim())}`).then(setResults).catch(() => setResults([]));
    }, 150);
    return () => clearTimeout(t);
  }, [query, picked]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setQuickAddOpen(false); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [setQuickAddOpen]);

  const pick = (c: Case) => { setPicked(c); setQuery(c.title); if (c.court && !court) setCourt(c.court); };

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    if (!picked && !query.trim()) return setError('Choose or type a case');
    if (!court.trim()) return setError('Court is required');
    setSaving(true);
    try {
      const c = picked ?? (await api<Case>('/cases', { method: 'POST', body: { title: query.trim(), court: court.trim() } }));
      await api('/hearings', { method: 'POST', body: {
        caseId: c.id, date: hearingDate, court: court.trim(), session,
        ...(time ? { time } : {}), ...(courtroom.trim() ? { courtroom: courtroom.trim() } : {}), ...(judge.trim() ? { judge: judge.trim() } : {}),
      } });
      try { localStorage.setItem(LAST_COURT, court.trim()); } catch { /* ignore */ }
      setDate(hearingDate); bump(); setQuickAddOpen(false);
    } catch (err) { setError(err instanceof Error ? err.message : 'Failed to save'); }
    finally { setSaving(false); }
  }

  const exact = results.some((r) => r.title.toLowerCase() === query.trim().toLowerCase());

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center bg-black/40 p-4 pt-[10vh]" onMouseDown={(e) => e.target === e.currentTarget && setQuickAddOpen(false)}>
      <form onSubmit={save} role="dialog" aria-label="Add hearing date" className="w-full max-w-lg space-y-4 rounded-xl bg-white p-5 shadow-xl dark:bg-stone-950">
        <h2 className="text-lg font-semibold">Add hearing date</h2>
        <div className="grid grid-cols-2 gap-3">
          <label className="col-span-2 text-sm">Case
            <div className="relative">
              <input ref={searchRef} className={inputCls} value={query} autoComplete="off" placeholder="Search or type a new case name"
                onChange={(e) => { setQuery(e.target.value); setPicked(null); }} />
              {!picked && query.trim() !== '' && (
                <ul className="absolute z-10 mt-1 max-h-48 w-full overflow-auto rounded-md border border-stone-200 bg-white shadow dark:border-stone-700 dark:bg-stone-900">
                  {results.map((r) => (
                    <li key={r.id}><button type="button" onClick={() => pick(r)} className="block w-full px-3 py-2 text-left text-sm hover:bg-indigo-50 dark:hover:bg-stone-800">
                      {r.title}{r.caseNumber && <span className="ml-2 text-stone-500">{r.caseNumber}</span>}</button></li>
                  ))}
                  {!exact && <li className="px-3 py-2 text-sm text-stone-500">Saving will create new case “{query.trim()}”</li>}
                </ul>
              )}
            </div>
          </label>
          <label className="text-sm">Date<input type="date" required className={inputCls} value={hearingDate} onChange={(e) => setHearingDate(e.target.value)} /></label>
          <label className="text-sm">Court<input required className={inputCls} value={court} onChange={(e) => setCourt(e.target.value)} placeholder="e.g. Delhi High Court" /></label>
          <label className="text-sm">Session
            <select className={inputCls} value={session} onChange={(e) => setSession(e.target.value as Hearing['session'])}>
              <option value="UNSPECIFIED">Any</option><option value="MORNING">Morning</option><option value="AFTERNOON">Afternoon</option>
            </select></label>
          <label className="text-sm">Time (optional)<input type="time" className={inputCls} value={time} onChange={(e) => setTime(e.target.value)} /></label>
          <label className="text-sm">Courtroom<input className={inputCls} value={courtroom} onChange={(e) => setCourtroom(e.target.value)} /></label>
          <label className="text-sm">Judge<input className={inputCls} value={judge} onChange={(e) => setJudge(e.target.value)} /></label>
        </div>
        {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
        <div className="flex justify-end gap-2">
          <button type="button" onClick={() => setQuickAddOpen(false)} className="rounded-md px-4 py-2 text-sm text-stone-600 hover:bg-stone-100 dark:text-stone-300 dark:hover:bg-stone-800">Cancel</button>
          <button disabled={saving} className="rounded-md bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700 disabled:opacity-60">{saving ? 'Saving…' : 'Save'}</button>
        </div>
      </form>
    </div>
  );
}
