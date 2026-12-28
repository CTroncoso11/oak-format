# oak-format documentation

[Español](../es/README.md)

`.oak` is a small language: you write a few lines and you get a diagram. `oak-format` reads it and draws it.

```oak
architecture right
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

A diagram can also show [what happens](scenes.md):

```oak animated
architecture right format 2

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

## Start

1. [Getting started](getting-started.md): put a diagram on a page.
2. [The .oak language](language.md): step by step, from three lines.
3. [Cheat sheet](cheat-sheet.md): everything on one page.

## The thirteen types

| Type | Shows |
|---|---|
| [flow](types/flow.md) | steps and decisions |
| [architecture](types/architecture.md) | systems and where they live |
| [sequence](types/sequence.md) | who talks to whom, in order |
| [er](types/er.md) | tables and keys |
| [class](types/class.md) | classes and their members |
| [state](types/state.md) | the states of one thing |
| [gantt](types/gantt.md) | tasks and dates |
| [mindmap](types/mindmap.md) | an idea and its branches |
| [gitgraph](types/gitgraph.md) | branches and merges |
| [chart](types/chart.md) | numbers |
| [wireframe](types/wireframe.md) | sketches of screens |
| [sankey](types/sankey.md) | how an amount is shared out |
| [topic](types/topic.md) | a queue of events and who reads it |

## Go further

- [Format 4](format4.md): values, templates, chains, styles based on styles and packages
- [Effects, transitions and burst](effects.md)
- [Packages, `.oakpack` and who wins](packages.md)
- [Styles and colours](styles.md)
- [Icons and technologies](icons.md)
- [Layout: positions and routes by hand](layout.md)
- [Free shapes, notes and comments](shapes-and-comments.md)
- [Several pages](pages.md)
- [Animation](animation.md)
- [Scenes: packets, animations of yours and actions](scenes.md)
- [Data: live tables, charts, meters, heat maps and times](data.md)
- [Touch, scenarios and bodies](interaction.md)

## Use it in your code

- [Recipes](recipes.md): Markdown sites, CI, your own data, live text, SVG files, a path step by step, AI agents.
- [API reference](api.md)
- [Limits and common errors](limits.md)
