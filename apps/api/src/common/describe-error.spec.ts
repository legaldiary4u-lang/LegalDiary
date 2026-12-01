import { describeError } from './describe-error.js';

const dbError = (message: string, code: string) => Object.assign(new Error(message), { name: 'QueryFailedError', code });

describe('describeError', () => {
  it('reports an unreachable database as 503 with a hint', () => {
    const r = describeError(Object.assign(new Error(''), { name: 'AggregateError', code: 'ECONNREFUSED' }));
    expect(r.status).toBe(503);
    expect(r.logMessage).toContain('Database unreachable');
  });

  it('logs only the code of a query error, never row values', () => {
    const r = describeError(dbError("Duplicate entry 'Secret Client vs State' for key 'Case.title'", 'ER_DUP_ENTRY'));
    expect(r.logMessage).toContain('QueryFailedError ER_DUP_ENTRY');
    expect(r.logMessage).not.toContain('Secret Client');
  });

  it('handles non-Error values', () => {
    expect(describeError('boom')).toMatchObject({ status: 500, logMessage: 'Unknown error' });
  });
});
