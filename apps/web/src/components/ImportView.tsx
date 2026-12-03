'use client';
import Link from 'next/link';
import { useState } from 'react';
import { AssigneeSelect } from '@/components/AssigneeSelect';
import { ImportMapping } from '@/components/ImportMapping';
import { ImportReport } from '@/components/ImportReport';
import { ImportTemplate } from '@/components/ImportTemplate';
import { Select } from '@/components/Select';
import { errorCls, headingCls, primaryBtn, quietBtn } from '@/components/ui';
import type { ImportInspection, ImportMapping as Mapping, ImportReport as Report } from '@/lib/api';
import { useDiary } from '@/lib/diary';
import { useMembers } from '@/lib/members';
import { useApi, useWorkspace } from '@/lib/workspace';

const DATE_FORMATS = ['DD/MM/YYYY', 'MM/DD/YYYY', 'YYYY-MM-DD'] as const;

export function ImportView() {
  const api = useApi();
  const { current, can } = useWorkspace();
  const { bump } = useDiary();
  const { members } = useMembers();
  const [file, setFile] = useState<{ blob: File; inspection: ImportInspection } | null>(null);
  const [mapping, setMapping] = useState<Mapping>({});
  const [dateFormat, setDateFormat] = useState<(typeof DATE_FORMATS)[number]>('DD/MM/YYYY');
  const [lawyer, setLawyer] = useState('');
  const [report, setReport] = useState<{ result: Report; done: boolean } | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState('');
  const [over, setOver] = useState(false);

  if (!can('import:run')) return <p className="text-sm text-fg-muted">Only a Partner can import into this chamber.</p>;

  /** Runs one step at a time, showing what it says if it fails. */
  async function step(label: string, task: () => Promise<void>) {
    if (busy) return;
    setBusy(label); setError('');
    try { await task(); }
    catch (e) { setError((e as Error).message); }
    finally { setBusy(''); }
  }

  /** The file travels with every step: the server keeps nothing between them. */
  const send = <T,>(path: string, blob: File, fields: Record<string, string> = {}) => {
    const form = new FormData();
    for (const [key, value] of Object.entries(fields)) form.append(key, value);
    form.append('file', blob);
    return api<T>(`/imports/${path}`, { method: 'POST', body: form });
  };
  const choices = () => ({ mapping: JSON.stringify(mapping), dateFormat, ...(current.chamberId && lawyer ? { defaultLawyerId: lawyer } : {}) });

  const open = (blob: File | undefined) => blob && step('Reading the file…', async () => {
    setFile(null); setReport(null);
    const inspection = await send<ImportInspection>('inspect', blob);
    const suggested = { ...inspection.suggestedMapping };
    if (!current.chamberId) delete suggested.lawyerEmail;
    setMapping(suggested);
    setFile({ blob, inspection });
  });
  const check = () => file && step('Checking every row…', async () => {
    setReport({ result: await send<Report>('dry-run', file.blob, choices()), done: false });
  });
  const commit = () => file && report && step('Importing…', async () => {
    const result = await send<Report>('commit', file.blob, { ...choices(), token: report.result.token });
    setReport({ result, done: true });
    bump();
  });
  /** A report describes particular choices, so changing any of them discards it. */
  const change = <T,>(set: (value: T) => void) => (value: T) => { set(value); setReport(null); setError(''); };

  const ready = mapping.title !== undefined && mapping.date !== undefined && mapping.court !== undefined;

  return (
    <div className="space-y-5">
      <div>
        <h1 className={`text-xl ${headingCls}`}>Import hearings</h1>
        <p className="text-sm text-fg-muted">Into <span className="font-medium">{current.label}</span>. One hearing per row, from a .csv or .xlsx file (first sheet), up to 1,000 rows and 2 MB.</p>
      </div>

      {!file && <ImportTemplate chamber={Boolean(current.chamberId)} />}

      <label
        onDragOver={(e) => { e.preventDefault(); setOver(true); }}
        onDragLeave={() => setOver(false)}
        onDrop={(e) => { e.preventDefault(); setOver(false); void open(e.dataTransfer.files[0]); }}
        className={`block max-w-3xl cursor-pointer rounded-lg border-2 border-dashed p-8 text-center text-sm transition-colors has-focus-visible:ring-2 has-focus-visible:ring-focus has-focus-visible:ring-offset-2 has-focus-visible:ring-offset-canvas ${over ? 'border-focus bg-primary-soft' : 'border-line-control bg-surface hover:border-focus hover:bg-primary-soft'}`}>
        <span className="block font-medium">{file ? file.blob.name : 'Drop a file here, or choose one'}</span>
        {file && <span className="mt-1 block text-fg-soft">Drop or choose another to replace it</span>}
        {/* Cleared after each choice, so the same file can be chosen again once corrected. */}
        <input type="file" accept=".csv,.xlsx" className="sr-only" disabled={busy !== ''}
          onChange={(e) => { void open(e.target.files?.[0]); e.target.value = ''; }} />
      </label>

      {busy && <p role="status" className="text-sm text-fg-muted">{busy}</p>}
      {error && <p role="alert" className={errorCls}>{error}</p>}

      {file && !report?.done && (
        // min-w-0: a fieldset is otherwise as wide as its widest content, pushing a narrow page sideways.
        <fieldset disabled={busy !== ''} className="min-w-0 space-y-4">
          <legend className="mb-3 font-medium">Match the columns</legend>
          <ImportMapping file={file.inspection} mapping={mapping} chamber={Boolean(current.chamberId)} onChange={change(setMapping)} />
          <div className="grid max-w-3xl gap-3 sm:grid-cols-2">
            <label className="text-sm">Dates are written as
              <Select value={dateFormat} onChange={(e) => change(setDateFormat)(e.target.value as typeof dateFormat)}>
                {DATE_FORMATS.map((f) => <option key={f}>{f}</option>)}
              </Select>
            </label>
            {current.chamberId && <AssigneeSelect label="Lawyer for rows that name none" members={members} value={lawyer} onChange={change(setLawyer)} />}
          </div>
          <button type="button" onClick={check} disabled={!ready} className={primaryBtn}>Check file</button>
          <span className="ml-3 text-sm text-fg-muted">Nothing is saved yet.</span>
        </fieldset>
      )}

      {report && <ImportReport report={report.result} done={report.done} />}

      {report && !report.done && (
        <button type="button" onClick={commit} disabled={busy !== '' || report.result.totals.create === 0} className={primaryBtn}>
          Import {report.result.totals.create} hearing{report.result.totals.create === 1 ? '' : 's'}
        </button>
      )}
      {report?.done && (
        <div className="flex gap-2">
          <Link href="/" className={primaryBtn}>Go to the cause list</Link>
          <button type="button" onClick={() => { setFile(null); setReport(null); }} className={quietBtn}>Import another file</button>
        </div>
      )}
    </div>
  );
}
