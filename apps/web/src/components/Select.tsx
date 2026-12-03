import type { SelectHTMLAttributes } from 'react';
import { Icon } from '@/components/Icon';
import { chipSelectCls, controlCls } from '@/components/ui';

/**
 * The browser's own dropdown with our arrow, so its list, keyboard and phone behaviour stay native.
 * With a `tone` it is a coloured chip; without one, a form field. `wrapperClassName` sets its size in a layout.
 */
export function Select({ tone, className = '', wrapperClassName = '', children, ...rest }: SelectHTMLAttributes<HTMLSelectElement> & {
  tone?: string; wrapperClassName?: string;
}) {
  const chip = tone !== undefined;
  return (
    <span className={`relative ${chip ? 'inline-flex' : 'block'} ${wrapperClassName}`}>
      <select {...rest} className={`peer w-full appearance-none truncate ${chip ? `rounded-full py-1.5 pl-3 pr-8 ${chipSelectCls} ${tone}` : `py-2 pl-3 pr-9 ${controlCls}`} ${className}`}>
        {children}
      </select>
      {/* A chip that cannot be changed is only a label, so it loses its arrow. */}
      <span aria-hidden="true" className={`pointer-events-none absolute top-1/2 flex -translate-y-1/2 ${chip ? `right-2.5 peer-disabled:hidden ${tone}` : 'right-3 text-fg-muted peer-disabled:opacity-60'}`}>
        <Icon name="chevronDown" className="size-4" />
      </span>
    </span>
  );
}
