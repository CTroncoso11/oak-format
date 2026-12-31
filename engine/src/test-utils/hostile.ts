import { expect } from 'vitest';
import { ZodError } from 'zod';
import type { Json, JsonObject } from '../model/model.js';
import type { MotionDefinition } from '../model/scene/data.js';
import { checkDiagram } from '../read-diagram.js';

/* What the *.hostile.test.ts files share: bad values, a file that uses everything, and what an output must never have. */

/** Every hostile text has it, so finding it out of place says that one got there. */
export const MARK = 'x9y';

/** They close a text, an attribute, a rule or a script when nobody escapes them; `String.replace` reads the ones with `$`. */
export const HOSTILE_TEXTS = [
  `"${MARK}`,
  `'${MARK}`,
  `</style><script>${MARK}</script>`,
  `<img src=x onerror="${MARK}">`,
  `]]><script>${MARK}</script>`,
  `--><b>${MARK}</b>`,
  `url(http://e.test/${MARK})`,
  `red" onload="${MARK}`,
  `}${MARK}{color:red}`,
  `#ffffff;${MARK}`,
  `&lt;${MARK}&#60;`,
  `$&${MARK}$'$\`$1$$`,
  `\\${MARK}\\`,
  `\n${MARK}\r\n`,
] as const;

/** Characters that an XML file cannot hold, half letters and marks that turn the line around. */
export const ODD_TEXTS = [`\0${MARK}`, `${MARK}\u0008\u001b[31m`, `\ud800${MARK}`, `${MARK}\udc00`, `\uffff${MARK}\ufffe`, `\u202e${MARK}\u200b`, `\u{1f468}\u200d\u{1f469}${MARK}\u{1f9ff}`] as const;

/** Names that every object already has. The second one also is a good name for a definition. */
export const PROTOTYPE_NAMES = ['__proto__', 'constructor', 'toString', 'valueOf', 'hasOwnProperty'] as const;

/** Objects that cannot be turned into a text, and the other things that JSON can hold where a word or a number goes. */
export const NOT_A_TEXT: readonly unknown[] = [null, true, 0, -1, 1e308, [], [[]], {}, { toString: 1, valueOf: 1 }, [{ toString: 1, valueOf: 1 }], JSON.parse('{"__proto__":{"toString":1}}')];
export const NOT_A_NUMBER: readonly unknown[] = [NaN, Infinity, -Infinity, 1e308, -1e308, '1', '', null, true, [], [1], {}, { valueOf: 1, toString: 1 }];

export const PULSE: MotionDefinition = { durationMs: 600, frames: [{ at: 0, scale: 1 }, { at: 50, scale: 1.1, opacity: 0.5, shadowColor: 'marca', ease: 'out' }, { at: 100, scale: 1 }] };
export const ICON = '<svg viewBox="0 0 8 8"><path d="M0 0h8v8z"/></svg>';

