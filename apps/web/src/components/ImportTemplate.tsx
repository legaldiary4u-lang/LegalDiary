'use client';
import { FIELDS } from '@/components/ImportMapping';
import { headingCls, secondaryBtn, surfaceCls } from '@/components/ui';
import type { ImportField } from '@/lib/api';

/** What each column accepts, as the API checks it, and two example values. */
const GUIDE: Record<ImportField, { accepts: string; examples: [string, string] }> = {
  title: { accepts: 'Text, up to 191 characters', examples: ['Sharma v. State', 'Mehta v. Mehta'] },
  date: { accepts: 'DD/MM/YYYY, with a four-digit year (another form can be chosen after upload)', examples: ['15/01/2027', '22/01/2027'] },
  court: { accepts: 'Text, up to 191 characters', examples: ['Delhi High Court', 'Saket District Court'] },
  caseNumber: { accepts: 'Text, up to 100 characters', examples: ['CRL 123/2026', ''] },
  courtroom: { accepts: 'Text, up to 100 characters', examples: ['12', ''] },
  judge: { accepts: 'Text, up to 191 characters', examples: ['A. K. Rao', ''] },
  session: { accepts: 'Morning, Afternoon or Any (the default)', examples: ['Morning', ''] },
  time: { accepts: 'Such as 14:30 or 2:30 PM', examples: ['10:30', ''] },
  status: { accepts: 'Scheduled (the default), Heard, Adjourned or Cancelled', examples: ['Scheduled', ''] },
  lawyerEmail: { accepts: 'A Partner or Associate of this chamber. If blank, the lawyer you choose after upload', examples: ['colleague@example.com', ''] },
};

/** Shows what a file should look like and offers an empty one to fill in. The examples are never part of the download. */
export function ImportTemplate({ chamber }: { chamber: boolean }) {
  const fields = FIELDS.filter((f) => chamber || !f.chamberOnly);

  function download() {
    // The labels are names the API matches to fields by itself, and none holds a comma.
    const url = URL.createObjectURL(new Blob([`${fields.map((f) => f.label).join(',')}\r\n`], { type: 'text/csv;charset=utf-8' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = 'hearing-import-template.csv';
    link.click();
    URL.revokeObjectURL(url);
  }

  return (
    <section aria-labelledby="import-template" className={`max-w-3xl space-y-3 p-4 ${surfaceCls}`}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 flex-1 basis-60">
          <h2 id="import-template" className={`text-lg ${headingCls}`}>Prepare your file</h2>
          <p className="text-sm text-fg-muted">Download the template, add one hearing per row below the headings, save it, then upload it here.</p>
        </div>
        <button type="button" onClick={download} className={secondaryBtn}>Download template</button>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full text-left text-sm">
          <thead>
            <tr className="border-b border-line">
              <th scope="col" className="py-2 pr-3 font-medium">Column</th>
              <th scope="col" className="py-2 pr-3 font-medium">What to enter</th>
              <th scope="col" className="hidden py-2 pr-3 font-medium sm:table-cell">Example 1</th>
              <th scope="col" className="hidden py-2 font-medium sm:table-cell">Example 2</th>
            </tr>
          </thead>
          <tbody>
            {fields.map(({ field, label, required }) => (
              <tr key={field} className="border-b border-line align-top last:border-0">
                <th scope="row" className="whitespace-nowrap py-2 pr-3 font-medium">
                  {label}{required && <span className="block text-xs font-normal text-fg-muted">Required</span>}
                </th>
                <td className="py-2 text-fg-soft sm:min-w-52 sm:pr-3">
                  {GUIDE[field].accepts}
                  {/* A phone has no room for the example columns, so the first example goes here. */}
                  <span className="block break-all text-fg-muted sm:hidden">Example: {GUIDE[field].examples[0]}</span>
                </td>
                {GUIDE[field].examples.map((example, i) => <td key={i} className="hidden whitespace-nowrap py-2 pr-3 last:pr-0 sm:table-cell">{example || '—'}</td>)}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
