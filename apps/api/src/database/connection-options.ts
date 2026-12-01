/** Where the database lives. Async so a secrets manager or service lookup can be added here later. */
export async function getDbConnectionOptions(): Promise<{ host: string; port: number }> {
  return { host: process.env.DB_HOST ?? 'localhost', port: Number(process.env.DB_PORT ?? 3306) };
}
