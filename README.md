# oak-format

[Español](https://openarchkit.dev/es/docs/)

`.oak` is a small language for diagrams. You write a few lines of text and you get a drawing. `oak-format` is the engine: it reads the text, checks it and draws it in any web page or in Node.

![The visits of a shop go up, its database gives out, the person on call gets the alarm and moves the traffic to the replica](https://raw.githubusercontent.com/CTroncoso11/oak-format/main/gallery/black-friday.svg)

That picture is [a text file](https://github.com/CTroncoso11/oak-format/blob/main/gallery/black-friday.oak): the meters, the alarm and the packets are part of the language. Start with something smaller.

You write this, and you get the picture below it:

```oak
architecture right format 4
iconColor brand

zone shop "Online shop"
  web "Web" [tech: react]
  api "Orders" [tech: nestjs]
db "Data" [tech: postgres]
bank "Bank" [variant: ext, icon: payment]

web -> api : new order
api -> db : saves
api -> bank : charges [async]
```

![An online shop with a web and an orders service, its database, and a bank outside](https://openarchkit.dev/docs/images/en/readme.svg)

You never say where things go. The engine places them.

And a diagram can show what happens. Here an order travels to the bank, and the answer comes back:

```oak animated
architecture right format 4

packet order "Order" [color: amber, shape: pill, size: 20]
packet paid "Paid" [color: green, shape: pill, size: 20]

shop "Shop" [icon: store]
bank "Bank" [icon: lock]
shop -> bank : charge the card

animate
  step : "The order goes to the bank" hold 2s
    send order shop -> bank
      set bank [fill: "#e4f3e9", stroke: green]
  step : "The bank says yes" hold 3s
    send paid bank -> shop
```

![A label that says Order travels from the shop to the bank, the bank becomes green, and a label that says Paid comes back](https://openarchkit.dev/docs/images/en/readme-packet.svg)

In your page it waits for its play button. To make it start at once, write `<pre class="oak" data-animated>`. In code it is `render(text, { animated: true })`. More in [Play it](https://openarchkit.dev/docs/animation/#play-and-stop-an-animation).

## Gallery

All of these are text, and most of them move. Copy one and change it.

**Data that changes.** The message opens, the table gets a row, and the charts and the counter follow. [Text](https://github.com/CTroncoso11/oak-format/blob/main/gallery/live-order.oak)

![An order enters the API and is saved, and the table, two charts and a counter change](https://raw.githubusercontent.com/CTroncoso11/oak-format/main/gallery/live-order.svg)

**From the click to your door.** Packets with their own icons and colours, and your own SVG inside a box. [Text](https://github.com/CTroncoso11/oak-format/blob/main/gallery/parcel.oak)

![An order is paid and prepared, and three boxes travel by truck to a home](https://raw.githubusercontent.com/CTroncoso11/oak-format/main/gallery/parcel.svg)

**A new version, without a cut.** Pieces appear, take the traffic and disappear. [Text](https://github.com/CTroncoso11/oak-format/blob/main/gallery/deploy.oak)

![Version 2 appears beside version 1, takes its traffic, and version 1 disappears](https://raw.githubusercontent.com/CTroncoso11/oak-format/main/gallery/deploy.svg)

**What each message carries.** A person opens a message and reads its JSON, its SQL or its XML. [Text](https://github.com/CTroncoso11/oak-format/blob/main/gallery/payment.oak)

![An order, a charge and a receipt travel between a client, an API, a database and a bank](https://raw.githubusercontent.com/CTroncoso11/oak-format/main/gallery/payment.svg)

**Events and their readers.** A group stops, stays behind and catches up. [Text](https://github.com/CTroncoso11/oak-format/blob/main/gallery/events.oak)

![Events enter three partitions while two groups read them](https://raw.githubusercontent.com/CTroncoso11/oak-format/main/gallery/events.svg)

**Four purchases, four answers.** Each scenario gets its own button. Here it is in Obsidian: [Text](https://github.com/CTroncoso11/oak-format/blob/main/gallery/checkout.oak)

![A note of Obsidian with the buttons of four scenarios, while one of them plays](https://raw.githubusercontent.com/CTroncoso11/oak-obsidian/main/screenshots/desktop-3.png)

**Where the money goes, and where it feels slow.** A [Sankey diagram](https://github.com/CTroncoso11/oak-format/blob/main/gallery/money.oak) and a [heat map](https://github.com/CTroncoso11/oak-format/blob/main/gallery/slow.oak) on an architecture.

![Money flows from ads, search and mail to paid, pending and refused](https://raw.githubusercontent.com/CTroncoso11/oak-format/main/gallery/money.svg)

![An architecture in which the slowest services have the strongest colour](https://raw.githubusercontent.com/CTroncoso11/oak-format/main/gallery/slow.svg)

## Integrations

oak-format is the engine of all of them: the same text draws the same picture everywhere.

| Where | State |
|---|---|
| [Obsidian](https://community.obsidian.md/plugins/oak-diagrams) | **Ready**: the plugin [Oak Diagrams](https://github.com/CTroncoso11/oak-obsidian) draws `oak` blocks and `.oak` files, on desktop and mobile |
| Web pages, React and Node | **Ready**: in this package, see [Getting started](https://openarchkit.dev/docs/getting-started/) |
| Markdown sites and CI | **Ready**: see [Recipes](https://openarchkit.dev/docs/recipes/) |
| [VS Code](https://marketplace.visualstudio.com/items?itemName=ctroncoso.oak-diagrams) | **Ready**: the extension [Oak Diagrams](https://github.com/CTroncoso11/oak-vscode) shows the drawing beside the text |
| Notion | **Ready** from the [editor](https://editor.openarchkit.dev): you paste the link of the diagram with `/embed` |
| Confluence and Jira | Planned. They need a build without the pieces that come from draw.io, because its licence does not allow them there |

How to set up each one: [Integrations](https://openarchkit.dev/docs/integrations/). Do you need another one? [Open an issue](https://github.com/CTroncoso11/oak-format/issues). To make your own, start with [a plugin of one file](https://openarchkit.dev/docs/recipes/#put-oak-inside-a-plugin-of-one-file). For errors, suggestions and colours while a person writes, use [`oak-format/editor`](https://openarchkit.dev/docs/recipes/#help-people-write-oak-in-your-editor).

## Quick start

```sh
npm install oak-format
```

For a page without tools, copy the folder `node_modules/oak-format/dist` to your site with the name `oak`, and write a page:

```html
<!doctype html>
<html lang="en">
  <meta charset="utf-8">
  <pre class="oak">
flow right format 4
order "Take the order"
pay "Charge the card"
order -> pay
  </pre>
  <script src="oak/oak-format.js"></script>
</html>
```

Open the page from a web server, not as a file. For a test on your computer, `npx serve` in the folder of the page is enough.

In code:

```ts
import { render } from 'oak-format';

const { svg } = await render(`flow right format 4
order "Take the order"
pay "Charge the card"
order -> pay`);
```

npm, React, the `<oak-diagram>` element and Node: see [Getting started](https://openarchkit.dev/docs/getting-started/).

## What it can draw

| Flow | Git | Mind map |
|:---:|:---:|:---:|
| [![Flow](https://openarchkit.dev/docs/images/en/type-flow.svg)](https://openarchkit.dev/docs/types/flow/) | [![Git](https://openarchkit.dev/docs/images/en/type-gitgraph.svg)](https://openarchkit.dev/docs/types/gitgraph/) | [![Mind map](https://openarchkit.dev/docs/images/en/type-mindmap.svg)](https://openarchkit.dev/docs/types/mindmap/) |

| Wireframe | Chart | Gantt |
|:---:|:---:|:---:|
| [![Wireframe](https://openarchkit.dev/docs/images/en/type-wireframe.svg)](https://openarchkit.dev/docs/types/wireframe/) | [![Chart](https://openarchkit.dev/docs/images/en/type-chart-donut.svg)](https://openarchkit.dev/docs/types/chart/) | [![Gantt](https://openarchkit.dev/docs/images/en/type-gantt.svg)](https://openarchkit.dev/docs/types/gantt/) |

[Flow](https://openarchkit.dev/docs/types/flow/) · [architecture](https://openarchkit.dev/docs/types/architecture/) · [sequence](https://openarchkit.dev/docs/types/sequence/) · [ER](https://openarchkit.dev/docs/types/er/) · [class](https://openarchkit.dev/docs/types/class/) · [state](https://openarchkit.dev/docs/types/state/) · [Gantt](https://openarchkit.dev/docs/types/gantt/) · [mind map](https://openarchkit.dev/docs/types/mindmap/) · [git graph](https://openarchkit.dev/docs/types/gitgraph/) · [chart](https://openarchkit.dev/docs/types/chart/) · [wireframe](https://openarchkit.dev/docs/types/wireframe/) · [sankey](https://openarchkit.dev/docs/types/sankey/) · [topic](https://openarchkit.dev/docs/types/topic/)

All of them can appear [step by step](https://openarchkit.dev/docs/animation/), with a text for each step. And a [scene](https://openarchkit.dev/docs/scenes/) says what travels and what changes, as in the example above.

## What a person can do in it

| In the file | In your page |
|---|---|
| [`on tap api`](https://openarchkit.dev/docs/interaction/#touch-a-piece) | a touch, a click or Enter on the piece plays what it does |
| [`scenario`](https://openarchkit.dev/docs/interaction/#scenarios-several-stories) | a person chooses a case and sees if it ends as expected |
| [`body`](https://openarchkit.dev/docs/interaction/#bodies-what-a-message-carries) | a touch on the arrow opens the JSON, the SQL or the CSV as text, tree or table; private values are `•••` |
| [`heat … time`](https://openarchkit.dev/docs/data/#a-heat-map) | a slider goes from one moment to another |
| [`dataset`](https://openarchkit.dev/docs/data/) | live tables, charts and meters change while the scene plays |

They need `format 3` or higher on the first line. The code for them loads only with the first diagram that uses them.

## Build and test

This repository is the home of the code that reads and draws `.oak`. From a checkout:

```sh
npm ci
npm run build
npm run check
```

`npm run engine:watch -- <folder>` watches the engine and writes its build into that folder's `node_modules/oak-format`.

`oak-format/engine/*` is for the Oak editor. It has no promise to stay equal between versions.

## Documentation

- [Getting started](https://openarchkit.dev/docs/getting-started/)
- [The .oak language](https://openarchkit.dev/docs/language/), step by step
- [Format 4](https://openarchkit.dev/docs/format4/): values, templates, chains and packages
- [Effects, transitions and burst](https://openarchkit.dev/docs/effects/)
- [Packages](https://openarchkit.dev/docs/packages/)
- [Data](https://openarchkit.dev/docs/data/), and [touch, scenarios and bodies](https://openarchkit.dev/docs/interaction/)
- [Cheat sheet](https://openarchkit.dev/docs/cheat-sheet/): the language on one page
- [Recipes](https://openarchkit.dev/docs/recipes/): Markdown sites, CI, your own data, SVG files, a path step by step, AI agents
- [API reference](https://openarchkit.dev/docs/api/)
- [Limits and errors](https://openarchkit.dev/docs/limits/)
- [Everything else](https://openarchkit.dev/docs/)

## Licence

oak-format is open source, under the [Apache-2.0](https://www.apache.org/licenses/LICENSE-2.0) licence: use it, change it and put it in your own products, also in the ones that you sell. If you give a copy to other people, keep the files `LICENSE` and `NOTICE`, and say what you changed. Your diagrams are yours, and they need no attribution.

The editor of [Oak](https://openarchkit.dev) is another program, open-arch-kit, under PolyForm Shield 1.0.0. It lives in another repository.

The work of other people that is inside, with its licences, is in `dist/THIRD_PARTY.md`. The brand and product icons belong to their owners. The shapes that come from draw.io may not go in Atlassian products (Jira, Confluence).
