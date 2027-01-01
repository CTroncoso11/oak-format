# API reference

Every function of `oak-format`, with its options, what it gives back and its errors.

- [Options](#options)
- [parse](#parse)
- [validate](#validate)
- [stringify](#stringify)
- [render](#render)
- [mount](#mount)
- [run](#run)
- [paint](#paint)
- [The oak-diagram element](#the-oak-diagram-element)
- [React](#react)
- [Errors](#errors)
- [Types](#types)

| Function | From | To | Where |
|---|---|---|---|
| `parse` | text | object and errors | browser, Node |
| `validate` | text | list of problems | browser, Node |
| `stringify` | object | text | browser, Node |
| `render` | text | SVG | browser, Node |
| `mount` | text | diagram with zoom in your page | browser |
| `run` | blocks of the page | the same, in all of them | browser |
| `paint` | text | picture on a canvas | browser |

```ts
import { mount, OakError, paint, parse, render, run, stringify, validate } from 'oak-format';
import { OakDiagram } from 'oak-format/react';
```

With the script tag they are in the variable `oak`: `oak.render(…)`.

## Options

| Option | Values | Without it | Used by |
|---|---|---|---|
| `lang` | `'es'`, `'en'` | the language of the page (`<html lang>`), else Spanish | all but `stringify` |
| `theme` | `'light'`, `'dark'`, `'print'` | `'light'` | `render`, `paint`, `mount`, `run` |
| `background` | `'solid'`, `'transparent'` | `'solid'`, but transparent in `render` and `paint` with the light theme | `render`, `paint`, `mount`, `run` |
| `page` | the id of a [page](pages.md) | the first page | `render`, `paint`, `mount`, `run` |
| `animated` | `true`, `false` | `false` | `render`, `mount`, `run` |
| `controls` | `true`, `false` | `true` | `mount`, `run` |
| `interactive` | `true`, `false` | `true` | `mount`, `run` |
| `steady` | `true`, `false` | `true` | `mount`, `run` |
| `near` | the `places` of an earlier drawing | nothing | `render`, `paint`, `mount`, `run` |
| `onTap`, `onScenario`, `onBody` | a function | nothing | `mount`, `run` |
| `selector` | a CSS selector | `pre.oak, pre > code.language-oak` | `run` |

- `lang` is the language of the errors, of the buttons and of the words that a drawing writes by itself. If the diagram has its own `lang`, that one wins for its words.
- `animated` plays the [`animate`](animation.md) block of the diagram. If there is none, or if it has no preset, the arrows run; but steps with [actions](scenes.md) play as `scene`. An arrow with its own [`motion`](animation.md#one-arrow-that-moves) or its own packet keeps it.
- `controls: false` hides the buttons, also the ones of the scenarios. `interactive: false` makes the diagram still: no zoom, no drag, no buttons, and nothing to touch.
- `steady` keeps the boxes near to where they were when the text changes. With `steady: false`, each text is drawn as if it were the first one.
- `near` does the same for a drawing that you make on your own. See [`render`](#render).
- `onTap`, `onScenario` and `onBody` tell you [what a person does](interaction.md#know-what-a-person-does-in-your-code): the id of the piece, how the scenario ended, and the body with its whole text.
- A `page` that does not exist gives the first page.
- The light theme has dark letters. For an SVG or a canvas on a dark page, write `theme: 'dark'` or `background: 'solid'`.

## parse

```ts
function parse(text: string, options?: TextOptions): ParseResult;
```

Reads the text. It never throws. What is wrong comes in `errors`.

```ts
import { parse } from 'oak-format';

const { data, errors } = parse(`flow format 4
a "Order"
b "Paid"
a -> b`);
```

`data` is a plain object: `{ type: 'flow', nodes: […], edges: […] }`. Its type is `unknown`, so check it before you use it.

`parse` is fast because it looks only at how the text is written. It does not see, for example, a connection to an id that does not exist. For that, use `validate`.

## validate

```ts
function validate(text: string, options?: TextOptions): Promise<OakProblem[]>;
```

Gives everything that is wrong, all at once and in the order of the text: the writing, the fields, and the names that point to nothing. An empty list means that the diagram can be drawn. In a file with several pages it looks at all of them.

```ts
import { validate } from 'oak-format';

export async function report(text: string): Promise<void> {
  const problems = await validate(text, { lang: 'en' });
  for (const { line, column, message } of problems) console.log(`${line}:${column} ${message}`);
}
```

For example, `3:6 Connection a → c: node "c" does not exist.`

Each problem is on the exact word. `column` is where it starts and `endColumn` is the column after its last letter, so you can underline it. Only when nothing is wrong does it also draw the diagram, for the few things that only the drawing sees.

## stringify

```ts
function stringify(data: unknown): string;
```

Writes an object as `.oak` text. It is the opposite of `parse`. It throws an `Error` if the object is not a diagram.

```ts
import { parse, stringify } from 'oak-format';

const tidy = (text: string): string => stringify(parse(text).data);
```

It always writes in the same form. The `#` comments are lost.

In an object, the [colours and styles](styles.md#your-own-colours-and-styles) are the fields `format`, `colors` and `styles`: `{ type: 'flow', format: 4, colors: { brand: '#c33c00' }, styles: { '.critical': { order: 1, fill: 'brand' } }, … }`. `order` is the place of the style: the higher one wins.

What makes a [scene](scenes.md) is in the fields `packets`, `motions` and `icons`, and in `actions` of each step of `animate`. An action that waits for another one is in its `then`. Times are whole milliseconds:

```ts
import { parse } from 'oak-format';

const { data } = parse(`flow format 4
packet order "Order"
a "Shop"
b "API"
a -> b
animate scene
  step : "It arrives"
    send order a -> b [over: 1s]
      set b [fill: green]`);
```

Here `actions` is `[{ do: 'send', packet: 'order', path: ['a', 'b'], overMs: 1000, then: [{ do: 'set', on: 'b', look: { fill: 'green' } }] }]`.

With `format 3` or higher there are also the fields `datasets`, `bodies`, `taps`, `scenarios`, `traces` and `heat`. `parse` shows you how each one is.

## render

```ts
function render(text: string, options?: RenderOptions): Promise<RenderResult>;
```

Gives a whole SVG, with its styles inside. You can put several in one page: they do not touch each other. If the text is wrong, it rejects with an [`OakError`](#errors).

In Node, the same text always gives the same SVG. If you put that SVG twice in one page, do not hide the first one with `display: none`: the second one loses its arrow heads and its shadows. In a browser this does not happen, because each call gives different names to its parts.

```ts
import { render } from 'oak-format';

const { svg, width, height, warnings } = await render(`flow format 4
a "Order"
b "Paid"
a -> b`, { theme: 'dark' });
```

`width` and `height` are in pixels. With `animated` and texts in the steps, `height` counts the band of the texts too. `warnings` has warnings about a drawing that was made but may not be as you expect. It is almost always empty. A [style or a colour](styles.md#your-own-colours-and-styles) that does not exist gives one, with its line, and the diagram is drawn without it. A packet, an animation or an [action](scenes.md) with a wrong name does too.

`places` says where the boxes are, by id. Give them as `near` to the next drawing of the same diagram, and the boxes that were already there stay near their place. A box moves when it leaves room for a new one, or when to stay would cross many lines.

```ts
import { render } from 'oak-format';

const before = await render(`flow format 4
a "Order"
b "Paid"
a -> b`);

const after = await render(`flow format 4
a "Order"
b "Paid"
c "Sent"
a -> b -> c`, { near: before.places });
```

It works in the diagrams that Oak puts in order: flow, architecture, er, class and state. In the others, `places` is empty.

## mount

```ts
function mount(element: Element, text: string, options?: MountOptions): OakViewer;
```

Shows the diagram inside `element`. What the element had is removed. If the text is wrong, the element shows the errors.

It shows the title, the texts and the legend of the diagram too. The styles of your page do not touch it, and its styles do not touch your page.

You get the viewer at once, before the drawing is ready:

| Method | What it does |
|---|---|
| `update(text)` | shows another text; the promise ends when it is drawn, or rejects with an `OakError` |
| `showPage(id?)` | shows another [page](pages.md) of the text; without an id, the first one |
| `fit()` | shows the whole diagram, never larger than its own size |
| `zoomTo(scale)` | zooms at the centre; `1` is the own size, `8` is the most |
| `play(preset?)` | starts the animation: `'build'`, `'walkthrough'`, `'pulse'`, `'scene'`, or the one of the diagram |
| `stop()` | ends the animation |
| `playScenario(id?)` | plays a [scenario](interaction.md#scenarios-several-stories) by its id, or all of them in a row |
| `destroy()` | takes the diagram away; call it when you remove the element |

`play('scene')` shows the whole diagram and plays the [actions](scenes.md) of its steps. Without actions, you see only the texts of the steps, and what always moves.

If `update` fails, the last good drawing stays, with the errors above it. If you call it many times in a row, only the last text is drawn. That is what you want while a person writes. The boxes stay near to where they were, so the drawing does not jump; with `steady: false` they do not.

To know when the first drawing is ready, call `update` with the same text: it does not draw twice.

```ts
import { mount } from 'oak-format';

export async function show(place: HTMLElement, text: string): Promise<void> {
  const viewer = mount(place, text);
  await viewer.update(text);
  viewer.zoomTo(1);
}
```

## run

```ts
function run(options?: RunOptions): Promise<OakViewer[]>;
```

Changes every block of the page into a diagram. The promise ends when all are finished. It does not reject: a block that is wrong shows its errors in its place.

A block can have its own options, with `data-` before the name. They win over the ones of `run`.

```html
<pre class="oak" data-theme="dark" data-controls="false">
flow right format 4
a "Order"
b "Paid"
a -> b
</pre>
```

Each block becomes a `<div class="oak-diagram">` with the same `id`. You can call `run()` again at any time: it finds only the new blocks.

## paint

```ts
function paint(canvas: HTMLCanvasElement, text: string, options?: RenderOptions): Promise<PaintResult>;
```

Paints the diagram on a canvas, sharp on any screen. The canvas takes the size of the drawing and gets smaller if there is no room. A canvas does not move, so `animated` is of no use here.

```ts
import { paint } from 'oak-format';

export async function toPng(text: string): Promise<string> {
  const canvas = document.createElement('canvas');
  await paint(canvas, text, { background: 'solid' });
  return canvas.toDataURL('image/png');
}
```

## The oak-diagram element

`<oak-diagram>` takes the text inside, or the address of a file in `src`.

```html
<oak-diagram theme="dark" controls="false">
flow right format 4
a "Order"
b "Paid"
a -> b
</oak-diagram>
```

Its attributes are `src`, `theme`, `background`, `page`, `lang`, `controls`, `interactive`, `animated` and `steady`. `animated` alone means yes. Write `controls="false"` for no.

It tells what a person does with three events. The `detail` of each one is in `OakElementEvents`, and they also reach the elements above.

```ts
document.querySelector('oak-diagram')?.addEventListener('oak-scenario', (event) => {
  if (event instanceof CustomEvent) console.log(event.detail.id, event.detail.isAsExpected);
});
```

The other two are `oak-tap` and `oak-body`.

When the text or an attribute changes, it draws again. Without text and without `src` it shows nothing.

## React

```ts
interface OakDiagramProps extends MountOptions {
  text: string;
  className?: string;
  style?: CSSProperties;
}
```

`<OakDiagram text={text} />`. A new `text` is drawn in the same place. A new option starts the diagram again. A new `onTap`, `onScenario` or `onBody` does not: it takes the place of the one before.

## Errors

```ts
class OakError extends Error {
  readonly errors: readonly OakProblem[];
}
```

`errors` has the problems of the text. It is **empty** when the text is not to blame, for example when a file of the package did not load. Then read `message`. With problems, `message` has all of them, one on each line, with their line and column.

```ts
import { OakError, render } from 'oak-format';

export async function draw(text: string): Promise<string> {
  try {
    return (await render(text)).svg;
  } catch (error) {
    if (error instanceof OakError && error.errors.length > 0) return `Line ${error.errors[0]?.line}: ${error.errors[0]?.message}`;
    throw error;
  }
}
```

## Types

```ts
type OakTheme = 'light' | 'dark' | 'print';
type OakBackground = 'solid' | 'transparent';
type OakLang = 'es' | 'en';
type OakMotion = 'build' | 'walkthrough' | 'pulse' | 'scene';

interface OakProblem {
  line: number; // starts at 1
  column: number; // starts at 1
  endColumn?: number; // the column after the last letter of what is wrong
  message: string;
}

interface TextOptions {
  lang?: OakLang;
}

interface OakBody {
  name: string;
  format: string;
  type?: string;
  title?: string;
  text: string;
}

interface OakScenarioResult {
  id: string;
  title?: string;
  answer?: string;
  expected?: string | number;
  isAsExpected?: boolean;
}

type OakPlaces = Readonly<Record<string, { x: number; y: number; width: number; height: number }>>;

interface RenderOptions extends TextOptions {
  theme?: OakTheme;
  background?: OakBackground;
  page?: string;
  animated?: boolean;
  near?: OakPlaces;
}

interface MountOptions extends RenderOptions {
  steady?: boolean;
  controls?: boolean;
  interactive?: boolean;
  onTap?: (id: string) => void;
  onScenario?: (result: OakScenarioResult) => void;
  onBody?: (body: OakBody) => void;
}

interface OakElementEvents {
  'oak-tap': { id: string };
  'oak-scenario': OakScenarioResult;
  'oak-body': OakBody;
}

interface RunOptions extends MountOptions {
  selector?: string;
}

interface ParseResult {
  data: unknown;
  errors: OakProblem[];
}

interface PaintResult {
  width: number;
  height: number;
  warnings: string[];
}

interface RenderResult extends PaintResult {
  svg: string;
  places: OakPlaces;
}

interface OakViewer {
  update(text: string): Promise<void>;
  showPage(page?: string): Promise<void>;
  fit(): void;
  zoomTo(scale: number): void;
  play(preset?: OakMotion): void;
  stop(): void;
  playScenario(id?: string): void;
  destroy(): void;
}
```

All of them come from `oak-format`. `OakDiagramProps` comes from `oak-format/react`.