/** A good file that uses everything the format has. */
export const everything = (): JsonObject => ({
  type: 'flow',
  format: 2,
  title: 'Compra',
  colors: { marca: '#c33c00' },
  styles: { node: { order: 1, shadow: 'soft', shadowColor: 'marca' }, '.pago': { order: 2, dash: [6, 3], weight: 3, headSize: 2 } },
  motions: { latido: PULSE },
  packets: { pedido: { label: 'Pedido', color: 'marca', size: 20, shape: 'pill', trail: true }, caja: { icon: 'own:caja', textColor: 'red' } },
  icons: { caja: ICON },
  nodes: [
    { id: 'a', label: 'App', motion: 'latido', fillTo: 'marca', fillAngle: 45, radius: 12, shadowX: 3, shadowY: -3, shadowBlur: 9, shadowOpacity: 0.4 },
    { id: 'b', label: 'API', icon: 'own:caja', dash: [4, 2] },
    { id: 'c', label: 'Base' },
  ],
  edges: [
    { from: 'a', to: 'b', label: 'Paga', class: 'pago', carry: 'pedido', every: 900 },
    { from: 'b', to: 'c', motion: 'latido' },
  ],
  shapes: [{ id: 's', kind: 'rect', x: 0, y: 400, width: 60, height: 30, text: 'Nota', motion: 'latido', shadowColor: 'red' }],
  animate: {
    preset: 'scene',
    loop: true,
    steps: [
      {
        label: 'Sale el pedido',
        actions: [
          {
            do: 'send',
            packet: 'pedido',
            path: ['a', 'b', 'c'],
            overMs: 1000,
            count: 2,
            everyMs: 300,
            ease: [0.2, 0.9, 0.3, 1.2],
            then: [
              { do: 'play', motion: 'latido', on: 'b', times: 2 },
              { do: 'set', on: 'c', look: { fill: 'marca', dash: [4, 4], x: 10 }, overMs: 300, ease: 'back', then: [{ do: 'hide', on: ['s', { from: 'a', to: 'b' }], with: 'fade' }] },
            ],
          },
        ],
      },
      { ids: ['a', 'b'], edges: [{ from: 'a', to: 'b' }], label: 'Vuelve', holdMs: 900 },
      { actions: [{ do: 'show', on: [{ from: 'a', to: 'b' }], with: 'draw', delayMs: 100 }] },
    ],
  },
});

/** `file` with `value` at `path`; what is on the way is copied. A key goes in as JSON puts it, `__proto__` too. */
export function withValue(file: unknown, path: readonly (string | number)[], value: unknown): JsonObject {
  const [key, ...rest] = path;
  if (key === undefined) return value as JsonObject;
  const copy = (Array.isArray(file) ? [...file] : { ...(file as object) }) as JsonObject;
  const inside = Object.hasOwn(copy, key) ? copy[key] : {};
  Object.defineProperty(copy, key, { value: withValue(inside, rest, value), enumerable: true, configurable: true, writable: true });
  return copy;
}

/** The place of each value of a file, its root too. */
export const placesIn = (value: Json, at: readonly (string | number)[] = []): (readonly (string | number)[])[] => [
  at,
  ...(typeof value === 'object' && value !== null ? Object.entries(value).flatMap(([key, child]) => placesIn(child, [...at, Array.isArray(value) ? Number(key) : key])) : []),
];

export interface Refusal {
  path: string;
  message: string;
}

/** What `checkDiagram` says of a file; any error that is not one for people fails the test. */
export function refusals(raw: unknown): Refusal[] {
  try {
    checkDiagram(raw);
    return [];
  } catch (error) {
    if (!(error instanceof ZodError)) throw error;
    return error.issues.map(({ path, message }) => ({ path: path.map(String).join('.'), message }));
  }
}

const NOT_FOR_PEOPLE = /\[object |undefined|function /;

/** The file is refused, the first problem is at `place` or under it, and its message can be read. */
export function expectRefused(raw: unknown, place: string, what: string): void {
  const found = refusals(raw);
  expect(found.length, `${what} is accepted`).toBeGreaterThan(0);
  expect(found.some(({ path }) => path === place || path.startsWith(`${place}.`)), `${what}: ${JSON.stringify(found).slice(0, 400)}`).toBe(true);
  for (const { message } of found) expect(message, what).not.toMatch(NOT_FOR_PEOPLE);
}

/** Runs `what` and fails when it needs too much work: time of the processor and not of the clock, which also counts what else the machine does. */
export async function expectQuick<T>(what: () => T | Promise<T>, maxMs = 4000): Promise<T> {
  const start = process.cpuUsage();
  const out = await what();
  const { user, system } = process.cpuUsage(start);
  expect((user + system) / 1000).toBeLessThan(maxMs);
  return out;
}

/** Always the same numbers, so that a failure can be repeated. */
export function randomFrom(seed: number): (max: number) => number {
  let state = seed;
  return (max) => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return Math.floor((state / 2 ** 32) * max);
  };
}
