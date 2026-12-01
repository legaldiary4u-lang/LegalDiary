export interface ErrorSummary {
  status: 500 | 503;
  clientMessage: string;
  logMessage: string;
}

const DB_UNREACHABLE = /ECONNREFUSED|ETIMEDOUT|ENOTFOUND|PROTOCOL_CONNECTION_LOST|ER_ACCESS_DENIED_ERROR|ER_BAD_DB_ERROR/;

/**
 * One readable line per failure. Database errors carry the SQL, its parameters and often row values
 * (case details, client names), so only their error code is ever logged.
 */
export function describeError(error: unknown): ErrorSummary {
  if (!(error instanceof Error)) return { status: 500, clientMessage: 'Internal server error', logMessage: 'Unknown error' };

  const { code } = error as { code?: unknown };
  const codeText = typeof code === 'string' ? code : '';

  if (DB_UNREACHABLE.test(`${codeText} ${error.message}`)) {
    return {
      status: 503,
      clientMessage: 'Service temporarily unavailable',
      logMessage: 'Database unreachable. Check that MySQL is running on DB_PORT and that the DB_* settings in apps/api/.env are correct.',
    };
  }

  const location = /\/(src\/[^\s():]+:\d+)/.exec(error.stack ?? '')?.[1];
  const detail = error.name === 'QueryFailedError' ? 'query failed' : error.message;
  return {
    status: 500,
    clientMessage: 'Internal server error',
    logMessage: `${error.name}${codeText ? ` ${codeText}` : ''}: ${detail}${location ? ` (at ${location})` : ''}`,
  };
}
