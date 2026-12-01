import { setTimeout as sleep } from 'node:timers/promises';
import { DataSource, type DataSourceOptions } from 'typeorm';
import { describeError } from '../common/describe-error.js';

const ATTEMPTS = 40;
const DELAY_MS = 3000;

/** Waits for MySQL at startup, printing one readable line per attempt. Other errors fail immediately. */
export async function connectWithRetry(options: DataSourceOptions): Promise<DataSource> {
  for (let attempt = 1; ; attempt++) {
    try {
      return await new DataSource(options).initialize();
    } catch (error) {
      const { status, logMessage } = describeError(error);
      if (status !== 503 || attempt === ATTEMPTS) throw error;
      // The app logger buffers until startup finishes, so write straight to stderr.
      process.stderr.write(`${logMessage} Retrying in ${DELAY_MS / 1000}s (${attempt}/${ATTEMPTS}).\n`);
      await sleep(DELAY_MS);
    }
  }
}
