# Oak documentation

[Español](../es/README.md)

`.oak` is a small language: you write a few lines and you get a diagram. `oak-format` reads it and draws it.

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

![An online shop with a web and an orders service, its database, and a bank outside](../images/en/readme.svg)

**Try it in the editor.** Open [the editor](https://editor.openarchkit.dev), paste the text, and see the drawing change.

**Install it.** In your project, run:

```sh
npm install oak-format
```

[Getting started](getting-started.md) has the next step: a page with one script, React or Node.

**Find a task.** [Everything you can do](everything.md) shows each thing with one line of code.

A diagram can also show [what happens](scenes.md):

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

![A label that says Order travels from the shop to the bank, the bank becomes green, and a label that says Paid comes back](../images/en/readme-packet.svg)

And with a look, a transition of your own and an effect, it can tell [a change of version](recipes.md#change-a-version-without-a-cut).

## Start

1. [Getting started](getting-started.md): put your first diagram on a page.
2. [Integrations](integrations.md): Obsidian, VS Code, Notion, your AI agent and more.
3. [Everything you can do](everything.md): the map, with one line of code for each thing.
4. [What Oak does not do](what-oak-does-not-do.md): the answer to “can Oak…?”, and another way for each thing.
5. [The .oak language](language.md): step by step, from three lines.
6. [Cheat sheet](cheat-sheet.md): everything on one page.

## Which format do I write?

The number at the end of the first line says which version of the language the file needs. In a new file, write `format 4`, as in `flow right format 4`: it has all of the ones before. Write `format 5` for [the full look](full-look.md), and `format 6` for [elements](elements.md). The table is for old files.

| Format | It adds | It needs |
|---|---|---|
| nothing, or `1` | the thirteen types less two, colours and ready movements | `oak-format` 0.1.0 |
| `2` | names for colours and looks, packets and actions | `oak-format` 0.1.0 |
| `3` | data, touch, scenarios, `sankey` and `topic` | `oak-format` 0.2.0 |
| `4` | values, templates, chains, effects and packages | `oak-format` 0.8.0 |
| `5` | the look of each piece in the thirteen types, the zones and the page | `oak-format` 0.9.0 |
| `6` | elements: boxes with parts and ports | `oak-format` 0.10.0 |

The [editor](https://editor.openarchkit.dev) reads them all. An old file stays as it is: you do not have to change its number. If a program says that it does not understand a format, [update it](limits.md#common-errors).

## The thirteen types

| Type | Shows | Looks like |
|---|---|---|
| [Steps and decisions (flow)](types/flow.md) | steps and decisions, activity, flow charts, DFD and BPMN | ![An order and a question about the stock: yes sends it, no makes it wait](../images/en/thumb-type-flow.svg) |
| [Systems (architecture)](types/architecture.md) | systems and where they live, C4 and deployment | ![A web, and a cloud with a service and its database](../images/en/thumb-type-architecture.svg) |
| [Messages (sequence)](types/sequence.md) | who talks to whom, in order | ![A buyer, a shop and a bank that talk in order](../images/en/thumb-type-sequence.svg) |
| [Tables (er)](types/er.md) | tables and their keys, and Chen notation | ![Two tables with their keys](../images/en/thumb-type-er.svg) |
| [Classes (class)](types/class.md) | classes and their members, use cases and components | ![Two classes: an order, and the items that it has](../images/en/thumb-type-class.svg) |
| [States (state)](types/state.md) | the states of one thing | ![An open order that becomes paid or cancelled](../images/en/thumb-type-state.svg) |
| [Dates (gantt)](types/gantt.md) | tasks and dates | ![Tasks of three stages on a calendar](../images/en/thumb-type-gantt.svg) |
| [Ideas (mindmap)](types/mindmap.md) | an idea and its branches | ![A shop and its four branches](../images/en/thumb-type-mindmap.svg) |
| [Branches (gitgraph)](types/gitgraph.md) | branches and merges of a repository | ![A branch that leaves and comes back](../images/en/thumb-type-gitgraph.svg) |
| [Numbers (chart)](types/chart.md) | bars, lines, areas, parts of a total, and more | ![Bars of orders by day, in two colours](../images/en/thumb-type-chart.svg) |
| [Screens (wireframe)](types/wireframe.md) | a sketch of a screen | ![A sketch of a screen with a menu, a chart and three cards](../images/en/thumb-type-wireframe.svg) |
| [Amounts that split (sankey)](types/sankey.md) | how an amount is shared out | ![Orders of a web and an app that split by payment and by result](../images/en/thumb-type-sankey.svg) |
| [Event queue (topic)](types/topic.md) | a queue of events and who reads it | ![A queue in two parts, with its events and its reader](../images/en/thumb-type-topic.svg) |

## Styles, icons and layout

- [Styles and colours](styles.md): status, palette, names for your looks.
- [Style fields](style-fields.md): the reference, with every field and its values.
- [Looks to copy](looks.md): eleven finished looks.
- [The full look](full-look.md): the background, the zones, the outlines and each piece, in all the types.
- [Elements](elements.md): boxes that you design, with parts and ports.
- [Icons and technologies](icons.md): the logos, and icons of your own.
- [Layout](layout.md): direction, order, and positions and routes by hand.
- [Free shapes](shapes-and-comments.md): arrows, notes, tables and comments, anywhere.

## Animation, transitions and scenes

- [Animation](animation.md): a ready movement for the whole drawing.
- [Transitions](transitions.md): how a piece appears and disappears.
- [Effects](effects.md): a piece that says success, error or alarm.
- [Scenes](scenes.md): packets, texts and camera, step by step.

## Data and touch

- [Data](data.md): live tables, charts, meters, heat maps and times.
- [Touch and scenarios](interaction.md): pieces that answer, buttons with cases, and what a message carries.

## Format 4, packages and pages

- [Format 4](format4.md): values, templates, chains and names for movements.
- [Packages](packages.md): the same look in many files, `.oakpack`, and who wins.
- [Pages](pages.md): several diagrams in one file.

## Use it in your code

- [Recipes](recipes.md): Markdown sites, CI, your own data, live text, SVG files, finished scenes, AI agents.
- [API reference](api.md): each function and its options.
- [Visual review](review.md): what is seen wrong in a drawing, and how to put it right.
- [Limits and errors](limits.md): what a message means, and how big a diagram can be.
