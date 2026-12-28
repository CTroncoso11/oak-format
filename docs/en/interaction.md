# Touch and scenarios

A diagram that answers: a person touches a piece, chooses a case or opens what a message carries.

Everything here needs `format 3` or higher. In a new file, write `format 4` at the end of the first line. It works in `mount`, `run`, `<oak-diagram>` and `OakDiagram`, with a mouse, a finger or the keyboard.

- [Touch a piece](#touch-a-piece)
- [Scenarios: several stories](#scenarios-several-stories)
- [Data that live in the drawing](#data-that-live-in-the-drawing)
- [Bodies: what a message carries](#bodies-what-a-message-carries)
- [Packets with fields](#packets-with-fields)
- [Private values](#private-values)
- [Know what a person does in your code](#know-what-a-person-does-in-your-code)
- [What the page downloads](#what-the-page-downloads)

## Touch a piece

```oak
architecture right format 4
packet order "Order" [shape: pill, size: 20]
api "API" [tech: nestjs]
db "Orders" [tech: postgres]
api -> db

on tap api [hint: hand]
  send order api -> db
    set db [fill: "#e4f3e9", stroke: green]
```

`on tap api`, and below it the [actions](scenes.md#the-actions-of-a-step) that run when a person touches that piece. One for each piece.

- `hint` is the sign that says “touch me”: `ring` (the default), `hand` or `none`.
- With the keyboard: Tab goes to the piece, and Enter or Space touches it.
- A touch can also open another page: see [Go from one page to another](pages.md#go-from-one-page-to-another).
- If something is playing, the touch waits for its end and then runs once.

## Scenarios: several stories

The same drawing, with several stories. Each one can say how it should end.

```oak
architecture right format 4
packet post "POST /orders" [shape: pill, size: 20]
packet ok "201" [color: green]
packet down "503" [color: red]
client "Client"
api "API"
db "Orders"
client -> api
api -> db

scenario normal "Normal order" [expect: 201]
  data stock: 3, database: up
  step : "The client buys"
    send post client -> api
      send ok api -> client

scenario outage "Database is down" [expect: 503]
  data stock: 3, database: down
  step : "The API says so" hold 2s
    send post client -> api
      send down api -> client
```

Below the drawing there is one button for each scenario, and one that plays them all in a row. On a narrow screen they are a list.

- `data` says which values the case has. You read them in a note below the drawing, and also [in the drawing](#data-that-live-in-the-drawing) if you say where.
- `expect` is what the last packet must say to who asked first. At the end you read “as expected” or “not as expected”, with a sign and not only a colour.

## Data that live in the drawing

Say where a datum is seen, and change it while the case plays.

```oak
architecture right format 4
packet order "POST /orders" [shape: pill, size: 20]
packet ok "201" [color: green]
client "Client"
api "API"
db "Stock"
client -> api
api -> db

scenario normal "Normal order" [expect: 201]
  data stock: 3, holds: 1 [on: db]
  data total: 46 [travels: true]
  data currency: USD
  step : "The client buys"
    send order client -> api
      value total 54
      send order api -> db
        value stock 2
          send ok api -> client
```

- `[on: db]` puts the datum in a tag over the lower edge of that box: “stock 3”. It is there from the first instant.
- `[travels: true]` puts it over each packet that a `send` carries, with the value of that moment.
- A datum is seen in only one place. Those of one line share theirs, and a scenario can have several `data` lines. Without a place, the datum is only in the note.
- `value stock 2` is an action: the datum changes and its tag goes from green to orange. It takes 400 ms, or what you say with `over`.
- A `value` below [`on tap`](#touch-a-piece) changes the data of the case that was just seen.
- A datum with a [private](#private-values) name, like `token`, is drawn `•••`.

## Bodies: what a message carries

```oak
architecture right format 4
client "Client"
api "API"
client -> api : POST /orders [body: order]

body order json [type: "application/json", title: "New order"] """
{
  "id": 1042,
  "lines": [
    { "product": "Shoes", "total": 46 },
    { "product": "Shirt", "total": 13 }
  ],
  "token": "tok_9f2"
}
"""
```

![A client and an API, and a small mark on the arrow that says json](../images/en/interaction-body.svg)

`body id format """`, then the text as it is, and `"""` alone on the last line. Inside there are no comments and nothing to escape.

- The formats are `json`, `xml`, `yaml`, `csv`, `form`, `multipart`, `sql`, `graphql` and `text`.
- `[body: order]` goes in a connection, in a message of a [sequence](types/sequence.md), in an [endpoint](data.md#endpoints) or in a packet.
- The arrow has a small mark. A touch on it opens a window with the text in colours. When the format has them, there is also a tree and a table.
- If the text is badly written, the window says on which line and shows the text.

## Packets with fields

A packet can show what it carries, and an action can change it on the way.

```oak animated
architecture right format 4

packet order "POST /orders" [open: arrive]
  product: "Shoes"
  total: 46
  token: "tok_9f2" [private]

client "Web shop" [tech: react]
api "Orders API" [tech: nestjs]
bank "Bank" [icon: payment]
client -> api : order
api -> bank : charge

animate scene
  step : "The order opens when it arrives" hold 2s
    send order client -> api
  step : "data changes its title and its fields" hold 3s
    data order "POST /charges" [total: 52, id: 1042, token: none]
      send order api -> bank
```

![An order travels to the API and opens as a small card; then its title and its fields change and it goes on to the bank](../images/en/interaction-fields.svg)

| I write | What it does |
|---|---|
| `total: 46`, below `packet` | a field of the packet |
| `[private]`, in a field | the value is drawn `•••` |
| `[open: arrive]`, in the packet | the card opens at the end of the way |
| `[open: always]`, or `open` alone | the card stays open |
| `[headers]`, in the packet | when the title starts with a method, as `POST /orders`, the card also shows `Content-Type`, and `Authorization` covered when a field is a token |
| `[body: order]`, in the packet | it carries a [body](#bodies-what-a-message-carries) |
| `data order "POST /charges" [total: 52]`, in a step | changes the title and the fields from then on; `none` takes a field away |

- A packet has up to 12 fields.
- `data` changes the packets that leave after it. Indent the `send` below it.

## Private values

- A field with `[private]` is drawn as `•••`. Its value is never in the SVG.
- In the window of a body, the values named `token`, `password`, `pass`, `secret`, `card`, `mail` or `cvv` are `•••`, and so are the Spanish names, like `tarjeta` or `clave`. Other names are not covered. Their text is not in the page until a person presses “Show private data”. “Copy” copies what is seen.
- The `.oak` text has everything that you wrote. If your page gets that text, a person can read it. So use made-up data.

## Know what a person does in your code

```ts
import { mount } from 'oak-format';

export function watch(place: HTMLElement, text: string): void {
  const viewer = mount(place, text, {
    onTap: (id) => console.log(`touched ${id}`),
    onScenario: ({ id, isAsExpected }) => console.log(id, isAsExpected),
    onBody: ({ name }) => console.log(`opened ${name}`),
  });
  viewer.playScenario('normal');
}
```

`playScenario()` without an id plays all of them. The [React component](api.md#react) takes the same three functions, and [`<oak-diagram>`](api.md#the-oak-diagram-element) has the events `oak-tap`, `oak-scenario` and `oak-body`.

For people who ask their computer for less motion, nothing moves by itself. What they ask for with a touch or a scenario is shown step by step, without movement.

## What the page downloads

Two small files, and only when a diagram needs them: `play.js` for touches, scenarios and the slider of a [heat map](data.md#a-heat-map), and `body.js` for the bodies. Their sizes are in [Size and speed](limits.md#size-and-speed). With `interactive: false` they never load.
