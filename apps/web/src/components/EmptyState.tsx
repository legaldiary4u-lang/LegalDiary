import type { ReactNode } from 'react';
import { Icon, type IconName } from '@/components/Icon';
import { toneCls } from '@/components/ui';

/** What a list shows when it has nothing in it: an icon, one line, and an action where the role allows one. */
export function EmptyState({ icon = 'inbox', title, children }: { icon?: IconName; title: string; children?: ReactNode }) {
  return (
    <div className="animate-fade flex flex-col items-center rounded-lg border border-dashed border-line-control p-8 text-center">
      <span className={`mb-3 flex size-12 items-center justify-center rounded-full ${toneCls.primary}`}><Icon name={icon} className="size-6" /></span>
      <p className="text-fg-soft">{title}</p>
      {children && <div className="mt-3">{children}</div>}
    </div>
  );
}
