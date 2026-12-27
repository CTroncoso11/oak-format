# Recipes

Ready code for common jobs: a Markdown site, your CI, your own data, a live editor, SVG files and AI agents.

- [Show every .oak block of a Markdown site](#show-every-oak-block-of-a-markdown-site)
- [Check your .oak files in CI](#check-your-oak-files-in-ci)
- [Make a diagram from your own data](#make-a-diagram-from-your-own-data)
- [Draw while a person writes](#draw-while-a-person-writes)
- [Save an SVG](#save-an-svg)
- [Show the path of an order, step by step](#show-the-path-of-an-order-step-by-step)
- [Send an order as a packet](#send-an-order-as-a-packet)
- [Show an alarm that pulses](#show-an-alarm-that-pulses)
- [Put Oak inside a plugin of one file](#put-oak-inside-a-plugin-of-one-file)
- [Let an AI agent write .oak](#let-an-ai-agent-write-oak)

## Show every .oak block of a Markdown site

Write the diagram in a block marked `oak`:

````markdown
```oak
flow right
draft "Draft"
post "Published"
draft -> post
```
````

Almost every Markdown tool turns it into `<pre><code class="language-oak">`. The library looks for exactly that. So you copy the folder `dist` to your site as `oak`, and you need one line in the template of the page:

```html
<script src="/oak/oak-format.js"></script>
```

If your site changes the page without loading it again, or if you use a bundler, call `run()` after each change:

```ts
import { run } from 'oak-format';

export async function drawPage(): Promise<void> {
  await run();
}
```

It finds only the blocks that are not diagrams yet, so you can call it many times.

To draw the diagrams **when you build the site**, so that the page needs no script, change the blocks for SVG first:

```ts
import { render } from 'oak-format';

const BLOCK = /^```oak\r?\n([\s\S]*?)^```\r?$/gm;

export async function withDiagrams(markdown: string): Promise<string> {
  let page = markdown;
  for (const [block, text = ''] of markdown.matchAll(BLOCK)) {
    const { svg } = await render(text, { lang: 'en' });
    page = page.replace(block, () => svg.replaceAll('\n', ' '));
  }
  return page;
}
```

If your site is dark, add `theme: 'dark'` or `background: 'solid'`.

## Check your .oak files in CI

`check-oak.mjs` stops with an error if a file is wrong. It writes the file, the line and the column.

```js
import { readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { validate } from 'oak-format';

const folder = process.argv[2] ?? '.';
const paths = await readdir(folder, { recursive: true });
let failed = false;

for (const path of paths.filter((name) => name.endsWith('.oak') && !name.includes('node_modules'))) {
  for (const { line, column, message } of await validate(await readFile(join(folder, path), 'utf8'), { lang: 'en' })) {
    console.error(`${path}:${line}:${column} ${message}`);
    failed = true;
  }
}

process.exitCode = failed ? 1 : 0;
```

```yaml
- run: node check-oak.mjs docs
```

## Make a diagram from your own data

Do not join strings by hand. Make an object and let `stringify` write the text. It puts the quotes for you.

```ts
import { stringify } from 'oak-format';

interface Service {
  id: string;
  name: string;
  uses: string[];
}

const services: Service[] = [
  { id: 'web', name: 'Web shop', uses: ['api'] },
  { id: 'api', name: 'Orders "v2"', uses: [] },
];

export const text = stringify({
  type: 'architecture',
  direction: 'right',
  nodes: services.map(({ id, name }) => ({ id, title: name })),
  edges: services.flatMap(({ id, uses }) => uses.map((to) => ({ from: id, to }))),
});
```

The result is this text:

```oak
architecture right

web "Web shop"
api "Orders \"v2\""

web -> api
```

![Two services from the list](../images/en/recipes-data.svg)

To learn the shape of the object for any diagram, write a small example and look at it: `parse(text).data`.

## Draw while a person writes

```html
<textarea id="text" rows="8">flow right
a "Order"
b "Paid"
a -> b</textarea>
<div id="diagram" style="height: 320px"></div>
<p id="problem" role="status"></p>
```

```ts
import { mount, OakError } from 'oak-format';

const area = document.querySelector<HTMLTextAreaElement>('#text');
const place = document.querySelector<HTMLElement>('#diagram');
const problem = document.querySelector<HTMLElement>('#problem');

if (area && place && problem) {
  const viewer = mount(place, area.value);
  area.addEventListener('input', () => {
    viewer.update(area.value).then(
      () => {
        problem.textContent = '';
      },
      (error: unknown) => {
        const first = error instanceof OakError ? error.errors[0] : undefined;
        problem.textContent = first ? `Line ${first.line}: ${first.message}` : String(error);
      },
    );
  });
}
```

## Save an SVG

In Node, to a file:

```js
import { readFile, writeFile } from 'node:fs/promises';
import { render } from 'oak-format';

const { svg } = await render(await readFile('order.oak', 'utf8'), { lang: 'en', background: 'solid' });
await writeFile('order.svg', svg);
```

In the browser, as a download:

```ts
import { render } from 'oak-format';

export async function download(text: string): Promise<void> {
  const { svg } = await render(text);
  const link = document.createElement('a');
  link.href = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' }));
  link.download = 'diagram.svg';
  link.click();
  URL.revokeObjectURL(link.href);
}
```

The SVG has its styles inside, so it works in an `<img>` and in a README. For a file that moves, add `animated: true`.

## Show the path of an order, step by step

Give each step a text and each arrow a dot:

```oak animated
architecture right
web "Web" [tech: react]
api "Orders" [tech: nestjs]
db "Data" [tech: postgres]
queue "Queue" [icon: queue]
store "Warehouse" [icon: warehouse]
web -> api : new order [motion: dot]
api -> db : saves [motion: dot]
api -> queue : order paid [motion: dot]
queue -> store : pick [motion: dot]

animate walkthrough
  step web -> api : "1. A person sends the order"
  step api -> db : "2. We save it before anything else"
  step api -> queue, queue -> store : "3. The warehouse gets it" hold 4s
```

![The camera goes from one step to the next, with a dot on the arrows and the text of the step below](../images/en/recipes-path.svg)

`walkthrough` goes near each step and dims the rest. Change it to `build` to start from an empty page. For a file that moves, use `animated: true` as in the recipe above. More in [Animation](animation.md).

## Send an order as a packet

In the recipe above, the arrows move. Here something travels: the order goes, the receipt comes back, and then three boxes leave.

```oak animated
architecture right format 2

packet order "Order" [shape: pill, color: amber, size: 20]
packet receipt "Paid" [shape: pill, color: green, size: 20]
packet parcel [icon: container, shape: square, color: teal, size: 26]

motion beat 500ms
  at 40% [scale: 1.08]

shop "Shop" [tech: react]
orders "Orders" [tech: nestjs]
bank "Bank" [icon: lock]
store "Warehouse" [icon: warehouse]
shop -> orders
orders -> bank
orders -> store

animate scene
  step : "1. A person buys"
    send order shop -> orders [over: 1200ms]
      play beat on orders
  step : "2. The bank says yes"
    send order orders -> bank
      send receipt bank -> orders [delay: 300ms]
        set orders [stroke: green, weight: 3]
  step : "3. Three boxes leave" hold 4s
    send parcel orders -> store [count: 3, every: 400ms]
      play beat on store
```

![An order travels from the shop to the orders service and to the bank; a receipt comes back, a border turns green, and three packets go to the warehouse](../images/en/recipes-packets.svg)

To make it yours, change the boxes first, then the names in each `send`. Two pieces need a connection between them, or nothing travels. More in [Scenes](scenes.md).

## Show an alarm that pulses

A shadow that grows and goes away looks like an alarm. It pulses four times, a warning goes to the person on call, and then everything is calm:

```oak animated
architecture right format 2

motion alarm 800ms
  at 0% [shadowColor: red, shadowX: 0, shadowY: 0, shadowBlur: 0, shadowOpacity: 0.9]
  at 100% [shadowColor: red, shadowX: 0, shadowY: 0, shadowBlur: 40, shadowOpacity: 0, ease: out]

packet warning [icon: bell, color: red, size: 26]

api "API" [tech: nestjs]
db "Orders" [tech: postgres]
person "Ana" [icon: user, stereotype: "on call"]
api -> db : SQL
db -> person : warns

animate scene
  step : "The database does not answer"
    set db [stroke: red, weight: 3]
    play alarm on db [times: 4]
  step : "Ana gets the warning"
    play alarm on db [times: 3]
    send warning db -> person [over: 1200ms]
      play alarm on person
  step : "She starts it again" hold 3s
    set db [stroke: green, over: 500ms]
```

![A box with a red shadow that grows again and again; a bell travels to Ana, and at the end the border of the box turns green](../images/en/recipes-alarm.svg)

For an alarm that never stops, write it in the piece: `db "Orders" [tech: postgres, motion: alarm]`. Then you need no steps, only the line `animate scene`.

A person who asks for less motion does not see the alarm. If the danger is in the diagram and not only in the story, write `[status: risk]` in the box too.

## Put Oak inside a plugin of one file

Some apps take a plugin as only one script: Obsidian, for example. `oak-format/embedded` has the parts and the layout engine inside. Only the icons are apart:

```ts
import { close, mount, type OakViewer } from 'oak-format/embedded';

export const show = (place: HTMLElement, text: string): OakViewer => mount(place, text);

export const switchOff = (): void => close();
```

- It has `parse`, `validate`, `stringify`, `render`, `mount` and `paint`. It has no `run` and no `<oak-diagram>`.
- `close()` stops the workers. Call it when the app switches your plugin off.
- It is 3 MB, so do not use it in a web page: `oak-format` only downloads what each diagram needs.
- The icons come from jsDelivr when a diagram needs them. Each file is checked with its SHA-256 and is read as data. If one does not come, the drawing has a generic icon and says so in `warnings`.
- `loadIconsWith` changes where the icons come from, and `iconFiles` lists them all. With both, your app can keep them and work without a connection.

## Let an AI agent write .oak

Give it three things:

1. The [cheat sheet](cheat-sheet.md), whole. It is short.
2. The page of the type that you want, for example [sequence](types/sequence.md).
3. These rules:

```text
Answer with one .oak diagram and nothing else.
The first line is the type.
One connection per line, with spaces around the arrow.
Put every text in quotes. Put colours like "#2f6db5" in quotes.
Use only the fields in the cheat sheet. Do not write positions.
Use at most 12 pieces. If you need more, make several pages.
```

Then check what it wrote. If there are errors, send them back. The messages say how to fix each line, so one more turn is often enough.

```ts
import { validate } from 'oak-format';

type Ask = (prompt: string) => Promise<string>;

export async function diagramFrom(ask: Ask, prompt: string, turns = 3): Promise<string> {
  let text = await ask(prompt);
  for (let turn = 1; turn < turns; turn += 1) {
    const problems = await validate(text, { lang: 'en' });
    if (problems.length === 0) return text;
    const list = problems.map(({ line, column, message }) => `${line}:${column} ${message}`).join('\n');
    text = await ask(`${prompt}\n\nYou wrote:\n${text}\n\nFix these errors:\n${list}`);
  }
  return text;
}
```

`ask` is your own function: it sends a text to the model that you use and returns the answer.
