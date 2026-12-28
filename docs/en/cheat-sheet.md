# Cheat sheet

The words of the .oak language on one page, to look up what you do not remember.

## Every diagram

```oak
flow right                       # type and direction: right or down
aspect 2                         # width / height
a "Text" [status: prop] @ 0,0    # id "Text" [attributes] and, only if you need it, @ x,y
b "Text" [fill: "#e0f2fe", shadow: deep] @ 240,0  # a free colour
a -> b : label [dashed, blue]    # one connection per line, spaces around the arrow

shape s1 text "Look here" [color: red] @ 240,90
comment c1 "Not drawn" [on: a] @ 0,0
animate build                    # shows it step by step, in the order of these lines
  step a
  step a -> b : "Text below" hold 2s
```

![The result of the lines above](../images/en/cheat-sheet.svg)

| I want | I write |
|---|---|
| one way, both ways | `a -> b`, `a <-> b` |
| something planned, a danger | `[status: prop]`, `[status: risk]` |
| a dashed, thick or curved line | `[dashed]`, `[thick]`, `[curved]` |
| a colour from the palette | `teal`, `green`, `amber`, `red`, `gray`, `blue` |
| a free colour | `#rrggbb` or `#rgb`, with or without quotes |
| a [transparent](styles.md#transparent-colours) colour, only in `fill`, `fillTo` and `stroke` | `#rrggbbaa` or `#rgba` |
| a name for a colour | `format 2` on the first line, then `color brand "#c33c00"` and `[fill: brand]` |
| one look for many pieces | `format 2` on the first line, then `style .critical [fill: "#fff1e8", weight: 2.4]` and `[class: critical]` |
| a shadow: `none`, `soft`, `deep`, `hard` | `[shadow: deep]` |
| a turned piece, in degrees | `[rotate: -8]` |
| an arrow that moves: `dashes`, `dot`, `glow`, `none` | `[motion: dot]` |
| how fast it moves: `slow`, `normal`, `fast` | `[motion: dot, speed: fast]` |
| steps, with a text below | `animate build` or `animate walkthrough 8s once`, then `step a -> b : "Text"` |
| packets that travel, boxes that change | [a scene](#a-scene) |
| an icon | `[tech: postgres]`, `[icon: db]`, `[icon: "si:github"]` |
| a line break in a text | `"one\ntwo"` |
| a note only for me | `# text` |
| a reserved word as an id | `node title "Title"` |

## A scene

```oak animated
flow right format 2                    # format 2 goes on the first line
packet order "Order" [color: amber]    # what travels
motion beat 500ms                      # an animation of yours
  at 50% [scale: 1.1]                  # how it looks at half of its time
a "Shop"
b "API"
c "Orders"
a -> b
b -> c

animate scene                          # only what is below moves
  step : "Text below" hold 5s
    send order a -> b -> c [over: 2s]  # first this
      play beat on c                   # when it arrives
      set c [fill: green, over: 1s]    # together with the line above
```

![An order goes through three boxes; at the end, the last one beats and turns green](../images/en/cheat-sheet-scene.svg)

| I want | I write |
|---|---|
| one after another, or together | more indented, or with the same indentation |
| to wait a little, to take longer | `[delay: 500ms]`, `[over: 2s]`, always with `s` or `ms` |
| three packets | `send order a -> b [count: 3, every: 400ms]` |
| a packet that passes all the time | `a -> b [carry: order, every: 900ms]` |
| a piece that moves all the time | `a "Shop" [motion: beat]` |
| to make something appear or go away | `show c, b -> c [with: grow]`, `hide a [with: fade]` |
| how it appears | `fade`, `grow`, `draw` for a line, `slide-left`, `slide-right`, `slide-up`, `slide-down` |
| how it starts and stops | `[ease: out]`: `linear`, `in`, `out`, `smooth`, `back` |
| the shape of a packet | `[shape: pill, size: 20]`: `circle`, `square`, `diamond`, `hexagon`, `pill`, `none` |
| a packet with an icon, or with a trail | `[icon: mail]`, `[trail]` |
| an icon of mine | `icon box "<svg viewBox='0 0 24 24'>…</svg>"`, then `[icon: own:box]` |

More in [Scenes](scenes.md).

## Data and touches

They need `format 3` on the first line.

| I want | I write |
|---|---|
| a table of data | `dataset orders`, and indented `columns id number, state text` and `row 1, paid` |
| a box with its rows | `db "Orders" [table: orders, rows: 5]` |
| a chart from the table | `data orders [by: product, sum: total]` |
| a meter | `api "API" [meter: cpu, value: 40, warn: 70, crit: 85, max: 100, unit: "%"]` |
| colours by value | `heat latency [data: day, on: service, time: hour]` |
| the time of a call | `a -> b [latency: 40ms]` |
| an endpoint | indented below its box, `endpoint new POST /orders [status: 201]` |
| what a touch does | `on tap api`, and indented the actions |
| a case with its end | `scenario ok "It works" [expect: 201]`, and indented its steps |
| a datum on a box or with the packets | in the scenario, `data stock: 3 [on: db]` or `data total: 46 [travels: true]` |
| that datum changes | `value stock 2`, in a step |
| what a message carries | `body order json """`, the text, `"""`, and then `a -> b [body: order]` |
| a value that nobody sees | below its packet, `token: "abc" [private]` |

More in [Data](data.md) and in [Touch, scenarios and bodies](interaction.md).

## Each type

| Type | Main lines |
|---|---|
| [flow](types/flow.md) | `start`, `end`, `a "Action"`, `ok? "Decision"`, `lane id "Title"` |
| [architecture](types/architecture.md) | `api "API" [tech: nestjs]`, `zone id "Title"` |
| [sequence](types/sequence.md) | `actor a "Ana"`, `a -> b : call`, `a ->> b : message`, `b --> a : answer`, `alt "x"` … `else "y"` … `end` |
| [er](types/er.md) | `entity users`, indented `id uuid [pk]`, `users \|\|..o{ orders` |
| [class](types/class.md) | `class Order`, indented `+total(): Money`, `A --\|> B`, `A *-- B`, `A --> B` |
| [state](types/state.md) | `state open "Open"`, `choice ok`, `open -> paid : pay` |
| [gantt](types/gantt.md) | `section "Build"`, indented `api "API" [start: 2027-01-04, duration: 2w]`, `web "Web" [after: api, duration: 1w]` |
| [mindmap](types/mindmap.md) | `root Idea`, indented branches |
| [gitgraph](types/gitgraph.md) | `commit Message`, `branch x`, `checkout main`, `merge x` |
| [chart](types/chart.md) | `chart bar`, `categories Jan, Feb`, `series Sales 12, 19` |
| [wireframe](types/wireframe.md) | `screen "Login"`, indented `input Email`, `button Enter [variant: primary]` |
| [sankey](types/sankey.md) | `sankey right format 3`, `web "Web"`, `web -> paid : 120` |
| [topic](types/topic.md) | `topic orders "Orders" format 3`, `partitions 3`, `event Ana "created"`, `group mail "Mail"` |
| [several pages](pages.md) | `pages "Title"`, `page id "Name"` with a diagram indented |

## In a web page

```html
<script src="oak/oak-format.js"></script>
<pre class="oak">
flow right
a "Order"
b "Paid"
a -> b
</pre>
```

Here `oak` is the folder `dist` of the package. To make a diagram move from the start, write `<pre class="oak" data-animated>`.

In code: `parse`, `validate`, `stringify`, `render`, `mount`, `run`, `paint`. See the [API](api.md).
