import type { ChamberRole } from '../database/enums.js';
import { can, canBeAssigned, PERMISSIONS, ROLE_PERMISSIONS, type Permission } from './permissions.js';

// The expected matrix, written out by hand so that a change to permissions.ts has to be repeated here on purpose.
// Columns: Partner, Associate, Clerk, personal owner.
const EXPECTED: Record<Permission, [boolean, boolean, boolean, boolean]> = {
  'case:create':       [true, true,  true,  true],
  'case:read':         [true, true,  true,  true],
  'case:update':       [true, true,  true,  true],
  'case:delete':       [true, false, false, true],
  'hearing:create':    [true, true,  true,  true],
  'hearing:read':      [true, true,  true,  true],
  'hearing:update':    [true, true,  true,  true],
  'hearing:delete':    [true, false, false, true],
  'hearing:assign':    [true, true,  true,  true],
  'hearing:reassign':  [true, false, false, true],
  'hearing:duplicate': [true, true,  false, true],
  'import:run':        [true, false, false, true],
  'audit:read':        [true, false, false, true],
  'member:read':       [true, true,  true,  false],
  'member:manage':     [true, false, false, false],
  'chamber:update':    [true, false, false, false],
  'chamber:delete':    [true, false, false, false],
};
const ROLES: (ChamberRole | null)[] = ['PARTNER', 'ASSOCIATE', 'CLERK', null];

describe('permission matrix', () => {
  it('lists every permission', () => {
    expect(Object.keys(EXPECTED).sort()).toEqual([...PERMISSIONS].sort());
  });

  describe.each(ROLES.map((role, column) => ({ role, column, label: role ?? 'personal owner' })))('$label', ({ role, column }) => {
    it.each(PERMISSIONS)('%s', (permission) => {
      expect(can(role, permission)).toBe(EXPECTED[permission][column]);
    });
  });

  it('no role grants an unknown permission', () => {
    for (const list of Object.values(ROLE_PERMISSIONS)) for (const p of list) expect(PERMISSIONS).toContain(p);
  });

  it('only partners and associates can be the assigned lawyer', () => {
    expect([canBeAssigned('PARTNER'), canBeAssigned('ASSOCIATE'), canBeAssigned('CLERK')]).toEqual([true, true, false]);
  });
});
