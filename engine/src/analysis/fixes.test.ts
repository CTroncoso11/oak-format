import { describe, expect, it } from 'vitest';
import { applyFix } from '../test-utils/apply-fix.js';
import { analyze } from './analyze.js';
import type { Analysis, Fix } from './types.js';

const ARCH = 'architecture right format 3\n';

function nameOf(fix: Fix): string {
  if (fix.kind === 'use') return `use ${fix.word}`;
  if (fix.kind === 'create') return `create ${fix.what} ${fix.name}`;
  return fix.kind === 'remove' ? 'remove' : `${fix.kind} ${fix.text}`;
}

const saidIn = ({ problems }: Analysis): string[] => problems.map(({ message }) => message);
const times = (list: readonly string[], message: string): number => list.filter((other) => other === message).length;

/** Each text with all the fixes that it has, in order. */
const CASES: [name: string, text: string, fixes: string[]][] = [
  ['a wrong key', `${ARCH}a "A" [tehc: react]`, ['use tech']],
  ['a wrong value', `${ARCH}a "A" [tech: raect]`, ['use react']],
  ['a value in quotes', `${ARCH}a "A" [tech: "raect"]`, ['use react']],
  ['a word of a short list', `${ARCH}a "A"\na -> a [weight: thik]`, ['use thin']],
  ['a number with its unit', `${ARCH}a "A" [radius: 8px]`, ['use 8']],
  ['a wrong type', 'floww right\na "A"', ['use flow']],
  ['a wrong direction', 'flow rigth\na "A"', ['use right']],
  ['a wrong word for the format', 'flow formt 3\na "A"', ['use format']],
  ['no number after format', 'flow format\na "A"', ['add 5']],
  ['a format that does not exist', 'flow format 1\na "A"', ['use 5']],
  ['swapped letters in an end', 'flow\napi "A"\nweb "W"\nweb -> pai', ['use api', 'create node pai']],
  ['the start of a name', 'flow\nservicio "A"\nservicio -> serv', ['use servicio', 'create node serv']],
  ['a missing box', `${ARCH}a "A"\n\na -> pagos`, ['create node pagos']],
  ['a missing box whose name is a word of Oak', `${ARCH}a "A"\n\na -> color`, ['create node color']],
  ['a missing box after a zone', `${ARCH}zone z "Z"\n  a "A"\n\na -> pagos`, ['create node pagos']],
  ['a missing box with no other one', 'flow\n\nx -> x', ['create node x', 'create node x']],
  ['a missing state', 'state\nstate a "A"\na -> fin', ['create state fin']],
  ['a missing participant', 'sequence\nparticipant a "A"\n\na -> bd : hola', ['create participant bd']],
  ['a missing entity', 'er\nentity a "A"\n  id uuid\n\na ||--o{ pedidos', ['create entity pedidos']],
  ['a missing class', 'class\nclass A\n  +x\n\nA --> Pedido', ['create class Pedido']],
  ['a missing colour', `${ARCH}title "T"\n\na "A" [fill: pagos]`, ['create color pagos']],
  ['a near colour', `${ARCH}color marca "#112233"\na "A" [fill: marac]`, ['use marca', 'create color marac']],
  ['a text with transparency', `${ARCH}a "A" [textColor: #2f6db580]`, ['use #2f6db5']],
  ['a missing style', `${ARCH}a "A" [class: caro]`, ['create style caro']],
  ['a missing animation', `${ARCH}a "A" [motion: latido]`, ['create motion latido']],
  ['a missing packet', `${ARCH}a "A"\na -> a [carry: pedido]`, ['create packet pedido']],
  ['a missing body', `${ARCH}a "A"\na -> a [body: pedido]`, ['create body pedido']],
  ['a missing dataset', `${ARCH}a "A" [table: ventas]`, ['create dataset ventas']],
  ['a chart without its dataset', `chart bar format 3\ndata ventas [by: mes, sum: total]`, ['create dataset ventas']],
  ['a missing definition of a page', 'pages "P" [format: 2]\n\npage uno "Uno"\n  flow\n  a "A" [fill: marca]', ['create color marca']],
  ['a missing box of a page', 'pages "P"\npage uno "Uno"\n  flow\n    a "A"\n    a -> pagos\npage dos "Dos"\n  flow\n    b "B"', ['create node pagos']],
  ['a missing piece of a trip', `${ARCH}packet p "P"\na "A"\nb "B"\na -> b\nanimate\n  step\n    send p a -> medio -> b`, ['create node medio']],
  ['a missing connection', `${ARCH}packet p "P"\na "A"\nb "B"\nc "C"\na -> b\nanimate\n  step\n    send p a -> c`, ['add a -> c']],
  ['open quotes', 'flow\na "A\nb "B"', ['close "']],
  ['an open list', `${ARCH}a "A" [tech: react\nb "B"`, ['close ]']],
  ['quotes and a list', `${ARCH}a "A" [title: "x\nb "B"`, ['close "]']],
  ['an open body', `${ARCH}a "A"\nbody x json """\n{ "a": 1 }\n\nb "B"`, ['close """']],
  ['an open block', 'sequence\nparticipant a "A"\nloop "x"\na -> a : hola', ['close end']],
  ['a colour with one quote', `${ARCH}color marca #112233"\na "A" [fill: marca]`, ['use "#112233"']],
  ['a list that nobody opens', 'flow\na "A" tech: react]', ['add [', 'remove']],
  ['a number without seconds', `${ARCH}a "A"\nanimate\n  step a hold 2`, ['add s']],
  ['a number without milliseconds', `${ARCH}a "A"\nmotion x 600\n  at 50% [scale: 1.1]`, ['add ms']],
  ['no format', 'flow right\na "A" [fill: red]', ['add format 2']],
  ['an old format', 'flow format 2 right\na "A"\ndataset x "X"\n  columns id number', ['add format 3']],
  ['pages without format', 'pages "P"\npage a "A"\n  flow\n  a "A" [fill: red]', ['add format 2']],
  ['a box without title', `${ARCH}pago-online`, ['add "Pago online"']],
  ['no comma', `${ARCH}a "A" [tech: react fill: blue]`, ['add ,']],
  ['no colon', `${ARCH}a "A" [tech react]`, ['add :']],
  ['a comma too many', `${ARCH}a "A" [class: [x,,x]]\nstyle .x [fill: red]`, ['remove']],
  ['an attribute without value', `${ARCH}a "A" [tech: , fill: red]`, ['remove']],
  ['no dot in a style', `${ARCH}style caro [fill: red]\na "A"`, ['use .caro']],
  ['another arrow', 'flow\na "A"\nb "B"\na => b', ['use ->']],
  ['half an arrow', 'flow\na "A"\nb "B"\na > b', ['use ->']],
  ['an arrow without spaces', 'flow\na "A"\nb "B"\na->b', ['use a -> b']],
];

describe('the fixes of a problem', () => {
  it.each(CASES)('%s', (_name, text, fixes) => {
    const before = analyze(text);
    expect(before.problems.flatMap((problem) => problem.fixes.map(nameOf))).toEqual(fixes);
    const said = saidIn(before);
    for (const { message, fixes: own } of before.problems) {
      for (const fix of own) {
        const fixed = applyFix(text, fix);
        const now = saidIn(analyze(fixed));
        expect(times(now, message), fixed).toBeLessThan(times(said, message));
        expect(now.filter((other) => !said.includes(other)), fixed).toEqual([]);
      }
    }
  });

  it('write a new line with the others of its kind, as Oak writes it', () => {
    let text = `${ARCH}\ncolor marca "#112233"\n\na "A" [fill: pagos, motion: latido]\n\na -> b\n`;
    for (let left = analyze(text).problems; left[0]?.fixes[0]; left = analyze(text).problems) text = applyFix(text, left[0].fixes[0]);
    expect(text).toBe(`${ARCH}\ncolor marca "#112233"\ncolor pagos "#2f6db5"\n\nmotion latido 600ms\n  at 50% [opacity: 0.4]\n\na "A" [fill: pagos, motion: latido]\nb "B"\n\na -> b\n`);
  });
});
