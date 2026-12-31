import { defineConfig, type Plugin } from 'vitest/config';
import { ENGINE, engine } from './build/engine.ts';

/** Vitest keeps each file with its imports already resolved, so what it keeps for one engine or for one platform is of no use for another. */
const cacheOf = (project: string): Plugin => ({
  name: 'oak-format:cache-by-engine',
  configureVitest: (context) => context.defineCacheKeyGenerator(() => `${ENGINE} ${project}`),
});

export default defineConfig({
  test: {
    projects: [
      {
        plugins: [engine(), cacheOf('oak-format')],
        test: { name: 'oak-format', include: ['{test,src}/**/*.test.{ts,tsx}'], exclude: ['test/editor/**'], testTimeout: 20_000 },
      },
      {
        plugins: [engine('editor-platform.ts'), cacheOf('editor')],
        test: { name: 'editor', include: ['test/editor/*.test.ts'], testTimeout: 20_000 },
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
