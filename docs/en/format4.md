# Format 4

Format 4 is for diagrams that repeat things: values, templates, chains, styles based on styles, packages and named movements. It has all of format 2 and format 3, and it adds ways to write each thing once.

Write `format 4` at the end of the first line, or `[format: 4]` on a `pages` line. It needs `oak-format` 0.8.0 or newer; [the other formats](README.md#which-format-do-i-write) need less.

- [What format 4 solves](#what-format-4-solves)
- [Constants](#constants)
- [Templates](#templates)
- [Chains](#chains)
- [Styles based on styles](#styles-based-on-styles)
- [Packages in a file](#packages-in-a-file)
- [Movements with a name](#movements-with-a-name)
- [Take a file to format 4](#take-a-file-to-format-4)

## What format 4 solves

| The problem | The answer |
|---|---|
| a version or a name is in ten titles, and one is always forgotten | [`value`](#constants) |
| twenty boxes repeat the same four fields | [`template`](#templates) |
| a path of six boxes takes five lines | [chains, `a -> b -> c`](#chains) |
| four styles are the same but for one colour | [`style .b [class: a]`](#styles-based-on-styles) |
| three files must have the same look | [`package`](#packages-in-a-file) |
| each piece appears and fails with the same six actions | [`transition` and `effect`](#movements-with-a-name) |
| a piece must be put out of focus, or lit | [`blur` and `glow`](style-fields.md#blur-and-glow) |

The next four sections have the same diagram twice: first without what format 4 adds, and then with it. The two draw the same picture.

## Constants

**Before.** To change the version, you change three titles:

```oak
architecture right format 4
title "Shop 2.1"

shop "Shop 2.1" [tech: react]
api "API 2.1" [tech: nestjs]
db "Orders of Chile" [tech: postgres]

shop -> api : new order
api -> db : new order
```

**After.** You change one line:

```oak
architecture right format 4
title "Shop {{version}}"

value version "2.1"
value region "Chile"

shop "Shop {{version}}" [tech: react]
api "API {{version}}" [tech: nestjs]
db "Orders of {{region}}" [tech: postgres]

shop -> api -> db : new order
```

![A shop and an API with the version 2.1 in their titles, and a database with the orders of Chile](../images/en/format4-values.svg)

`value name "text"` gives a name to a text, and `{{name}}` puts it where you want.

- It works in titles, subtitles, names of connections, zones, steps and messages, and in the `title`, `kicker` and `lead` of the diagram.
- It does not work in ids, bodies, icons, `tech` or names of styles.
- An unknown name stays as it is written, with a warning. So `{{verzion}}` in the drawing is a letter to correct.
- A value cannot hold another one. `value full "Shop {{version}}"` is an error.

## Templates

**Before.** Each service says the same again, and one of them can be left behind when the look changes:

```oak
architecture right format 4

web "Web" [tech: react]
orders "Orders" [tech: nestjs, stereotype: "team Sales", fill: "#eaf5ff", stroke: "#3b78c9", radius: 12]
prices "Prices" [tech: nestjs, stereotype: "team Sales", fill: "#eaf5ff", stroke: "#3b78c9", radius: 12]
mail "Mail" [tech: go, stereotype: "team Sales", fill: "#eaf5ff", stroke: "#3b78c9", radius: 12]

web -> orders
web -> prices
orders -> mail
```

**After.** The template says it once, and each box says only what is its own:

```oak
architecture right format 4

template service [tech: nestjs, stereotype: "team Sales", fill: "#eaf5ff", stroke: "#3b78c9", radius: 12]

web "Web" [tech: react]
orders "Orders" [as: service]
prices "Prices" [as: service]
mail "Mail" [as: service, tech: go]

web -> orders
web -> prices
orders -> mail
```

![A web app and three pale blue services of the team Sales; the one of the mail has the logo of Go](../images/en/format4-templates.svg)

`template name [fields]` stores fields of a box, and `[as: name]` uses them.

- It takes any field that the box can take: `tech`, `icon`, `stereotype`, `class`, `w`, `h`, `fill`, `stroke`, `shadow`… It cannot have an id, a place or `locked`.
- What the box writes wins: `mail` is a `service` with another technology.
- A box has one template. A template can be based on another one: `template worker [as: service, icon: queue]`.
- The `class` of the template is joined with the one of the box. More in [who wins](packages.md#who-wins).
- It works in the participants of a sequence too: `participant api "API" [as: service]`.

With `format 6`, a template can also have places for texts, icons and ports inside the box: see [Elements](elements.md).

**A template or a style?** A `style` is only a look, and it is also for connections and free shapes. A `template` is what a box **is**: its technology, its icon, its size, and its style too.

## Chains

**Before.** Each arrow is a line, and each id is written twice:

```oak
flow right format 4

order "Order"
check "Check the stock"
pack "Pack it"
send "Send it"
wait "Ask the supplier"

order -> check [weight: 2.6]
check -> pack [weight: 2.6]
pack -> send [weight: 2.6]
check -> wait : no stock
wait -> pack
```

**After.** Each path is a line, as you tell it:

```oak
flow right format 4

order "Order"
check "Check the stock"
pack "Pack it"
send "Send it"
wait "Ask the supplier"

order -> check -> pack -> send [weight: 2.6]
check -> wait : no stock
wait -> pack
```

![An order goes with thick arrows through check, pack and send, and a thin way goes through the supplier](../images/en/format4-chains.svg)

`a -> b -> c : text [fields]` makes one connection for each arrow. The text and the fields go to all of them. When one arrow needs another text, write it on its own line.

- It works in architecture, flow, state, class and er, with any arrow of the type: `a <-> b <-> c`.
- A circle such as `a -> b -> a` is fine.
- In a sequence each message is its own line, so there a chain is an error.
- `stringify` joins neighbour arrows in a chain when they have the same arrow, text and fields.

## Styles based on styles

**Before.** The three styles repeat the form, and only the colours are different:

```oak
architecture right format 4

style .good [radius: 14, shadow: soft, weight: 2.4, fill: "#e4f3e9", stroke: "#2f7d46"]
style .slow [radius: 14, shadow: soft, weight: 2.4, fill: "#fdf0cf", stroke: "#a87200"]
style .down [radius: 14, shadow: soft, weight: 2.4, fill: "#fbe0e3", stroke: "#b23a48"]

web "Web" [tech: react, class: good]
api "Orders" [tech: nestjs, class: slow]
bank "Bank" [icon: payment, stereotype: "no answer", class: down]

web -> api
api -> bank
```

**After.** The form is in one place:

```oak
architecture right format 4

style .state [radius: 14, shadow: soft, weight: 2.4]
style .good [class: state, fill: "#e4f3e9", stroke: "#2f7d46"]
style .slow [class: state, fill: "#fdf0cf", stroke: "#a87200"]
style .down [class: state, fill: "#fbe0e3", stroke: "#b23a48"]

web "Web" [tech: react, class: good]
api "Orders" [tech: nestjs, class: slow]
bank "Bank" [icon: payment, stereotype: "no answer", class: down]

web -> api -> bank
```

![Three boxes with the same round form: a green one, an amber one and a red one](../images/en/format4-styles.svg)

`style .x [class: y]` takes each field of `y` that `.x` does not write itself. It can have up to four levels, and a circle of styles is an error. The details are in [Styles based on others](styles.md#several-styles-and-styles-based-on-others).

## Packages in a file

**The problem.** The three features above write a thing once **in one file**. With three files, you are again changing three things.

A package puts them in a block with a name and a version, and the block is the same in all the files:

```oak
architecture right format 4

package acme/brand 2 [title: "Acme", author: "Acme", license: "MIT"]
  palette teal "#d7eef2" "#0e3b45"
  color brand "#c33c00"
  style .critical [stroke: brand, weight: 3, radius: 12]
  value company "Acme"
  template service [tech: nestjs, class: critical]

shop "{{company}} shop" [tech: react]
api "Orders" [as: service, fill: teal]
db "Orders DB" [tech: postgres, class: critical]

shop -> api -> db : saves
```

![A shop, an API with a pale teal fill and an orange border, and a database with an orange border](../images/en/format4-packages.svg)

- Under the line go `palette`, `color`, `style`, `motion`, `packet`, `icon`, `value`, `template`, `transition` and `effect`, written as in a file.
- Use the names directly. `brand.critical` is the full name, for when two things have the same one.
- The file has a whole copy, so it is drawn without a network. Up to five packages, and 256 KB of them together.

How to make one, share it and change its version is in [Packages](packages.md).

## Movements with a name

**The problem.** In a [scene](scenes.md), ten pieces appear with the same movement, and three pieces fail in the same way. Without a name, each step says it all again.

```oak animated
architecture right format 4

transition drop 700ms
  at 0% [y: -40, blur: 8, opacity: 0]
motion shake 450ms
  at 25% [x: -7]
  at 50% [x: 7]
  at 75% [x: -5]
effect fail target
  play shake on target
  set target [stroke: red, fill: "#fdecec", glow: 12]

packet order "Order" [shape: pill, size: 20]
style node [radius: 12, shadow: soft]

web "Web" [tech: react]
api "Orders" [tech: nestjs]
bank "Bank" [icon: payment, stereotype: "outside"]
web -> api -> bank

animate scene
  step : "The three appear" hold 2500ms
    show web [with: drop]
      show api [with: drop]
      show web -> api [with: draw]
        show bank [with: drop]
        show api -> bank [with: draw]
  step : "The bank fails, and then the service" hold 3500ms
    send order web -> api
      send order api -> bank
        run fail on bank
          run fail on api
```

![A web app, a service and a bank fall into their places, one by one; an order travels to the bank, which shakes and turns red with a light, and then the service does the same](../images/en/format4-movement.svg)

| Line | What it gives a name to | More in |
|---|---|---|
| `transition drop 700ms` | how a piece appears with `show`, and how it disappears with `hide` | [Transitions](transitions.md) |
| `transition pages slide` | how the next [page](pages.md) appears | [Transitions](transitions.md) |
| `effect fail target` | some actions that `run` plays on the piece that you say | [Effects](effects.md) |
| `blur`, `glow` | they are not lines but fields, for `set`, `motion` and `transition` | [Blur and glow](style-fields.md#blur-and-glow) |

## Take a file to format 4

1. Change the number in the first line to 4. The drawing does not change: all that you had goes on in the same way.
2. Join the arrows of each path in a chain.
3. Look for fields that are in three boxes or more, and make a template.
4. Look for texts and colours that are in several places, and make a `value` or a `color`.
5. If another file needs the same, put those lines in a package.

In a lower format, these words are an error or give this warning:

```text
this needs format 4: write format 4 on the first line of the .oak ([format: 4] on a pages line), or "format": 4 at the root of the JSON
```

A program with an older version of the library cannot read a file with `format 4`. The other limits are in [Limits](limits.md).
