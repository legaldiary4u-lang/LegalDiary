'use client';
import type { IconName } from '@/components/Icon';
import { useWorkspace } from '@/lib/workspace';

export interface NavItem { href: string; label: string; icon: IconName; /** On the phone's tab bar; the others are under "More". */ main: boolean }

/** The pages this person can open in this diary. One list for the sidebar and the tab bar, so they cannot disagree. */
export function useNavItems(): NavItem[] {
  const { current, can } = useWorkspace();
  return [
    { href: '/', label: 'Cause list', icon: 'list', main: true },
    { href: '/calendar', label: 'Calendar', icon: 'calendar', main: true },
    { href: '/cases', label: 'Cases', icon: 'cases', main: true },
    ...(can('import:run') ? [{ href: '/import', label: 'Import', icon: 'import', main: false } as const] : []),
    { href: '/chamber', label: current.chamberId ? 'Chamber' : 'Chambers', icon: 'chamber', main: false },
    ...(can('audit:read') ? [{ href: '/activity', label: 'Activity', icon: 'activity', main: false } as const] : []),
  ];
}
