# Free shapes, notes and comments

Three ways to add something that is not part of the diagram. They work in all thirteen types, without indentation.

## Free shapes

```oak
architecture right
api "Orders API" @ 0,60
db "Orders" [tech: postgres] @ 300,60
api -> db : SQL

shape zone1 rect [width: 220, height: 130, color: amber, line: dashed] @ 270,35
shape note1 text "Move this first" [color: amber, fill, width: 150] @ 300,190
shape arrow1 arrow "why?" [color: red, from: note1, to: db] @ 380,190 -> 380,140
```

![Two boxes with a dashed frame, a note and a red arrow on top](../images/en/shapes.svg)

`shape id kind "Text" [attributes] @ x,y`

The kinds you need most are `rect`, `ellipse`, `diamond`, `text` and `arrow`. There are more: `triangle`, `hexagon`, `star`, `cloud`, `cylinder`, `note`, `callout`, `frame`, `person`…

| Field | Values |
|---|---|
| `width`, `height` | the size; without them it comes from the text |
| `color` | `teal`, `green`, `amber`, `red`, `gray`, `blue` or `"#rrggbb"` |
| `fill` | fills it softly; without it you see only the border |
| `line`, `weight` | the same as in [connections](styles.md#connections) |
| `radius` | round corners, 0 to 999 pixels. It works in the shapes that are a box, like `rect`, `table`, `list` or `frame`, and in a `text` with `fill` |
| `z` | which one is in front |
| `group` | shapes with the same group move together in an editor |
| `textColor`, `font`, `fontSize`, `align`, `valign` | the same as in [text](styles.md#text-of-a-piece) |
| `shadow`, `rotate` | the same as in [shadow and turn](styles.md#shadow-and-turn); not in an arrow |
| `motion`, `speed` | only in an arrow: [it moves](animation.md#one-arrow-that-moves) |

An arrow also needs its end: `@ x,y -> x,y`. With `from` and `to` it sticks to two elements and follows them. `route` is `straight` (the default), `ortho` or `curved`. `start` and `end` change its ends, as in the [connections](styles.md#connections).

With [`format 2`](language.md#format-2), a free shape also takes `class`, `opacity`, `dash`, a `weight` with a number, [its own shadow](styles.md#your-own-shadow) and an [animation](scenes.md#your-own-animations) of your own. An arrow takes `headSize` and `travel` too. [This table](styles.md#who-takes-what) says who takes each one.

A turned note and an arrow that moves:

```oak animated
architecture right
api "Orders API" @ 0,0
db "Orders" [tech: postgres] @ 300,0
api -> db : SQL [motion: none]

shape card1 note "Ask Ana first" [color: amber, fill, width: 130, height: 70, rotate: -6, shadow: deep] @ 60,110
shape way1 arrow [color: red, from: card1, to: api, motion: dot] @ 125,110 -> 80,50
```

![Two boxes and a note that leans to the left; a red dot travels from the note to the first box](../images/en/shapes-motion.svg)

The position is required. The point `0,0` is the top left corner of the drawing.

A table, a list and an icon alone:

```oak
flow right format 2
icon box "<svg viewBox='0 0 24 24'><path d='M12 3l8 4v10l-8 4-8-4V7z M4 7l8 4 8-4 M12 11v10' fill='none' stroke='currentColor' stroke-width='2'/></svg>"

pack "Pack the order" @ 0,0
send "Send it" @ 200,0
pack -> send

shape prices table [rows: [[Size, Price], [Small, 3], [Big, 5]], header, radius: 10, width: 140] @ 0,100
shape todo list [rows: [["Close the box"], ["Write the address"]], listStyle: number, width: 160] @ 170,100
shape parcel icon "A parcel" [icon: own:box, color: amber, width: 60, height: 60] @ 370,100
```

![Two steps and, below them, a table of prices, a list with numbers and a drawing of a parcel](../images/en/shapes-more.svg)

- `rows` has the cells, row by row. `header` marks the first row of a table. `listStyle` is `none`, `bullet` or `number`.
- The shape `icon` takes [your own icons](icons.md#your-own-icons) and those of the libraries of products, like `"network:router"`.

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
flow right
pay "Charge the card"
mail "Send the receipt"
pay -> mail

comment c1 "What if the bank does not answer?" [on: pay, by: Ana, at: 2027-01-14T10:00:00Z] @ 300,40
  reply "We try three times." [by: Luis]
```

![Two boxes; the comment is not in the picture](../images/en/shapes-comments.svg)

A comment is part of the text but it is **never drawn**. It is there for editors and for people who review the file.

- `on` is the id of the element that it talks about. It must exist.
- `by` is who writes it and `at` is when. `resolved` closes it.
- Replies go indented below.

For a note that only you read in the text, use `#`.
