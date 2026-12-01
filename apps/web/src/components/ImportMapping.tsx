'use client';
import { inputCls } from '@/components/Modal';
import type { ImportField, ImportInspection, ImportMapping as Mapping } from '@/lib/api';

const FIELDS: { field: ImportField; label: string; required?: boolean; chamberOnly?: boolean }[] = [
  { field: 'title', label: 'Case title', required: true },
  { field: 'date', label: 'Date', required: true },
  { field: 'court', label: 'Court', required: true },
  { field: 'caseNumber', label: 'Case number' },
  { field: 'courtroom', label: 'Courtroom' },
  { field: 'judge', label: 'Judge' },
  { field: 'session', label: 'Session' },
  { field: 'time', label: 'Time' },
  { field: 'status', label: 'Status' },
  { field: 'lawyerEmail', label: 'Lawyer email', chamberOnly: true },
];

/** Which column of the file holds each field, with the first rows to check the choice against. */
export function ImportMapping({ file, mapping, chamber, onChange }: {
  file: ImportInspection; mapping: Mapping; chamber: boolean; onChange(mapping: Mapping): void;
}) {
  const name = (i: number) => file.headers[i] || `Column ${i + 1}`;
  const choose = (field: ImportField, value: string) => {
    const next = { ...mapping };
    delete next[field];
    if (value !== '') {
      // A column holds one field only.
      for (const other of Object.keys(next) as ImportField[]) if (next[other] === Number(value)) delete next[other];
      next[field] = Number(value);
    }
    onChange(next);
  };
  return (
    <>
      <div className="grid gap-3 sm:grid-cols-2">
        {FIELDS.filter((f) => chamber || !f.chamberOnly).map(({ field, label, required }) => (
          <label key={field} className="text-sm">{label}{required && ' (required)'}
            <select className={inputCls} value={mapping[field] ?? ''} onChange={(e) => choose(field, e.target.value)}>
              <option value="">Not in the file</option>
              {file.headers.map((_, i) => <option key={i} value={i}>{name(i)}</option>)}
            </select>
          </label>
        ))}
      </div>
      <div className="overflow-x-auto rounded-lg border border-stone-200 dark:border-stone-800">
        <table className="w-full text-left text-sm">
          <caption className="px-3 py-2 text-left text-xs text-stone-500">First {file.sample.length} of {file.rowCount} rows</caption>
          <thead><tr>{file.headers.map((_, i) => <th key={i} className="whitespace-nowrap px-3 py-2 font-medium">{name(i)}</th>)}</tr></thead>
          <tbody>
            {file.sample.map((r) => (
              <tr key={r.row} className="border-t border-stone-200 dark:border-stone-800">
                {r.cells.map((c, i) => <td key={i} className="max-w-60 truncate px-3 py-2">{c}</td>)}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}
