# The .oak language

The `.oak` language is plain text. One line is one thing. This page starts with three lines and adds one idea at a time.

- [Your first diagram](#your-first-diagram)
- [Pieces](#pieces)
- [Connections](#connections)
- [Attributes](#attributes)
- [Indentation](#indentation)
- [Comments](#comments)
- [Quotes](#quotes)
- [Lines about the whole diagram](#lines-about-the-whole-diagram)
- [Format 2](#format-2)
- [Format 3](#format-3)
- [Format 4](#format-4)
- [Ids and reserved words](#ids-and-reserved-words)

## Your first diagram

```oak
flow right format 4
cart "Cart"
pay "Payment"
cart -> pay
```

![Two boxes, Cart and Payment, joined by an arrow](../images/en/language-first.svg)

1. The **first line** is the type of the diagram. `flow` is one of [thirteen types](README.md#the-thirteen-types).
2. Each next line makes a **piece**: an id and a text. A piece is each thing of the drawing, such as a box, a table or a person.
3. `cart -> pay` joins two pieces.

You never say where things go. The engine places them.

## Pieces

```oak
flow right format 4
start
check "Check the stock"
decision enough "Enough?"
end sold
end waiting

start -> check
check -> enough
enough -> sold : yes
enough -> waiting : no
```

![A start dot, an action, a decision with two exits and two ends](../images/en/language-pieces.svg)

- Write a piece as `id "Text"`. You use the id in connections. People see the text.
- A word before the id gives the kind of the piece: `decision enough "Enough?"`.
- `start` and `end` can go alone. Then the id is the same word.

The words that go before the id depend on the type. Each [type page](README.md#the-thirteen-types) lists them.

## Connections

```oak
architecture right format 4
web "Web"
api "API"
db "Database"
bank "Bank"

web -> api : orders and payments
api <-> db
api -> bank : charges [risk]
```

![Four boxes with a labelled arrow, a two-way arrow and a red arrow](../images/en/language-connections.svg)

- `a -> b` goes one way. `a <-> b` goes both ways.
- The text after `:` is the label. It needs no quotes.
- Put **spaces around the arrow**: `a -> b`, never `a->b`.
- Write **one connection per line**. A chain like `a -> b -> c` is an error, unless the file has [`format 4`](#format-4).

Sequence, class and entity–relationship diagrams have more arrows. See their pages.

## Attributes

```oak
architecture right format 4
api "Orders API" [tech: nestjs, lines: ["3 copies", "port 8080"], status: exist]
db "Orders" [tech: postgres, box3d]
api -> db : SQL [line: dashed, color: blue]
```

![An API box with an icon and two small lines, a 3D database box and a dashed blue arrow](../images/en/language-attributes.svg)

Attributes go in `[…]` at the end of the line, with commas between them. There are two forms:

| Form | Example | Meaning |
|---|---|---|
| `key: value` | `tech: nestjs` | sets a field |
| a word alone | `box3d` | turns a field on |
| a word alone | `[risk]`, `[dashed]`, `[pk]` | the value of the only field that knows that word |

If two fields know the word, the engine asks you to write the key. For example, `prop` in an architecture piece can be `status: prop` or `variant: prop`.

A value can be:

| Value | Example |
|---|---|
| a word or a number | `right`, `2w`, `240`, `-12.5` |
| text in quotes | `"port 8080"` |
| yes or no | `true`, `false`, `on`, `off` |
| a list | `[a, "b c"]` |
| a time, in milliseconds or seconds | `800ms`, `2s` |

## Indentation

```oak
architecture right format 4
zone cloud "Cloud" [kind: gcp]
  api "API"
  zone data "Data"
    db "Database" [tech: postgres]
api -> db
```

![A cloud zone with an API and an inner zone with a database](../images/en/language-indentation.svg)

A line with more spaces than the line above is **inside** it. Zones, lanes, columns of a table, members of a class, branches of a mind map: all work this way.

Use 2 or 4 spaces, but always the same number. A tab counts as 4 spaces.

## Comments

```oak
# Everything after a # is a note for you
flow right format 4
a "Write C# code"   # this one too
b "Ship it"
a -> b
```

![Two boxes; the notes are not drawn](../images/en/language-comments.svg)

A `#` starts a comment only at the start of a word. So `C#` is safe. Inside quotes, `#` is always text, and `[fill: #e0f2fe]` is a colour.

These notes stay in the text only. To pin a note on a diagram for other people, see [review comments](shapes-and-comments.md#review-comments).

## Quotes

```oak
flow right format 4
a "Say \"hi\" [today]"
b "First line\nsecond line"
a -> b : "50 % #1"
```

![Texts with quotes, brackets, a line break and a hash sign](../images/en/language-quotes.svg)

Write quotes when the text has one of these: `"`, `[`, `]`, `{`, `}`, `#`, `@`. Also when it starts with an arrow, `-`, `*` or `:`. In an attribute, also when the value has spaces or commas.

Inside quotes, `\"` is a quote, `\\` is a backslash and `\n` is a new line.

A free colour works with quotes and without them: `[fill: "#e0f2fe"]` and `[fill: #e0f2fe]` are the same. `#fc0` is short for `#ffcc00`.

If you are not sure, use quotes. They are never wrong around a text.

## Lines about the whole diagram

These lines go at the start, without indentation. All are optional.

| Line | What it does |
|---|---|
| `title "Orders"` | the title |
| `kicker "04 · Design"` | a small text above the title |
| `lead "How an order moves."` | one or two sentences below the title |
| `aspect 2.4` | the width divided by the height that you want; it breaks long rows |
| `iconColor brand` | logos in their own colours; the default is `theme` |
| `legend off` | hides the legend |
| `lang en` | the language of the words that the engine writes, `en` or `es` |
| `set key: value` | any field without its own line |

The direction goes on the first line: `flow right` or `flow down`. The default is `right`.

The format goes on the first line too, after the direction: `flow right format 4`.

A line that is on or off can go alone: `workdays` is on, `workdays off` is off.

A page shows `title`, `kicker`, `lead` and the legend around the drawing. They are **not** part of the SVG file: see [Limits](limits.md#what-the-svg-does-not-have).

## Format 2

```oak animated
flow right format 4

color brand "#c33c00"
style .money [stroke: brand, weight: 3]
packet coin "$" [color: brand, size: 22]

shop "Shop"
bank "Bank" [class: money]
shop -> bank : pays every day [carry: coin]
```

![A shop and a bank with a thick orange border; an orange coin travels from the shop to the bank again and again](../images/en/language-format.svg)

In your page the coin waits for the play button. To make it start at once, write `<pre class="oak" data-animated>`. More in [Play it](animation.md#play-and-stop-an-animation).

From `format 2` on, the language has a second part: the things that you define yourself. First you give them a name, each on its line and without indentation. Then you use the name.

| Line | What you define | You use it with | Read |
|---|---|---|---|
| `color brand "#c33c00"` | a colour | `[fill: brand]` | [styles](styles.md#your-own-colours-and-styles) |
| `style .money [stroke: brand]` | a look | `[class: money]` | [styles](styles.md#your-own-colours-and-styles) |
| `motion beat 500ms`, with lines `at 50% [scale: 1.1]` below | an animation | `[motion: beat]`, `play beat on bank` | [scenes](scenes.md#your-own-animations) |
| `packet coin "$"` | something that travels | `[carry: coin]`, `send coin shop -> bank` | [scenes](scenes.md#packets) |
| `icon box "<svg …>"` | an icon | `[icon: own:box]` | [icons](icons.md#your-own-icons) |

These five lines need it, and so do:

- the [style fields](style-fields.md) beyond the basic ones, like `radius`, `opacity` or a `weight` with a number;
- the names of the palette in the `fill` and the `stroke` of a piece;
- the `color` and the `weight` of a relation of er or class;
- the [actions](scenes.md#the-actions-of-a-step) inside a step, like `send` and `play`, and `animate scene`.

If you forget it, the error says: “this needs format 2”. Everything else works without it, and a file that does not have it stays as it always was.

- After `2` comes [`3`](#format-3), which adds data and touches, then [`4`](#format-4), which adds values, templates, chains and packages, and then [`5`](#format-5), which adds the look of everything. [Which format do I write?](README.md#which-format-do-i-write) says what version of `oak-format` each one needs.
- In a file with several [pages](pages.md), the format goes once, on the `pages` line: `pages "Shop" [format: 4]`.
- A name has small letters without accents, numbers and `-`, and it starts with a letter. A colour and a packet can have the same name.

## Format 3

```oak
architecture right format 4
client "Client"
api "API"
client -> api : POST /orders [latency: 40ms, body: order]
body order json "{ \"id\": 7 }"
on tap api
  camera api [zoom: 1.6]
```

`format 3` has all of format 2, and also data and things that a person can touch:

| Line | What it is | Read |
|---|---|---|
| `dataset orders`, with `columns` and `row` below | a table of data | [data](data.md#a-table-of-data) |
| `trace "GET /home"`, with calls below | how long the calls take together | [data](data.md#times-and-traces) |
| `heat latency [data: day, on: service]` | boxes painted by a number | [data](data.md#a-heat-map) |
| `on tap api`, with actions below | what a touch does | [interaction](interaction.md#touch-a-piece) |
| `scenario normal "Normal order"`, with steps below | a case with its expected end | [interaction](interaction.md#scenarios-several-stories) |
| `data stock: 3 [on: db]`, inside a scenario | a datum of the case, in a tag over that box; with `[travels: true]`, over the packets | [interaction](interaction.md#data-that-live-in-the-drawing) |
| `body order json`, with a text between three quotes | what a message carries | [interaction](interaction.md#bodies-what-a-message-carries) |

It also opens the types [sankey](types/sankey.md) and [topic](types/topic.md), and [five kinds of chart](types/chart.md#the-kinds-of-format-3).

## Format 4

```oak
architecture right format 4

value region "Chile"
template service [tech: nestjs, fill: "#e0f2fe", stroke: blue, radius: 12]

web "Web" [tech: react]
orders "Orders of {{region}}" [as: service]
prices "Prices of {{region}}" [as: service]
web -> orders -> prices
```

![A web app and two pale blue services of Chile, joined by one chain of arrows](../images/en/language-four.svg)

`format 4` has all of `format 3`. It is for diagrams that repeat things, and for movements with a name:

| Line | What it is | Read |
|---|---|---|
| `value version "2.1"`, then `{{version}}` | a text that you write once | [constants](format4.md#constants) |
| `template service [tech: nestjs]`, then `[as: service]` | the fields of a box, once | [templates](format4.md#templates) |
| `a -> b -> c` | several connections in one line | [chains](format4.md#chains) |
| `style .hot [class: card]` | a style based on another | [styles](styles.md#several-styles-and-styles-based-on-others) |
| `transition drop 600ms`, then `[with: drop]` | how a piece appears and disappears | [transitions](transitions.md#your-own-transition) |
| `effect fail target`, then `run fail on api` | actions with a name | [effects](effects.md) |
| `package acme/brand 1`, with lines below | a look and names for many files | [packages](packages.md) |

It also adds `blur`, `glow`, `ripple`, `shine` and the colour and figure of the sparks. All that each format opens is in [Everything you can do](everything.md).

## Format 5

`format 5` has all of `format 4`, and it dresses every piece of the thirteen types:

| Line | What it is | Read |
|---|---|---|
| `style page [fill: "#05080f", pattern: grid]` | the background and what all the pieces take from it | [the page](full-look.md#the-page) |
| `style zone [radius: 18]` | the look of zones, lanes, blocks and sections | [zones](full-look.md#zones) |
| `[figure: hexagon, glow: 8]` | another outline, and light | [the outline and the light](full-look.md#the-outline-and-the-light-of-a-piece) |
| `[corner: 18, labelFill: "#ffffff"]` | the corners of a line, and its label | [lines](full-look.md#lines-and-their-labels) |

## Format 6

`format 6` has all of `format 5`, and a template can say what is inside its boxes: `part version [at: top-right]` is a text in its corner, and `port sql [side: right]` is a point where a connection ends, as in `orders.sql -> base`. Read [Elements](elements.md).

## Ids and reserved words

- An id has letters, numbers, `_`, `.` and `-`. No spaces, no accents.
- Each id is unique in its diagram.
- To use a reserved word as an id, write `node` before it: `node title "Title"`.
- With `format 2`, `color`, `style`, `motion`, `packet` and `icon` are reserved at the start of a line. In flow and architecture, write `node color "Color"`. With `format 3`, `dataset`, `body`, `scenario`, `on`, `trace` and `heat` are too. With `format 4`, `value`, `template`, `transition`, `effect` and `package` are too.

Next: pick a [type of diagram](README.md#the-thirteen-types), or keep the [cheat sheet](cheat-sheet.md) open. The whole map is in [Everything you can do](everything.md).
