import { Avatar } from '@/components/Details';
import { listCls } from '@/components/ui';
import { ROLE_LABEL, type AuditEntry, type AuditList as History, type ChamberRole } from '@/lib/api';
import { fmtDay, fmtStamp, relativeTime } from '@/lib/dates';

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

/** The thing a line is about, made to stand out. */
const key = (text: string | undefined) => <strong className="font-semibold text-fg">{text}</strong>;

/** One line naming what was changed. */
function headline({ entity, action, before, after, user }: AuditEntry, { names, cases }: Lookups) {
  const v = { ...before, ...after } as Record<string, string | undefined>;
  const verb = { CREATE: 'added', UPDATE: 'changed', DELETE: 'deleted', REASSIGN: 'reassigned' }[action];
  switch (entity) {
    case 'Case': return <>{verb} the case “{key(v.title)}”</>;
    case 'Hearing': {
      const matter = cases[v.caseId ?? ''];
      return <>{verb} the hearing{matter && <> for “{key(matter)}”</>} on {key(v.date ? fmtDay(v.date) : 'an unknown date')} at {v.court}</>;
    }
    case 'Chamber': return action === 'CREATE' ? <>created the chamber “{key(v.name)}”</> : 'changed the chamber';
    case 'ChamberMember': {
      const who = names[v.userId ?? ''] ?? 'a member';
      const role = key(show('role', v.role, names));
      if (action === 'CREATE' && v.userId === user?.id) return <>joined as {role}</>;
      return action === 'CREATE' ? <>added {key(who)} as {role}</> : action === 'DELETE' ? <>removed {key(who)}</> : <>changed the role of {key(who)}</>;
    }
    case 'ChamberInvite':
      return action === 'CREATE' ? <>invited {key(v.email)} as {key(show('role', v.role, names))}</>
        : after?.acceptedAt ? <>accepted the invite for {key(v.email)}</> : <>revoked the invite for {key(v.email)}</>;
  }
}

function changes({ action, before, after }: AuditEntry, names: Record<string, string>) {
  if ((action !== 'UPDATE' && action !== 'REASSIGN') || !before || !after) return [];
  return Object.entries(FIELDS)
    .filter(([field]) => field in after && (before[field] ?? null) !== (after[field] ?? null))
    .map(([field, label]) => ({ label, from: show(field, before[field], names), to: show(field, after[field], names) }));
}

export function AuditList({ items, names, cases }: History) {
  return (
    <ul className={listCls}>
      {items.map((e) => (
        <li key={e.id} className="flex gap-3 px-4 py-3 text-sm">
          <Avatar name={e.user?.name ?? 'Unknown'} className="mt-0.5 size-8 text-sm" />
          <div className="min-w-0 space-y-1 break-words">
            <p className="text-fg-soft">{key(e.user?.name ?? 'Unknown')} {headline(e, { names, cases })}</p>
            {changes(e, names).map((c) => <p key={c.label} className="text-fg-muted">{c.label}: {c.from} → {key(c.to)}</p>)}
            {/* Recent entries say how long ago; the exact stamp is on hover. */}
            <p className="text-xs text-fg-muted"><time dateTime={e.createdAt} title={fmtStamp(e.createdAt)}>{relativeTime(e.createdAt)}</time></p>
          </div>
        </li>
      ))}
    </ul>
  );
}
