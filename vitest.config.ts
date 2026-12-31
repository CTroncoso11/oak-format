import { defineConfig, type Plugin } from 'vitest/config';
import { ENGINE, engine } from './build/engine.ts';

/** Vitest keeps each file with its imports already resolved, so what it keeps for one engine is of no use for another. */
const cacheByEngine: Plugin = {
  name: 'oak-format:cache-by-engine',
  configureVitest: (context) => context.defineCacheKeyGenerator(() => ENGINE),
};

export default defineConfig({
  test: {
    projects: [
      {
        plugins: [engine(), cacheByEngine],
        test: { name: 'oak-format', include: ['{test,src}/**/*.test.{ts,tsx}'], testTimeout: 20_000 },
      },
      {
        test: {
          name: 'engine',
          environment: 'node',
          include: ['engine/src/**/*.test.ts'],
          testTimeout: 30_000,
          hookTimeout: 60_000,
        },
      },
    ],
  },
});
