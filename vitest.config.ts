import { defineConfig, type Plugin } from 'vitest/config';
import { ENGINE, engine } from './build/engine.ts';

/** Vitest keeps each file with its imports already resolved, so what it keeps for one engine is of no use for another. */
const cacheByEngine: Plugin = {
  name: 'oak-format:cache-by-engine',
  configureVitest: (context) => context.defineCacheKeyGenerator(() => ENGINE),
};

export default defineConfig({
  plugins: [engine(), cacheByEngine],
  test: { include: ['test/**/*.test.{ts,tsx}'], testTimeout: 20_000 },
});
