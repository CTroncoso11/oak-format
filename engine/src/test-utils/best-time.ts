import { expect } from 'vitest';

/** Some run is under the limit. It stops at the first one: other suites may keep the machine busy during the rest, but slow code is never under it. */
export function expectBestTime(maxMs: number, timeOf: () => number, tries = 40): void {
  let best = Infinity;
  for (let done = 0; done < tries && best >= maxMs; done++) best = Math.min(best, timeOf());
  expect(best).toBeLessThan(maxMs);
}
