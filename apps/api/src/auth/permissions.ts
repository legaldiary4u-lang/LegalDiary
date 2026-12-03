import type { ChamberRole } from '../database/enums.js';

export const PERMISSIONS = [
  'case:create', 'case:read', 'case:update', 'case:delete',
  'hearing:create', 'hearing:read', 'hearing:update', 'hearing:delete',
  // assign: choose the lawyer on a new hearing. reassign: change it afterwards.
  'hearing:assign', 'hearing:reassign',
  // Copy a hearing out of this workspace into another one.
  'hearing:duplicate',
  // Add cases and hearings in bulk from a file. A wrong import can only be undone by deleting.
  'import:run',
  'audit:read', 'member:read', 'member:manage', 'chamber:update', 'chamber:delete',
] as const;
export type Permission = (typeof PERMISSIONS)[number];

// Single source of truth for the chamber role matrix.
export const ROLE_PERMISSIONS: Record<ChamberRole, readonly Permission[]> = {
  PARTNER: PERMISSIONS,
  ASSOCIATE: [
    'case:create', 'case:read', 'case:update',
    'hearing:create', 'hearing:read', 'hearing:update', 'hearing:assign', 'hearing:duplicate',
    'member:read',
  ],
  // Clerks log and edit dates; they can never delete, reassign or copy chamber matters out.
  CLERK: [
    'case:create', 'case:read', 'case:update',
    'hearing:create', 'hearing:read', 'hearing:update', 'hearing:assign',
    'member:read',
  ],
};

/** Roles that may be the assigned lawyer of a chamber hearing. */
const ASSIGNABLE_ROLES: readonly ChamberRole[] = ['PARTNER', 'ASSOCIATE'];
export const canBeAssigned = (role: ChamberRole) => ASSIGNABLE_ROLES.includes(role);

// Owner of a personal workspace has every permission except chamber-only ones.
const CHAMBER_ONLY: readonly Permission[] = ['member:read', 'member:manage', 'chamber:update', 'chamber:delete'];
export const PERSONAL_PERMISSIONS: readonly Permission[] = PERMISSIONS.filter((p) => !CHAMBER_ONLY.includes(p));

/** A null role means the owner of a personal workspace. */
export const permissionsFor = (role: ChamberRole | null): readonly Permission[] =>
  role === null ? PERSONAL_PERMISSIONS : ROLE_PERMISSIONS[role];

export const can = (role: ChamberRole | null, permission: Permission): boolean => permissionsFor(role).includes(permission);
