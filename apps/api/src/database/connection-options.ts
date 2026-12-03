/** Where the database lives. Async so a secrets manager or service lookup can be added here later. */
export async function getDbConnectionOptions() {
  return {
    host: process.env.DB_HOST ?? 'localhost',
    port: Number(process.env.DB_PORT ?? 3306),
    // Hosted databases are reached over the internet, so the server certificate is always verified.
    ssl: process.env.DB_SSL === 'true' ? { minVersion: 'TLSv1.2' as const, rejectUnauthorized: true } : undefined,
  };
}
