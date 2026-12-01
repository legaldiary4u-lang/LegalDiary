import { ROLE_LABEL, type AuditEntry, type AuditList as History, type ChamberRole } from '@/lib/api';
import { fmtDay, fmtStamp } from '@/lib/dates';

const FIELDS: Record<string, string> = {
  title: 'Title', caseNumber: 'Case no.', date: 'Date', session: 'Session', time: 'Time', court: 'Court', courtroom: 'Courtroom',
  judge: 'Judge', status: 'Status', assignedLawyerId: 'Lawyer', role: 'Role', name: 'Name', adminUserId: 'Chamber admin',
};
const PEOPLE = ['assignedLawyerId', 'adminUserId'];
const title = (s: string) => s[0] + s.slice(1).toLowerCase();

function show(field: string, value: unknown, names: Record<string, string>) {
  if (value === null || value === undefined || value === '') return 'none';
  const text = String(value);
  if (PEOPLE.includes(field)) return names[text] ?? 'Unknown';
  if (field === 'date') return fmtDay(text);
  if (field === 'role') return ROLE_LABEL[text as ChamberRole] ?? text;
  if (field === 'status' || field === 'session') return title(text);
  return text;
}

type Lookups = Pick<History, 'names' | 'cases'>;

/** One line naming what was changed. */
function headline({ entity, action, before, after, user }: AuditEntry, { names, cases }: Lookups) {
  const v = { ...before, ...after } as Record<string, string | undefined>;
  const verb = { CREATE: 'added', UPDATE: 'changed', DELETE: 'deleted', REASSIGN: 'reassigned' }[action];
  switch (entity) {
    case 'Case': return `${verb} the case “${v.title}”`;
    case 'Hearing': {
      const matter = cases[v.caseId ?? ''];
      return `${verb} the hearing${matter ? ` for “${matter}”` : ''} on ${v.date ? fmtDay(v.date) : 'an unknown date'} at ${v.court}`;
    }
    case 'Chamber': return action === 'CREATE' ? `created the chamber “${v.name}”` : 'changed the chamber';
    case 'ChamberMember': {
      const who = names[v.userId ?? ''] ?? 'a member';
      if (action === 'CREATE' && v.userId === user?.id) return `joined as ${show('role', v.role, names)}`;
      return action === 'CREATE' ? `added ${who} as ${show('role', v.role, names)}` : action === 'DELETE' ? `removed ${who}` : `changed the role of ${who}`;
    }
    case 'ChamberInvite':
      return action === 'CREATE' ? `invited ${v.email} as ${show('role', v.role, names)}`
        : after?.acceptedAt ? `accepted the invite for ${v.email}` : `revoked the invite for ${v.email}`;
  }
}

function changes({ action, before, after }: AuditEntry, names: Record<string, string>) {
  if ((action !== 'UPDATE' && action !== 'REASSIGN') || !before || !after) return [];
  return Object.entries(FIELDS)
    .filter(([field]) => field in after && (before[field] ?? null) !== (after[field] ?? null))
    .map(([field, label]) => `${label}: ${show(field, before[field], names)} → ${show(field, after[field], names)}`);
}

export function AuditList({ items, names, cases }: History) {
  return (
    <ul className="divide-y divide-stone-200 rounded-lg border border-stone-200 bg-white dark:divide-stone-800 dark:border-stone-800 dark:bg-stone-900">
      {items.map((e) => (
        <li key={e.id} className="px-4 py-3 text-sm">
          <p><span className="font-medium">{e.user?.name ?? 'Unknown'}</span> {headline(e, { names, cases })}</p>
          {changes(e, names).map((line) => <p key={line} className="text-stone-600 dark:text-stone-300">{line}</p>)}
          <p className="text-xs text-stone-500">{fmtStamp(e.createdAt)}</p>
        </li>
      ))}
    </ul>
  );
}
