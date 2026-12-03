import type { ButtonHTMLAttributes } from 'react';
import { Icon, type IconName } from '@/components/Icon';
import { actionBtn, actionTone, tooltipCls } from '@/components/ui';

/**
 * An action beside a list row, shown as an icon. The label is the button's name for screen readers, appears as a tooltip for a mouse,
 * and is written beside the icon on a touch screen.
 */
export function ActionButton({ icon, label, tone = 'normal', className = '', ...rest }: {
  icon: IconName; label: string; tone?: keyof typeof actionTone;
} & Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'children' | 'aria-label'>) {
  return (
    <button type="button" className={`${actionBtn} ${actionTone[tone]} ${className}`} {...rest}>
      <Icon name={icon} className="size-5" />
      <span className="sr-only pointer-coarse:not-sr-only">{label}</span>
      <span aria-hidden="true" className={tooltipCls}>{label}</span>
    </button>
  );
}
