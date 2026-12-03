'use client';
import { useState } from 'react';
import { Meta } from '@/components/Details';
import { CERTAINTY_LABEL, ConflictNotes } from '@/components/Conflicts';
import { focusCls, listCls, pillCls, toneCls } from '@/components/ui';
import type { ImportReport as Report, ImportRow } from '@/lib/api';
import { fmtDay, fmtSlot } from '@/lib/dates';

const OUTCOME_TONE: Record<ImportRow['outcome'], string> = { CREATE: toneCls.success, DUPLICATE: toneCls.neutral, ERROR: toneCls.danger };

const needsAttention = (r: ImportRow) => r.outcome !== 'CREATE' || r.conflicts.length > 0 || r.fileConflicts.length > 0;

/** What happens (or happened) to every row of the file. */
export function ImportReport({ report, done }: { report: Report; done: boolean }) {
  const [all, setAll] = useState(false);
  const { totals } = report;
  const attention = report.rows.filter(needsAttention);
  const rows = all ? report.rows : attention;
  const label = { CREATE: done ? 'Added' : 'Will be added', DUPLICATE: 'Skipped: duplicate', ERROR: 'Skipped: needs fixing' };

  // The other totals, each coloured only when there is something to look at.
  const tiles = [
    { label: totals.duplicate === 1 ? 'Duplicate' : 'Duplicates', value: totals.duplicate, tone: '' },
    { label: 'With problems', value: totals.error, tone: totals.error > 0 ? toneCls.danger : '' },
    { label: 'With conflicts', value: totals.withConflicts, tone: totals.withConflicts > 0 ? toneCls.warning : '' },
    { label: 'Rows', value: totals.rows, tone: '' },
  ];

  return (
    <div className="space-y-3">
      <div role="status" className="space-y-2">
        <p>
          <span className="text-lg font-semibold">{totals.create} hearing{totals.create === 1 ? '' : 's'} {done ? 'added' : 'to add'}</span>
          <span className="text-sm text-fg-soft">{` (${totals.newCases} new case${totals.newCases === 1 ? '' : 's'})`}</span>
        </p>
        <dl className="grid max-w-3xl grid-cols-2 gap-2 sm:grid-cols-4">
          {tiles.map((t) => (
            <div key={t.label} className={`rounded-lg border border-line px-3 py-2 shadow-sm ${t.tone || 'bg-surface'}`}>
              <dt className={`text-xs ${t.tone ? 'font-medium' : 'text-fg-muted'}`}>{t.label}</dt>
              <dd className="text-2xl font-semibold">{t.value}</dd>
            </div>
          ))}
        </dl>
      </div>
      <label className="flex w-fit cursor-pointer items-center gap-2 text-sm transition-colors hover:text-primary-fg pointer-coarse:min-h-11">
        <input type="checkbox" className={`accent-primary ${focusCls}`} checked={all} onChange={(e) => setAll(e.target.checked)} />
        Show every row, not only the {attention.length} to look at
      </label>
      {rows.length > 0 && (
        <ul className={listCls}>
          {rows.map((r) => (
            <li key={r.row} className="px-4 py-3 text-sm">
              <p>
                <span className="font-medium">Row {r.row}</span>
                <span className={`ml-2 ${pillCls} ${OUTCOME_TONE[r.outcome]}`}>{label[r.outcome]}</span>
                {r.note && <span className="ml-1 text-fg-muted">({r.note.toLowerCase()})</span>}
              </p>
              {/* The date is written out, so a swapped day and month can be seen. */}
              {r.title && <p className="mt-1 break-words font-semibold text-fg">{r.title}</p>}
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-fg-soft">
                {r.date && <Meta icon="calendar"><strong className="font-semibold text-fg">{fmtDay(r.date)}</strong></Meta>}
                {r.session && fmtSlot(r.session, r.time ?? null) && <Meta icon="clock"><strong className="font-semibold text-fg">{fmtSlot(r.session, r.time ?? null)}</strong></Meta>}
                {r.court && <Meta icon="chamber">{r.court}</Meta>}
                {r.lawyer && <Meta icon="user">{r.lawyer.name}</Meta>}
              </div>
              {r.errors.map((e) => <p key={e} className="text-danger">{e}</p>)}
              <ConflictNotes clashes={r.conflicts} />
              {r.fileConflicts.map((c) => (
                <p key={c.row} className="mt-1 text-warning">{CERTAINTY_LABEL[c.certainty]} with row {c.row} of this file</p>
              ))}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
