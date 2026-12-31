# Free shapes

Three ways to add something that is not part of the diagram: free shapes, notes and comments. They work in all thirteen types, without indentation.

- [Free shapes](#free-shapes)
- [All the shapes](#all-the-shapes)
- [Attributes of some shapes](#attributes-of-some-shapes)
- [Tables, lists, containers and charts](#tables-lists-containers-and-charts)
- [Notes that are part of the diagram](#notes-that-are-part-of-the-diagram)
- [Review comments](#review-comments)

## Free shapes

A free shape goes where you say. Use it to mark, to explain or to frame a part of a diagram.

```oak
architecture right format 4
api "Orders API" @ 0,60
db "Orders" [tech: postgres] @ 300,60
api -> db : SQL

shape zone1 rect [width: 220, height: 130, color: amber, line: dashed] @ 270,35
shape note1 text "Move this first" [color: amber, fill, width: 150] @ 300,190
shape arrow1 arrow "why?" [color: red, from: note1, to: db] @ 380,190 -> 380,140
```

![Two boxes with a dashed frame, a note and a red arrow on top](../images/en/shapes.svg)

`shape id kind "Text" [attributes] @ x,y`

| Field | Values |
|---|---|
| `width`, `height` | the size; without them it comes from the text |
| `color` | `teal`, `green`, `amber`, `red`, `gray`, `blue` or `"#rrggbb"` |
| `fill` | fills it softly; without it you see only the border |
| dark theme | the names of the palette change with the theme; a `"#rrggbb"` colour stays the same, so check that its text can be read |
| `line`, `weight` | the same as in [connections](style-fields.md#lines) |
| `radius` | round corners, 0 to 999 pixels. It works in the shapes that are a box, like `rect`, `table`, `list` or `frame`, and in a `text` with `fill` |
| `fixed` | keeps the proportion of the shape; the drawing can then be larger than the size you write |
| `z` | which one is in front |
| `group` | shapes with the same group move together in an editor; `group: "card/buttons"` is the group `buttons` inside `card` |
| `textColor`, `font`, `fontSize`, `align`, `valign` | the same as in [text](style-fields.md#text) |
| `shadow`, `rotate` | the same as in [shadow and turn](styles.md#shadow-and-turn); not in an arrow |
| `motion`, `speed` | only in an arrow: [it moves](animation.md#one-arrow-that-moves) |

An arrow also needs its end: `@ x,y -> x,y`. With `from` and `to` it sticks to two pieces and follows them, and `exit` and `enter` choose the sides. `route` is `straight` (the default), `ortho` or `curved`. `start` and `end` change its ends, as in the [connections](style-fields.md#lines).

With [`format 2`](language.md#format-2) or higher, a free shape also takes `class`, `opacity`, `dash`, a `weight` with a number, [its own shadow](style-fields.md#your-own-shadow) and an [animation](scenes.md#your-own-animations) of your own. An arrow takes `headSize` and `travel` too. [This table](style-fields.md#who-takes-what) says who takes each one.

A turned note and an arrow that moves:

```oak animated
architecture right format 4
api "Orders API" @ 0,0
db "Orders" [tech: postgres] @ 300,0
api -> db : SQL [motion: none]

shape card1 note "Ask Ana first" [color: amber, fill, width: 130, height: 70, rotate: -6, shadow: deep] @ 60,110
shape way1 arrow [color: red, from: card1, to: api, motion: dot] @ 125,110 -> 80,50
```

![Two boxes and a note that leans to the left; a red dot travels from the note to the first box](../images/en/shapes-motion.svg)

The position is required. The point `0,0` is the top left corner of the drawing.

## All the shapes

There are 53 kinds. Here are 46 of them by family. The other seven (`text`, `arrow`, `icon`, `table`, `list`, `container`, `chart`) are [below](#tables-lists-containers-and-charts).

Basic shapes:

```oak
flow right format 4

shape s0 rect [width: 100, height: 70, color: teal, fill] @ 30,0
shape t0 text "rect" [width: 160, align: center, font: mono] @ 0,110
shape s1 ellipse [width: 100, height: 70, color: teal, fill] @ 200,0
shape t1 text "ellipse" [width: 160, align: center, font: mono] @ 170,110
shape s2 diamond [width: 100, height: 70, color: teal, fill] @ 370,0
shape t2 text "diamond" [width: 160, align: center, font: mono] @ 340,110
shape s3 triangle [width: 100, height: 70, color: teal, fill] @ 540,0
shape t3 text "triangle" [width: 160, align: center, font: mono] @ 510,110
shape s4 right-triangle [width: 100, height: 70, color: teal, fill] @ 710,0
shape t4 text "right-triangle" [width: 160, align: center, font: mono] @ 680,110
shape s5 pentagon [width: 100, height: 70, color: teal, fill] @ 880,0
shape t5 text "pentagon" [width: 160, align: center, font: mono] @ 850,110
shape s6 hexagon [width: 100, height: 70, color: teal, fill] @ 30,145
shape t6 text "hexagon" [width: 160, align: center, font: mono] @ 0,255
shape s7 octagon [width: 100, height: 70, color: teal, fill] @ 200,145
shape t7 text "octagon" [width: 160, align: center, font: mono] @ 170,255
shape s8 parallelogram [width: 100, height: 70, color: teal, fill] @ 370,145
shape t8 text "parallelogram" [width: 160, align: center, font: mono] @ 340,255
shape s9 trapezoid [width: 100, height: 70, color: teal, fill] @ 540,145
shape t9 text "trapezoid" [width: 160, align: center, font: mono] @ 510,255
shape s10 star [width: 100, height: 70, color: teal, fill] @ 710,145
shape t10 text "star" [width: 160, align: center, font: mono] @ 680,255
shape s11 cross [width: 100, height: 70, color: teal, fill] @ 880,145
shape t11 text "cross" [width: 160, align: center, font: mono] @ 850,255
shape s12 heart [width: 100, height: 70, color: teal, fill] @ 30,290
shape t12 text "heart" [width: 160, align: center, font: mono] @ 0,400
shape s13 donut [width: 100, height: 70, color: teal, fill] @ 200,290
shape t13 text "donut" [width: 160, align: center, font: mono] @ 170,400
shape s14 cube [width: 100, height: 70, color: teal, fill] @ 370,290
shape t14 text "cube" [width: 160, align: center, font: mono] @ 340,400
shape s15 cylinder [width: 100, height: 70, color: teal, fill] @ 540,290
shape t15 text "cylinder" [width: 160, align: center, font: mono] @ 510,400
```

![Sixteen basic shapes, from a rectangle to a cylinder, each with its name](../images/en/shapes-basic.svg)

Notes, callouts and people:

```oak
flow right format 4

shape s0 note [width: 100, height: 70, color: teal, fill] @ 30,0
shape t0 text "note" [width: 160, align: center, font: mono] @ 0,110
shape s1 card [width: 100, height: 70, color: teal, fill] @ 200,0
shape t1 text "card" [width: 160, align: center, font: mono] @ 170,110
shape s2 document [width: 100, height: 70, color: teal, fill] @ 370,0
shape t2 text "document" [width: 160, align: center, font: mono] @ 340,110
shape s3 tape [width: 100, height: 70, color: teal, fill] @ 540,0
shape t3 text "tape" [width: 160, align: center, font: mono] @ 510,110
shape s4 callout [width: 100, height: 70, color: teal, fill] @ 710,0
shape t4 text "callout" [width: 160, align: center, font: mono] @ 680,110
shape s5 callout-oval [width: 100, height: 70, color: teal, fill] @ 880,0
shape t5 text "callout-oval" [width: 160, align: center, font: mono] @ 850,110
shape s6 callout-cloud [width: 100, height: 70, color: teal, fill] @ 30,145
shape t6 text "callout-cloud" [width: 160, align: center, font: mono] @ 0,255
shape s7 cloud [width: 100, height: 70, color: teal, fill] @ 200,145
shape t7 text "cloud" [width: 160, align: center, font: mono] @ 170,255
shape s8 lightning [width: 100, height: 70, color: teal, fill] @ 370,145
shape t8 text "lightning" [width: 160, align: center, font: mono] @ 340,255
shape s9 no-symbol [width: 100, height: 70, color: teal, fill] @ 540,145
shape t9 text "no-symbol" [width: 160, align: center, font: mono] @ 510,255
shape s10 stick-figure [width: 100, height: 70, color: teal, fill] @ 710,145
shape t10 text "stick-figure" [width: 160, align: center, font: mono] @ 680,255
shape s11 person [width: 100, height: 70, color: teal, fill] @ 880,145
shape t11 text "person" [width: 160, align: center, font: mono] @ 850,255
```

![Twelve shapes to explain: notes, callouts, a cloud, a lightning, a forbidden sign and two people](../images/en/shapes-talk.svg)

Arrows, braces and frames:

```oak
flow right format 4

shape s0 block-arrow [width: 100, height: 70, color: teal, fill] @ 30,0
shape t0 text "block-arrow" [width: 160, align: center, font: mono] @ 0,110
shape s1 block-arrow-double [width: 100, height: 70, color: teal, fill] @ 200,0
shape t1 text "block-arrow-double" [width: 160, align: center, font: mono] @ 170,110
shape s2 step [width: 100, height: 70, color: teal, fill] @ 370,0
shape t2 text "step" [width: 160, align: center, font: mono] @ 340,110
shape s3 process-arrow [width: 100, height: 70, color: teal, fill] @ 540,0
shape t3 text "process-arrow" [width: 160, align: center, font: mono] @ 510,110
shape s4 brace [width: 100, height: 70, color: teal, fill] @ 710,0
shape t4 text "brace" [width: 160, align: center, font: mono] @ 680,110
shape s5 bracket [width: 100, height: 70, color: teal, fill] @ 30,145
shape t5 text "bracket" [width: 160, align: center, font: mono] @ 0,255
shape s6 swimlane [width: 100, height: 70, color: teal, fill] @ 200,145
shape t6 text "swimlane" [width: 160, align: center, font: mono] @ 170,255
shape s7 group-box [width: 100, height: 70, color: teal, fill] @ 370,145
shape t7 text "group-box" [width: 160, align: center, font: mono] @ 340,255
shape s8 partial-rect [width: 100, height: 70, color: teal, fill] @ 540,145
shape t8 text "partial-rect" [width: 160, align: center, font: mono] @ 510,255
shape s9 frame [width: 100, height: 70, color: teal, fill] @ 710,145
shape t9 text "frame" [width: 160, align: center, font: mono] @ 680,255
```

![Ten shapes: block arrows, process steps, a brace, a bracket and several frames](../images/en/shapes-arrows.svg)

UML:

```oak
flow right format 4

shape s0 subject [width: 100, height: 70, color: teal, fill] @ 30,0
shape t0 text "subject" [width: 160, align: center, font: mono] @ 0,110
shape s1 expansion-region [width: 100, height: 70, color: teal, fill] @ 200,0
shape t1 text "expansion-region" [width: 160, align: center, font: mono] @ 170,110
shape s2 lifeline [width: 100, height: 70, color: teal, fill] @ 370,0
shape t2 text "lifeline" [width: 160, align: center, font: mono] @ 340,110
shape s3 activation [width: 100, height: 70, color: teal, fill] @ 540,0
shape t3 text "activation" [width: 160, align: center, font: mono] @ 510,110
shape s4 destroy [width: 100, height: 70, color: teal, fill] @ 30,145
shape t4 text "destroy" [width: 160, align: center, font: mono] @ 0,255
shape s5 fragment [width: 100, height: 70, color: teal, fill] @ 200,145
shape t5 text "fragment" [width: 160, align: center, font: mono] @ 170,255
shape s6 interaction-frame [width: 100, height: 70, color: teal, fill] @ 370,145
shape t6 text "interaction-frame" [width: 160, align: center, font: mono] @ 340,255
shape s7 gate [width: 100, height: 70, color: teal, fill] @ 540,145
shape t7 text "gate" [width: 160, align: center, font: mono] @ 510,255
```

![Eight UML shapes, such as a lifeline, a fragment and a gate](../images/en/shapes-uml.svg)

## Attributes of some shapes

```oak
flow right format 4

shape a1 block-arrow "right" [width: 120, height: 60, color: teal, fill] @ 0,0
shape a2 block-arrow "left" [direction: left, width: 120, height: 60, color: teal, fill] @ 150,0
shape a3 block-arrow "up" [direction: up, width: 70, height: 90, color: teal, fill] @ 310,0
shape a4 block-arrow "down" [direction: down, width: 70, height: 90, color: teal, fill] @ 400,0
shape s1 process-arrow "1. Order" [width: 130, height: 50, color: amber, fill] @ 500,20
shape s2 step "2. Pay" [width: 130, height: 50, color: amber, fill] @ 630,20
shape s3 step "3. Ship" [width: 130, height: 50, color: amber, fill] @ 760,20

shape b1 brace [direction: right, width: 24, height: 100, color: blue] @ 0,120
shape bt text "these two" [width: 80] @ 34,160
shape k1 bracket [direction: left, width: 24, height: 100, color: blue] @ 130,120
shape w1 swimlane "right" [direction: right, width: 160, height: 100, color: teal] @ 190,120
shape w2 swimlane "down" [direction: down, width: 160, height: 100, color: teal] @ 400,120
shape p1 partial-rect "top, bottom" [sides: [top, bottom], width: 140, height: 100, color: red] @ 580,120
shape p2 partial-rect "left" [sides: [left], width: 140, height: 100, color: red] @ 740,120

shape t1 table [rows: [[Size, Price], [Small, 3], [Big, 5]], header, colWidths: [2, 1], rowHeights: [1, 2, 2], radius: 8, width: 170, height: 130] @ 0,250
shape l1 list [rows: [["To do"], ["Box"], ["Label"]], header, listStyle: bullet, width: 130, height: 90] @ 190,250
shape l2 list [rows: [["Weigh"], ["Pack"], ["Send"]], listStyle: number, width: 130] @ 340,250
shape c1 container "Kitchen" [header, width: 180, height: 130, color: teal, fill] @ 490,250
shape c2 container "No header" [width: 160, height: 130, color: teal, fill] @ 690,250

shape f1 star [width: 90, height: 60, color: amber, fill] @ 0,410
shape f2 star [width: 90, height: 60, color: amber, fill, fixed] @ 130,410
shape x1 ellipse "No fill" [width: 130, height: 60, color: red] @ 260,410
shape x2 ellipse "Dotted" [width: 130, height: 60, color: red, line: dotted, weight: thick] @ 410,410
shape x3 rect "Own colour" [width: 130, height: 60, color: "#7b4fc9", fill, radius: 30] @ 560,410
shape x4 rect "Turned" [width: 130, height: 60, color: green, fill, shadow: hard, rotate: -5] @ 710,410
```

![Block arrows in four directions, process steps, braces, lanes, boxes with only some sides, a table, two lists, two containers and several styles](../images/en/shapes-attributes.svg)

| Attribute | Shapes | Values |
|---|---|---|
| `direction` | `block-arrow`, `block-arrow-double`, `brace`, `bracket`, `step`, `process-arrow`, `swimlane` | `right`, `left`, `up`, `down` |
| `sides` | `partial-rect` | the sides that are drawn: `[top, bottom]` |
| `header` | `table`, `list`, `container` | the first row, or the title, gets a band |
| `rows` | `table`, `list` | the cells, row by row: `[[a, b], [c, d]]` |
| `colWidths`, `rowHeights` | `table`, `list` | one number for each column or row: `[2, 1]` is twice as wide, then normal |
| `listStyle` | `list` | `none`, `bullet` or `number` |
| `icon` | `icon` | one of [your own icons](icons.md#your-own-icons), or one of a library, like `"network:router"` |

Give a `list` with a header a `height` when it has several rows: without it the last row is tight.

The `ports` and `marker` that you see in other pages belong to pieces of a [class diagram](types/class.md) and of a [flow](types/flow.md), not to free shapes.

## Tables, lists, containers and charts

```oak
flow right format 4
icon box "<svg viewBox='0 0 24 24'><path d='M12 3l8 4v10l-8 4-8-4V7z M4 7l8 4 8-4 M12 11v10' fill='none' stroke='currentColor' stroke-width='2'/></svg>"
dataset week "Week"
  columns id number, day text, orders number
  row 1, Mon, 12
  row 2, Tue, 19
  row 3, Wed, 15

shape a text "text" [font: mono] @ 0,40
shape b arrow "arrow" [color: red] @ 70,60 -> 190,60
shape c icon "icon" [icon: own:box, width: 60, height: 60, color: amber] @ 230,20
shape d table [rows: [[table, ""], [a, 1]], header, width: 140] @ 320,20
shape e list [rows: [["list"], ["item"]], listStyle: number, width: 120] @ 480,20
shape f container "container" [header, width: 150, height: 80] @ 620,10
shape g chart "chart" [chart: bar, data: week, by: day, sum: orders, width: 260, height: 180] @ 0,120
shape h table [table: week, rows: 3, show: [day, orders], width: 200, height: 130] @ 290,120
```

![A text, an arrow, an icon, a table, a list, a container, a chart and a table that reads data](../images/en/shapes-data.svg)

- A `container` is a box with a title for other things. It does not hold them: you put them on top with their own positions.
- With [`format 3`](language.md#format-3) or higher, a `chart` reads a [table of data](data.md#a-table-of-data). The brackets have the [kind](types/chart.md#choose-a-kind) and the query: `by`, `sum`, `split` and the rest.
- With `format 3` or higher, a `table` can show the rows of a dataset: `table` names it, `show` picks the columns and `rows` says how many.

A small table, a list and an icon next to a flow:

```oak
flow right format 4
icon box "<svg viewBox='0 0 24 24'><path d='M12 3l8 4v10l-8 4-8-4V7z M4 7l8 4 8-4 M12 11v10' fill='none' stroke='currentColor' stroke-width='2'/></svg>"

pack "Pack the order" @ 0,0
send "Send it" @ 200,0
pack -> send

shape prices table [rows: [[Size, Price], [Small, 3], [Big, 5]], header, radius: 10, width: 140] @ 0,100
shape todo list [rows: [["Close the box"], ["Write the address"]], listStyle: number, width: 160] @ 170,100
shape parcel icon "A parcel" [icon: own:box, color: amber, width: 60, height: 60] @ 370,100
```

![Two steps and, below them, a table of prices, a list with numbers and a drawing of a parcel](../images/en/shapes-more.svg)

## Notes that are part of the diagram

Some types have their own note. The engine places it, so you do not need a position.

| Type | How |
|---|---|
| flow | `note id "Text"`, joined with a connection |
| sequence | `note over a, b : text` |
| state, mind map, wireframe | the attribute `note: "text"` |
| architecture | `note` in a zone, `lines` in a box |

## Review comments

```oak
flow right format 4
pay "Charge the card"
mail "Send the receipt"
pay -> mail

comment c1 "What if the bank does not answer?" [on: pay, by: Ana, at: 2027-01-14T10:00:00Z] @ 300,40
  reply "We try three times." [by: Luis]
```

![Two boxes; the comment is not in the picture](../images/en/shapes-comments.svg)

A comment is part of the text but it is **never drawn**. It is there for editors and for people who review the file.

- `on` is the id of the piece that it talks about. It must exist.
- `by` is who writes it and `at` is when. `resolved` closes it.
- Replies go indented below.

For a note that only you read in the text, use `#`.
