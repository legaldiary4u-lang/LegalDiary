import type { ChamberRole } from '../database/enums.js';

export const PERMISSIONS = [
  'case:create', 'case:read', 'case:update', 'case:delete',
  'hearing:create', 'hearing:read', 'hearing:update', 'hearing:delete', 'hearing:reassign',
  'audit:read', 'member:manage', 'chamber:delete',
] as const;
export type Permission = (typeof PERMISSIONS)[number];

// Single source of truth for the chamber role matrix.
export const ROLE_PERMISSIONS: Record<ChamberRole, readonly Permission[]> = {
  PARTNER: PERMISSIONS,
  ASSOCIATE: [
    'case:create', 'case:read', 'case:update',
    'hearing:create', 'hearing:read', 'hearing:update',
  ],
  // Clerks log and edit dates; they can never delete or reassign.
  CLERK: [
    'case:create', 'case:read', 'case:update',
    'hearing:create', 'hearing:read', 'hearing:update',
  ],
};

// Owner of a personal workspace has every permission except chamber-only ones.
export const PERSONAL_PERMISSIONS: readonly Permission[] = PERMISSIONS.filter(
  (p) => p !== 'member:manage' && p !== 'chamber:delete',
);

export function can(role: ChamberRole | null, permission: Permission): boolean {
  const list = role === null ? PERSONAL_PERMISSIONS : ROLE_PERMISSIONS[role];
  return list.includes(permission);
}
