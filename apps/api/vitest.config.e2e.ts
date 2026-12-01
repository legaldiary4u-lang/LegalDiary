import { defineConfig } from 'vitest/config';

export default defineConfig({
  resolve: { tsconfigPaths: true },
  test: {
    globals: true,
    root: './',
    include: ['**/*.e2e-spec.ts'],
    // The suites share one database and each applies pending migrations on start.
    fileParallelism: false,
    setupFiles: ['./test/setup-env.ts'],
  },
});
