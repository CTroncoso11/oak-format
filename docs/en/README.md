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

And with a look, a transition of your own and an effect, it tells [a change of version](recipes.md#change-a-version-without-a-cut):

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
  step : "Version 1.8 leaves" hold 5s
    hide lb -> v1, v1 -> db [with: draw]
    hide v1 [with: rise, delay: 300ms]
      send visit users -> lb -> v2 -> db [count: 3, every: 300ms, over: 1600ms]
```

![Visits go to version 1.8 of a shop; version 2.0 rises beside it, throws stars and rings when the first visit arrives, and then version 1.8 goes away](../images/en/recipes-release.svg)

## Start

1. [Everything you can do](everything.md): the map, with one line of code for each thing.
2. [Getting started](getting-started.md): put a diagram on a page.
3. [The .oak language](language.md): step by step, from three lines.
4. [Cheat sheet](cheat-sheet.md): everything on one page.

## The thirteen types

| Type | Shows |
|---|---|
| [flow](types/flow.md) | steps and decisions, activity, flow charts, DFD and BPMN |
| [architecture](types/architecture.md) | systems and where they live, C4 and deployment |
| [sequence](types/sequence.md) | who talks to whom, in order |
| [er](types/er.md) | tables and keys, and Chen notation |
| [class](types/class.md) | classes and their members, use cases and components |
| [state](types/state.md) | the states of one thing |
| [gantt](types/gantt.md) | tasks and dates |
| [mindmap](types/mindmap.md) | an idea and its branches |
| [gitgraph](types/gitgraph.md) | branches and merges |
| [chart](types/chart.md) | numbers |
| [wireframe](types/wireframe.md) | sketches of screens |
| [sankey](types/sankey.md) | how an amount is shared out |
| [topic](types/topic.md) | a queue of events and who reads it |

## Make it look good

- [Styles and colours](styles.md)
- [Looks to copy](looks.md)
- [Icons and technologies](icons.md)
- [Layout: positions and routes by hand](layout.md)
- [Free shapes, notes and comments](shapes-and-comments.md)

## Make it move

- [Animation](animation.md)
- [Transitions](transitions.md)
- [Effects](effects.md)
- [Scenes: packets, animations of yours and actions](scenes.md)

## Data and people

- [Data: live tables, charts, meters, heat maps and times](data.md)
- [Touch, scenarios and bodies](interaction.md)

## Write less and share

- [Format 4: values, templates, chains, styles, packages, transitions and effects](format4.md)
- [Packages, `.oakpack` and who wins](packages.md)
- [Several pages and links between them](pages.md)

## Use it in your code

- [Recipes](recipes.md): Markdown sites, CI, your own data, live text, SVG files, finished scenes, AI agents.
- [API reference](api.md)
- [Limits and common errors](limits.md)
