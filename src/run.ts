import { mount } from './mount.ts';
import { optionsOf } from './options.ts';
import type { MountOptions, OakViewer, RunOptions } from './types.ts';

const BLOCKS = 'pre.oak, pre > code.language-oak';

const written = (options: MountOptions): MountOptions => Object.fromEntries(Object.entries(options).filter(([, value]) => value !== undefined));

/**
 * Turns every block of .oak text of the page into a diagram and resolves when all are finished. A block that is wrong
 * shows its errors in its place. Blocks can carry options, like `data-theme="dark"`. Blocks already drawn are gone, so
 * it can run again at any time.
 */
export async function run({ selector = BLOCKS, ...options }: RunOptions = {}): Promise<OakViewer[]> {
  const viewers = [...document.querySelectorAll(selector)].flatMap((block) => {
    const isInsideAnother = !block.isConnected;
    if (isInsideAnother) return [];
    const text = block.textContent;
    const outer = block.parentElement?.matches('pre') ? block.parentElement : block;
    const place = document.createElement('div');
    place.className = 'oak-diagram';
    if (outer.id) place.id = outer.id;
    outer.replaceWith(place);
    const viewer = mount(place, text, { ...options, ...written(optionsOf(block, 'data-')) });
    return [{ viewer, drawn: viewer.update(text) }];
  });
  await Promise.allSettled(viewers.map(({ drawn }) => drawn));
  return viewers.map(({ viewer }) => viewer);
}

/** Calls `work` once the page is read whole. */
export function whenRead(work: () => void): void {
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', work, { once: true });
  else work();
}
