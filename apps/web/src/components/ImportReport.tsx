'use client';
import { useState } from 'react';
import { CERTAINTY_LABEL, ConflictNotes } from '@/components/Conflicts';
import type { ImportReport as Report, ImportRow } from '@/lib/api';
import { fmtDay, fmtSlot } from '@/lib/dates';

const needsAttention = (r: ImportRow) => r.outcome !== 'CREATE' || r.conflicts.length > 0 || r.fileConflicts.length > 0;

/** What happens (or happened) to every row of the file. */
export function ImportReport({ report, done }: { report: Report; done: boolean }) {
  const [all, setAll] = useState(false);
  const { totals } = report;
  const attention = report.rows.filter(needsAttention);
  const rows = all ? report.rows : attention;
  const label = { CREATE: done ? 'Added' : 'Will be added', DUPLICATE: 'Skipped: duplicate', ERROR: 'Skipped: needs fixing' };

  return (
    <div className="space-y-3">
      <p role="status" className="text-sm">
        <span className="font-medium">{totals.create} hearing{totals.create === 1 ? '' : 's'} {done ? 'added' : 'to add'}</span>
        {` (${totals.newCases} new case${totals.newCases === 1 ? '' : 's'}) · ${totals.duplicate} duplicate${totals.duplicate === 1 ? '' : 's'} · ${totals.error} with problems · ${totals.withConflicts} with conflicts · ${totals.rows} rows`}
      </p>
      <label className="flex items-center gap-2 text-sm">
        <input type="checkbox" checked={all} onChange={(e) => setAll(e.target.checked)} />
        Show every row, not only the {attention.length} to look at
      </label>
      {rows.length > 0 && (
        <ul className="divide-y divide-stone-200 rounded-lg border border-stone-200 bg-white dark:divide-stone-800 dark:border-stone-800 dark:bg-stone-900">
          {rows.map((r) => (
            <li key={r.row} className="px-4 py-3 text-sm">
              <p>
                <span className="font-medium">Row {r.row}</span>
                <span className={r.outcome === 'ERROR' ? 'text-red-600' : 'text-stone-500'}> · {label[r.outcome]}{r.note && ` (${r.note.toLowerCase()})`}</span>
              </p>
              {/* The date is written out, so a swapped day and month can be seen. */}
              <p className="text-stone-600 dark:text-stone-300">
                {[r.title, r.date && fmtDay(r.date), r.court, r.session && fmtSlot(r.session, r.time ?? null), r.lawyer?.name].filter(Boolean).join(' · ')}
              </p>
              {r.errors.map((e) => <p key={e} className="text-red-600">{e}</p>)}
              <ConflictNotes clashes={r.conflicts} />
              {r.fileConflicts.map((c) => (
                <p key={c.row} className="mt-1 text-amber-800 dark:text-amber-300">{CERTAINTY_LABEL[c.certainty]} with row {c.row} of this file</p>
              ))}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
