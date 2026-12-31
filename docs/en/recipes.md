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
- [Change a version without a cut](#change-a-version-without-a-cut)
- [Tell an incident on a dark look](#tell-an-incident-on-a-dark-look)
- [Put Oak inside a plugin of one file](#put-oak-inside-a-plugin-of-one-file)
- [Help people write .oak in your editor](#help-people-write-oak-in-your-editor)
- [Let an AI agent write .oak](#let-an-ai-agent-write-oak)

## Show every .oak block of a Markdown site

Write the diagram in a block marked `oak`:

````markdown
```oak
flow right format 4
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
architecture right format 4

web "Web shop"
api "Orders \"v2\""

web -> api
```

![Two services from the list](../images/en/recipes-data.svg)

To learn the shape of the object for any diagram, write a small example and look at it: `parse(text).data`.

## Draw while a person writes

```html
<textarea id="text" rows="8">flow right format 4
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
architecture right format 4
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

In the recipe above, the arrows move. Here something travels: the order goes, the receipt comes back, and then three boxes travel.

```oak animated
architecture right format 4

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
  step : "3. Three boxes travel" hold 4s
    send parcel orders -> store [count: 3, every: 400ms]
      play beat on store
```

![An order travels from the shop to the orders service and to the bank; a receipt comes back, a border turns green, and three packets go to the warehouse](../images/en/recipes-packets.svg)

To make it yours, change the boxes first, then the names in each `send`. Two pieces need a connection between them, or nothing travels. More in [Scenes](scenes.md).

## Show an alarm that pulses

A shadow that grows and disappears looks like an alarm. It pulses four times, a warning goes to the person on call, and then everything is calm:

```oak animated
architecture right format 4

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

## Change a version without a cut

A release, told in four steps. The new version appears with [your own transition](transitions.md#your-own-transition), an [effect](effects.md) says that it is well, and the old one disappears with the same transition backwards. The look is in three `style` lines.

```oak animated
architecture right format 4
iconColor brand

style .card [radius: 14, shadow: soft, weight: 1.8]
style .old [class: card, fill: "#f0eee9", stroke: "#8a8f94"]
style .new [class: card, fill: "#e4f3e9", stroke: "#2f7d46"]
style edge [weight: 2, color: teal]

transition rise 700ms
  at 0% [y: 44, scale: 0.9, opacity: 0, blur: 8]
motion cheer 1200ms [burst: 12, burstFigure: star, burstColor: amber, ripple: 2]
  at 35% [scale: 1.08, ease: out]
effect healthy target
  set target [glow: 14, weight: 3]
  play cheer on target

packet visit [color: amber, size: 14, trail]

users "Customers" [icon: user, stereotype: "on the web", class: card]
lb "Entry" [tech: nginx, class: card]
v1 "Shop 1.8" [tech: docker, class: old]
v2 "Shop 2.0" [tech: docker, class: new]
db "Orders" [tech: postgres, class: card]

users -> lb -> v1 -> db
lb -> v2 -> db

animate scene
  step : "Today everybody uses version 1.8" hold 2500ms
    send visit users -> lb -> v1 -> db [count: 3, every: 300ms, over: 1600ms]
  step : "Version 2.0 comes up beside it" hold 2200ms
    show v2 [with: rise]
      show lb -> v2 [with: draw]
      show v2 -> db [with: draw]
  step : "The first visit goes well" hold 2500ms
    send visit users -> lb -> v2 -> db [over: 1600ms]
      run healthy on v2
  step : "Version 1.8 disappears" hold 5s
    hide lb -> v1, v1 -> db [with: draw]
    hide v1 [with: rise, delay: 300ms]
      send visit users -> lb -> v2 -> db [count: 3, every: 300ms, over: 1600ms]
```

![Visits go to version 1.8 of a shop; version 2.0 rises beside it, throws stars and rings when the first visit arrives, and then version 1.8 disappears](../images/en/recipes-release.svg)

- The new box and its arrows are hidden at the start, because their first action is `show`.
- To use it again, change the names of the boxes. The transition and the effect stay the same.

## Tell an incident on a dark look

Something fails, somebody gets the warning and a replica takes its place. One effect says “broken” and another one says “fixed”.

```oak animated
architecture right format 4
iconColor brand

style node [radius: 14, shadow: soft, weight: 1.8, fill: "#1b2a41", stroke: "#5b7aa8", textColor: "#eef4ff"]
style edge [weight: 2, color: blue]

transition pop 600ms
  at 0% [scale: 0.5, opacity: 0]
  at 70% [scale: 1.08, opacity: 1]
motion shake 500ms
  at 20% [x: -8]
  at 40% [x: 8]
  at 60% [x: -5]
  at 80% [x: 5]
motion calm 1400ms [ripple: 3, shine]
effect fail target
  set target [stroke: red, fill: "#4a1f2b", weight: 3]
  play shake on target
effect recover target
  set target [stroke: green, fill: "#163b2c", weight: 3]
  play calm on target

packet pay "Payment" [shape: pill, color: amber, size: 20]
packet warn [icon: bell, color: red, size: 26]

web "Web" [tech: react]
api "Payments" [tech: nestjs]
db "Main DB" [tech: postgres]
copy "Replica" [tech: postgres]
ana "Ana" [icon: user, stereotype: "on call"]

web -> api -> db
api -> copy
db -> ana

animate scene
  step : "A normal day" hold 2500ms
    send pay web -> api -> db [over: 1600ms]
  step : "The database fails, and Ana knows it" hold 2800ms
    run fail on db
      send warn db -> ana [over: 1200ms]
  step : "The replica takes its place" hold 2500ms
    hide api -> db [with: draw]
    show copy [with: pop]
      show api -> copy [with: draw]
        run recover on copy
  step : "The payments go on" hold 5s
    send pay web -> api -> copy [count: 3, every: 400ms, over: 1600ms]
```

![Dark boxes: payments go to the main database, it shakes and turns red, a bell travels to Ana, a replica pops in and turns green, and the payments go to it](../images/en/recipes-incident.svg)

- The dark look is one line, `style node`. More looks are in [Looks to copy](looks.md).
- `set` stays until the round ends, so the broken database is still red in the last step.

## Put Oak inside a plugin of one file

Some apps take a plugin as only one script: Obsidian, for example. `oak-format/embedded` has the parts and the layout engine inside. Only the icons are apart:

```ts
import { close, mount, type OakViewer } from 'oak-format/embedded';

export const show = (place: HTMLElement, text: string): OakViewer => mount(place, text);

export const switchOff = (): void => close();
```

- It has `parse`, `validate`, `stringify`, `render`, `mount` and `paint`. It has no `run` and no `<oak-diagram>`.
- `close()` stops the workers. Call it when the app switches your plugin off.
- It is 3.4 MB, so do not use it in a web page: `oak-format` only downloads what each diagram needs.
- The icons come from jsDelivr when a diagram needs them. Each file is checked with its SHA-256 and is read as data. If one does not come, the drawing has a generic icon and says so in `warnings`.
- `loadIconsWith` changes where the icons come from, and `iconFiles` lists them all. With both, your app can keep them and work without a connection.

## Help people write .oak in your editor

`oak-format/editor` has what a plugin of a code editor needs: errors with their fixes, suggestions and colours. It draws nothing. It works in a page, in a worker and in Node.

```ts
import { analyze, brandSuggestions, fixLabel, langFrom, opensAlone, suggestAt, tonesOf } from 'oak-format/editor';

langFrom(() => 'en');

export const colours = (text: string) => tonesOf(text);

export const errors = (text: string) =>
  analyze(text).problems.map(({ line, col, message, fixes }) => ({ line, col, message, buttons: fixes.map(fixLabel) }));

export function suggestions(text: string, caret: number, isAsked: boolean) {
  const found = suggestAt(text, caret);
  if (!found || !(isAsked || opensAlone(text, caret, found))) return [];
  return [...found.items, ...brandSuggestions(found)];
}
```

- `langFrom` says the language of the messages, the helps and the labels. Without it, they are in the one of the page, else in Spanish.
- `analyze` also gives `drawable`, the part of the text without errors. `toOak(drawable)` writes it, so you can draw it while a person writes.
- `opensAlone` says if the list opens without being asked for. Add `{ whileWriting: true }` to open it also in the middle of a word.
- `readBlock`, `isOakText` and `isOakFence` read an `oak` block of a note: its own text, or `file: maps/shop.oak` and maybe `page: plan`.
- `pagesOf` lists the pages of the data that `parseOak` or `analyze` gives. `searchBrands` looks for a logo. `knownNames` gives the names that a field can have.
- It is 1.1 MB, 0.3 MB compressed, because it knows the name of every icon. It downloads nothing.

## Let an AI agent write .oak

Give it three things:

1. The [cheat sheet](cheat-sheet.md), whole. It is short.
2. The page of the type that you want, for example [sequence](types/sequence.md).
3. These rules:

```text
Answer with one .oak diagram and nothing else.
The first line is the type, then "format 4": flow right format 4.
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
