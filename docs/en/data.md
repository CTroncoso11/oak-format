# Data

Tables of data, and pieces that show them: live tables, charts, meters, colours by value, and how long each call takes.

Everything here needs [`format 3`](language.md#format-3) or higher. In a new file, write `format 4` at the end of the first line.

- [A table of data](#a-table-of-data)
- [A live table in a box](#a-live-table-in-a-box)
- [A chart beside the diagram](#a-chart-beside-the-diagram)
- [Meters](#meters)
- [A heat map](#a-heat-map)
- [Endpoints](#endpoints)
- [Times and traces](#times-and-traces)
- [Actions that change data](#actions-that-change-data)
- [What a still image shows](#what-a-still-image-shows)

## A table of data

`dataset` gives a name to a table. Below it go its columns, with their types, and one line for each row.

```oak
chart bar format 4
title "Sales by product"
unit " USD"
dataset orders "Orders"
  columns id number, product text, total number, paid bool
  row 1001, Shoes, 46, true
  row 1002, "Shirt, blue", 13, true
  row 1003, Shoes, 46, none
data orders [by: product, sum: total]
```

![Two bars: 92 for the shoes and 13 for the blue shirt](../images/en/data-dataset.svg)

- The types are `text`, `number` and `bool`. A column without a type is `text`.
- `none` is an empty cell. A text with a comma needs quotes.
- The first column is the key of the row. It cannot be empty or come twice.

A line `data orders […]` in a [chart](types/chart.md#a-chart-from-data) or in a [sankey](types/sankey.md) reads the table. You do not write the numbers again.

## A live table in a box

```oak animated
architecture right format 4
dataset orders "Orders"
  columns id number, product text, total number, state text
  row 1001, Shoes, 46, paid
  row 1002, Shirt, 13, pending

packet order "Order" [shape: pill, size: 20]
api "API" [tech: nestjs]
db "Orders" [tech: postgres, table: orders, show: [id, product, state], rows: 4]
api -> db

animate scene
  step : "A new order is a new row" hold 2s
    send order api -> db
      insert orders 1003, Bag, 30, pending
  step : "The bank says yes" hold 2s
    update orders 1002 [state: paid]
```

![A database box that shows its rows; a new row appears and another one changes its state](../images/en/data-table.svg)

`table` says which table. `show` chooses the columns; without it, the first four. `rows` is how many you see, from 1 to 20. When there are more, you see the last ones and a small text says how many are left.

## A chart beside the diagram

A free shape can be a chart. It follows the rows while the scene plays.

```oak
architecture right format 4
dataset orders "Orders"
  columns id number, product text, total number, state text
  row 1001, Shoes, 46, paid
  row 1002, Shirt, 13, paid
  row 1003, Bag, 30, refused
api "API" [tech: nestjs]
db "Orders" [tech: postgres]
api -> db
shape sales chart "Sales" [chart: stacked, data: orders, by: product, sum: total, split: state, width: 420, height: 260] @ 0,120
```

![Two boxes, and below them a chart of the sales by product](../images/en/data-chart-shape.svg)

The fields after `data` are the ones of the [query](types/chart.md#a-chart-from-data).

## Meters

A meter shows how much one measure has, and whether that is good.

```oak animated
architecture right format 4

dial "Kitchen" [meter: orders, meterAs: dial, value: 12, warn: 30, crit: 45, max: 50]
bar "Oven" [meter: heat, meterAs: bar, value: 90, warn: 220, crit: 260, max: 300, unit: "°C"]
line "Riders" [meter: busy, meterAs: line, value: 20, warn: 70, crit: 90, max: 100, unit: "%"]
num "Waiting" [meter: minutes, meterAs: number, value: 8, warn: 20, crit: 30, max: 60, unit: " min"]
dial -> bar
bar -> line
line -> num

animate scene
  step : "Lunch time starts" hold 1500ms
    set dial [orders: 34, over: 1200ms]
    set bar [heat: 230, over: 1200ms]
    set line [busy: 55, over: 600ms]
    set num [minutes: 14, over: 1200ms]
  step : "Everything at once" hold 2500ms
    set dial [orders: 48, over: 1200ms]
    set bar [heat: 265, over: 1200ms]
    set line [busy: 93, over: 600ms]
    set num [minutes: 34, over: 1200ms]
```

![A dial, a bar, a line and a number that go up together until each one says that something is wrong](../images/en/data-meters.svg)

| Field | What it says | Without it |
|---|---|---|
| `meter` | the name of what you measure; `set api [cpu: 80]` moves the meter `cpu` | required |
| `meterAs` | `bar`, `dial`, `line` or `number` | `bar` |
| `value` | the value at the start | none |
| `warn`, `crit` | from these values on, the colour and a word change | no states |
| `max` | the end of the scale | a round number over the limits; 100 for `%` |
| `unit` | the text after the number: `"%"`, `" min"` | nothing |

- If low is bad, write `crit` below `warn`: `warn: 20, crit: 5`.
- A `line` keeps the last values, so it needs some changes to have a shape.

## A heat map

`heat` paints the boxes with a number of a table. It works in architecture and flow.

```oak
architecture right format 4
dataset day "A day"
  columns id number, service text, hour number, latency number
  row 1, api, 9, 180
  row 2, pay, 9, 110
  row 3, api, 18, 720
  row 4, pay, 18, 650
api "API"
pay "Payments"
api -> pay
heat latency [data: day, on: service, time: hour, max: 900]
```

![Two boxes painted by their latency, with their numbers and a legend of colours](../images/en/data-heat.svg)

`on` is the column with the id of the box. With `time`, your page shows a slider below the drawing, and a person moves it from one moment to another. The drawing starts at the last one.

## Endpoints

```oak
architecture right format 4
client "Client" [tech: mobile]
api "Orders API" [tech: nestjs]
  endpoint list GET /orders [status: 200]
  endpoint new POST /orders [status: 201, note: "Makes an order and charges it"]
db "Orders" [tech: postgres]
client -> api.new
api.list -> db
```

![An API box with two rows, GET and POST, each one with its own arrow](../images/en/data-endpoints.svg)

`endpoint id METHOD path`, indented below its box. The methods are `GET`, `POST`, `PUT`, `PATCH`, `DELETE`, `HEAD`, `OPTIONS`, `WS`, `GRPC` and `EVENT`. The name `api.new` works in a connection, in `send`, in `play` and in `set`. With [`body`](interaction.md#bodies-what-a-message-carries), a touch on the row opens it.

## Times and traces

```oak
architecture right format 4
client "Client"
api "API"
catalog "Catalogue"
cart "Cart"
client -> api [latency: 40ms]
api -> catalog [latency: 120ms]
api -> cart [latency: 60ms]

trace "GET /home" [limit: 250ms]
  client -> api
    api -> catalog
    api -> cart
```

![Four boxes with the time of each call, and bars below that add up to 160 ms](../images/en/data-trace.svg)

`latency` writes the time on the connection. `trace` adds the times and draws them as bars. Calls with the same indentation run together; a more indented one starts when the line above calls it. The calls that decide the total have a mark. With `limit`, a line shows the most that you accept.

## Actions that change data

They go in the steps of a [scene](scenes.md#the-actions-of-a-step), like `send` and `play`. They also go below [`on tap`](interaction.md#touch-a-piece) and in a [scenario](interaction.md#scenarios-several-stories). The table and the chart change together.

```oak animated
architecture right format 4

dataset orders "Orders"
  columns id number, product text, total number, state text
  row 1001, Shoes, 46, paid
  row 1002, Shirt, 13, pending
  row 1003, Bag, 30, refused
  row 1004, Hat, 20, paid

api "Orders API" [tech: nestjs]
db "Orders" [tech: postgres, table: orders, show: [id, product, total, state], rows: 6]
api -> db
shape sales chart "Sales" [chart: bar, data: orders, by: product, sum: total, width: 460, height: 230] @ 0,260

animate scene
  step : "select marks some rows" hold 2s
    select orders [state: paid]
  step : "delete takes one away" hold 2s
    delete orders 1003
  step : "insert adds one, and update changes it" hold 3s
    insert orders 1005, Scarf, 25, pending
      update orders 1005 [state: paid, total: 40, delay: 600ms]
```

![Some rows of a table are marked, one disappears and a new one appears and changes; the bars of the chart follow](../images/en/data-actions.svg)

| Action | What it does |
|---|---|
| `insert orders 1004, Hat, 20, paid` | adds a row |
| `update orders 1002 [state: paid]` | changes cells of the row with that key |
| `delete orders 1002` | takes the row away |
| `select orders [state: paid]` | marks the rows that are like this and dims the others |
| `set api [cpu: 80, over: 2s]` | moves a meter |
| `count sales 0 -> 1000 [before: "$"]` | [counts](scenes.md#count-a-number) in the title of a box or in the text of a free shape; `with` is `up`, `wheel` or `jump` |
| `write api "Paid" [with: type]` | [changes](scenes.md#write-a-text) the small text of a box, or its title with `on: title`; `with` is `fade`, `type` or `flip` |
| `camera api [zoom: 1.6]` | [comes near](scenes.md#move-the-view) to a piece; `camera all` goes back, `camera follow order` goes with a packet, and `cut` changes at once |
| `data order "POST /charges" [id: 7]` | changes the title and the [fields](interaction.md#packets-with-fields) of a packet |
| `value stock 2` | changes a [datum of the scenario](interaction.md#data-that-live-in-the-drawing) and its tag |

- `insert`, `update`, `delete`, `select` and `value` take 400 ms, and `data` takes 250 ms. `over` changes that, and `delay` makes them wait.
- The changes of the rows stay until the round ends. `select` ends with its step.
- A row with a key that is already there, or a key that does not exist, gives a warning and changes nothing.

## What a still image shows

`render` without `animated`, and `paint`, show the data as they are at the start. A heat map shows its last moment. A trace is complete.
