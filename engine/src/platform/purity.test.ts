import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { drawingReach } from '../testing/import-graph.js';

const SRC = join(dirname(fileURLToPath(import.meta.url)), '..');

/** The shared entry points of the drawing code; loading them must pull in no Node module. */
const ENTRIES = [
  'render/index.ts',
  'page.ts',
  'failure.ts',
  'names.ts',
  'standalone-svg.ts',
] as const;

const report = drawingReach(SRC, ENTRIES);

describe('drawing code stays free of Node', () => {
  it('reaches the platform seam and stops there', () => {
    expect(report.modules).toContain('platform/index.ts');
  });

  it('imports no Node module or simple-icons outside the seam', () => {
    expect(report.violations).toEqual([]);
  });
});
