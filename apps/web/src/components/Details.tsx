/** The building blocks of a list row, so that time, case, people and state look the same on every screen. */
import type { ReactNode } from 'react';
import { Icon, type IconName } from '@/components/Icon';
import { pillCls, toneCls } from '@/components/ui';
import { ROLE_LABEL, type ChamberRole, type Hearing } from '@/lib/api';
import { fmtSlot } from '@/lib/dates';

const TIME_TONE: Record<Hearing['status'], string> = {
  SCHEDULED: toneCls.primary, HEARD: toneCls.success, ADJOURNED: toneCls.warning, CANCELLED: toneCls.neutral,
};

/** When a hearing is: the time large, or the session where there is no time. A cancelled one is struck through. */
export function TimeBlock({ session, time, status }: Pick<Hearing, 'session' | 'time' | 'status'>) {
  const slot = fmtSlot(session, null);
  const clock = time?.slice(0, 5);
  return (
    // A line above the title on a phone; a column to its left from `sm`.
    <div className={`flex shrink-0 items-baseline gap-2 self-start rounded-lg px-3 py-1.5 sm:w-24 sm:flex-col sm:items-center sm:gap-0 sm:px-1 sm:py-2 ${TIME_TONE[status]}`}>
      <span className={`font-display font-semibold tracking-tight ${clock ? 'text-2xl' : 'text-lg'} ${status === 'CANCELLED' ? 'line-through' : ''}`}>{clock ?? (slot || 'No time')}</span>
      {clock && slot && <span className="text-xs font-medium">{slot}</span>}
    </div>
  );
}

/** One detail led by an icon. The words stay (“Room 4”), because the icon is hidden from screen readers. */
export function Meta({ icon, children }: { icon: IconName; children: ReactNode }) {
  return (
    <span className="inline-flex min-w-0 items-center gap-1.5">
      <Icon name={icon} className="size-4 text-fg-muted" />
      <span className="min-w-0 break-words">{children}</span>
    </span>
  );
}

/** A case number, set apart so it can be found and read digit by digit. */
export function CaseNo({ children }: { children: ReactNode }) {
  return <span className="inline-block max-w-full break-all rounded border border-line bg-secondary px-1.5 py-0.5 font-mono text-xs font-medium text-fg">{children}</span>;
}

/**
 * A person's initial in a circle. Decorative: the name is always written beside it. The letter is drawn by CSS, so it is not part of
 * the page's text (“Lawyer: Riya” stays one phrase when searched or copied).
 */
export function Avatar({ name, className = 'size-6 text-xs' }: { name: string; className?: string }) {
  // Array.from keeps a character outside the basic plane in one piece.
  return <span aria-hidden="true" data-initial={(Array.from(name.trim())[0] ?? '?').toUpperCase()} className={`inline-flex shrink-0 items-center justify-center rounded-full font-semibold before:content-[attr(data-initial)] ${toneCls.primary} ${className}`} />;
}

export function PersonChip({ name }: { name: string }) {
  return (
    <span className="inline-flex max-w-full items-center gap-1.5 rounded-full border border-line py-0.5 pl-0.5 pr-2.5 text-sm font-medium text-fg">
      <Avatar name={name} /><span className="min-w-0 truncate">{name}</span>
    </span>
  );
}

/** A Partner stands out; the word is always there, so colour is not the only difference. */
export function RolePill({ role }: { role: ChamberRole }) {
  return <span className={`${pillCls} ${role === 'PARTNER' ? toneCls.primary : toneCls.neutral}`}>{ROLE_LABEL[role]}</span>;
}
