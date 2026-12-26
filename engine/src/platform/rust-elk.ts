import type { ElkNode } from '@openedges/elk-layout';

/** ELK rewritten in Rust, as its WebAssembly build gives it: graphs and options travel as JSON. */
export interface RustElk {
  layout_json(graph: string, options: string): string;
}

/** It crosses threads, where an error keeps only its text. */
const STOPPED = 'The layout engine stopped.';

/** Whether the graph broke ELK, which then says nothing that a person can understand. */
export const hasStopped = (err: unknown): boolean => err instanceof Error && err.message === STOPPED;

/** Rust has a stack of its own inside the memory of WebAssembly: where JavaScript has more room, that one ends first. */
const errorOfTrap = (trap: Error): Error => (/out of bounds/i.test(trap.message) ? new RangeError('Maximum call stack size exceeded', { cause: trap }) : new Error(STOPPED, { cause: trap }));

/** Orders one graph. The graph stays as it was: the placed one is another object. */
export function orderWith(rust: RustElk, graph: ElkNode): ElkNode {
  try {
    const placed: ElkNode = JSON.parse(rust.layout_json(JSON.stringify(graph), '{}'));
    return placed;
  } catch (err) {
    throw err instanceof Error && err.name === 'RuntimeError' ? errorOfTrap(err) : err;
  }
}
