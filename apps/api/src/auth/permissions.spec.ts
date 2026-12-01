import { can, PERMISSIONS, ROLE_PERMISSIONS } from './permissions.js';

describe('permission matrix', () => {
  it('partner has everything', () => {
    for (const p of PERMISSIONS) expect(can('PARTNER', p)).toBe(true);
  });
  it('clerk can add/edit but never delete or reassign', () => {
    for (const p of ['hearing:create', 'hearing:update', 'case:create', 'hearing:read'] as const) expect(can('CLERK', p)).toBe(true);
    for (const p of ['case:delete', 'hearing:delete', 'hearing:reassign', 'audit:read', 'member:manage'] as const) expect(can('CLERK', p)).toBe(false);
  });
  it('associate cannot delete, reassign or manage members', () => {
    for (const p of ['case:delete', 'hearing:delete', 'hearing:reassign', 'member:manage', 'chamber:delete'] as const) expect(can('ASSOCIATE', p)).toBe(false);
  });
  it('personal owner has everything except chamber admin', () => {
    expect(can(null, 'case:delete')).toBe(true);
    expect(can(null, 'member:manage')).toBe(false);
  });
  it('no role grants an unknown permission', () => {
    for (const list of Object.values(ROLE_PERMISSIONS)) for (const p of list) expect(PERMISSIONS).toContain(p);
  });
});
