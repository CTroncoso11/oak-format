import type { Point } from './geometry.js';
import type { LaidEdge } from './route.js';
import { WASM } from './rust-wasm.js';

/* The module of rust/, which puts the boxes and the lines of a drawing in their places. It comes inside the code, so there is no file to look for. */

/** What the module has: where to write the numbers of a drawing, where the answer is, and its two works, which say how many numbers they answer. */
interface RustModule {
  memory: WebAssembly.Memory;
  room: (size: number) => number;
  answer: () => number;
  tidy: () => number;
  place: () => number;
}

let rust: RustModule | undefined;
let loading: Promise<boolean> | undefined;
let problem: unknown;

async function load(): Promise<void> {
  const { instance } = await WebAssembly.instantiate(Uint8Array.from(atob(WASM), (c) => c.charCodeAt(0)));
  rust = instance.exports as unknown as RustModule;
}

/** Gets the module ready, and says whether it is. It never fails: without it the lines stay as they were laid, and the boxes, which cannot, say so. */
export const rustReady = (): Promise<boolean> =>
  (loading ??= load().then(
    () => true,
    (error: unknown) => {
      problem = error;
      return false;
    },
  ));

/** Why there is no module, when it did not load. */
export const rustProblem = (): string => (problem instanceof Error ? problem.message : String(problem ?? ''));

/** The numbers that the module answers to these ones, or nothing when it is not ready or it stopped. */
export function askRust(work: 'tidy' | 'place', numbers: readonly number[]): Float64Array | undefined {
  if (!rust) {
    // Who cannot wait, as the editor while a piece is dragged, has it the next time.
    void rustReady();
    return undefined;
  }
  try {
    const start = rust.room(numbers.length);
    new Float64Array(rust.memory.buffer, start, numbers.length).set(numbers);
    const length = rust[work]();
    return new Float64Array(rust.memory.buffer, rust.answer(), length);
  } catch (error) {
    // A module that stopped is not good for another drawing: the next one gets a new one.
    rust = loading = undefined;
    problem = error;
    return undefined;
  }
}

/** Reads the answer of the module, one number after the other. */
export class Answer {
  private n = 0;
  constructor(private readonly data: Float64Array) {}

  next(): number {
    return this.data[this.n++] as number;
  }

  line(id: string): LaidEdge {
    const label = { x: this.next(), y: this.next(), width: this.next(), height: this.next() };
    const points = Array.from({ length: this.next() }, (): Point => ({ x: this.next(), y: this.next() }));
    return { id, points, ...(Number.isNaN(label.x) ? {} : { label }) };
  }
}
