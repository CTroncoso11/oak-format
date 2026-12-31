# Elements

An element is a box that you design: where each text goes, where the icon is, what lines it has, and at which points a connection can end. You write it once, and many boxes use it.

An element is a [template](format4.md#templates) with parts. Write `format 6` at the end of the first line. It needs `oak-format` 0.10.0.

```oak
architecture right format 6

template service [w: 210, h: 92, fill: "#e1ebe5", stroke: "#bfd2c7", radius: 14]
  part icon [kind: icon, x: 12, y: 11, size: 18, icon: server, color: "#2f5d50", fill: "#ffffff", radius: 9]
  part title [x: 52, y: 12, color: "#2f5d50"]
  part sub [x: 52, y: 31, size: 11, color: "#4b695f"]
  part version [at: top-right, x: 12, y: 14, size: 10, sample: "v1"]
  part rule [kind: line, at: bottom, x: 12, y: 32, color: "#bfd2c7"]
  part owner [at: bottom-left, x: 13, y: 8, size: 11]
  part health [kind: status, at: bottom-right, x: 13, y: 12]
  port http [side: left]
  port sql [side: right]

shop "Shop"
orders "Orders" [as: service, stereotype: "NestJS", parts: { version: "v2.1", owner: "Sales team" }]
payments "Payments" [as: service, stereotype: "Go", parts: { version: "v1.8", owner: "Billing team", health: warn }]
base "Database" [tech: postgres]

shop -> orders.http : creates
shop -> payments.http : charges
orders.sql -> base
payments.sql -> base
```

![A shop connected to two green boxes; each has an icon, a name, a technology, a version, a team and a dot of status](../images/en/elements.svg)

- `part name [fields]`, indented below the `template`, is something inside the box.
- `port name [side: right]` is a point on the border. A connection ends there with `box.port`, as in `orders.sql -> base`.
- `parts: { version: "v2.1" }` in the box fills the parts by their name.

It works in `architecture`, `flow`, `state` and `class`.

## The parts

| `kind` | What it is | Its fields |
|---|---|---|
| `text`, or nothing | a text | `w`, `size`, `bold`, `maxLines`, `color`, `fill`, `radius`, `label`, `sample` |
| `icon` | an icon | `icon`, `size`, `color`, `fill`, `radius` |
| `figure` | a drawing behind the others | `figure` (`rect`, `pill` or `circle`), `w`, `h`, `fill`, `stroke`, `radius` |
| `line` | a line; `vertical: true` makes it go down | `w`, `h`, `size`, `color` |
| `status` | a dot of colour | `state` (`ok`, `warn`, `error` or `off`), `size` |

Three names are special: `title` writes the name of the box, `sub` its second line (`stereotype` in architecture, `sub` in flow), and `icon` draws its icon.

`label` is the text of a box that does not say one. `sample` is seen only while you draw the element in the editor.

## The place of a part

`at` is one of nine places: `top-left`, `top`, `top-right`, `left`, `center`, `right`, `bottom-left`, `bottom` and `bottom-right`. `x` and `y` are the distance from that place, inwards. A part keeps its place when the box grows.

A text that does not fit is cut with `…`. A line or a figure without `w` goes from one margin to the other.

`group: heading` joins several parts: in the editor they move as one. It does not change the drawing, and a port does not have it.

## Ports

`side` is `left`, `right`, `top` or `bottom`. `along` is the place on that side, from 0 to 1. Ports that do not say it share the side in equal parts.

If you write the name of a port that does not exist, the connection goes to the box, and a notice tells you.

## Limits

- An element has up to 24 parts and 16 ports.
- An element cannot have another element inside. It can be based on another one: `template worker [as: service]`.
- The names have small letters, numbers and `-`.

In the [editor](https://editor.openarchkit.dev), **Library → Elements** draws them without writing, and it has ten that are ready for software architecture.
