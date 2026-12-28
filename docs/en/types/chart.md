# Numbers (chart)

A few numbers, drawn as a chart. Use it to compare, to show the parts of a total or a change over time.

- [Choose a kind](#choose-a-kind)
- [Numbers that you write](#numbers-that-you-write)
- [Parts of a total](#parts-of-a-total)
- [A chart from data](#a-chart-from-data)
- [The kinds of format 3](#the-kinds-of-format-3)
- [A chart next to a diagram](#a-chart-next-to-a-diagram)
- [Traps](#traps)

## Choose a kind

The kind goes on the first line: `chart bar`. Here are all of them, each one from the same kind of data.

```oak
flow right format 4

dataset sales "Sales"
  columns id number, week number, channel text, total number
  row 1, 1, Web, 2400
  row 2, 1, App, 1500
  row 3, 2, Web, 2800
  row 4, 2, App, 2100
  row 5, 3, Web, 2600
  row 6, 3, App, 2900
  row 7, 4, Web, 3400
  row 8, 4, App, 3800
dataset steps "Checkout"
  columns id number, step text, people number
  row 1, Visit, 900
  row 2, Cart, 460
  row 3, Payment, 290
  row 4, Paid, 230
dataset marks "Marks"
  columns id number, aspect text, shop text, score number
  row 1, Price, North, 8
  row 2, Price, South, 5
  row 3, Speed, North, 5
  row 4, Speed, South, 9
  row 5, Range, North, 9
  row 6, Range, South, 6
  row 7, Service, North, 6
  row 8, Service, South, 8
  row 9, Returns, North, 7
  row 10, Returns, South, 8
dataset trips "Trips"
  columns id number, km number, minutes number, by text, orders number
  row 1, 1, 9, Bike, 1
  row 2, 2, 13, Bike, 2
  row 3, 3, 21, Bike, 3
  row 4, 4, 27, Bike, 1
  row 5, 5, 31, Bike, 2
  row 6, 2, 16, Van, 3
  row 7, 4, 19, Van, 1
  row 8, 6, 24, Van, 2
  row 9, 8, 29, Van, 3
  row 10, 9, 36, Van, 1
dataset delays "Late orders"
  columns id number, day text, hour text, late number
  row 1, Mon, 12 h, 2
  row 2, Tue, 12 h, 4
  row 3, Wed, 12 h, 3
  row 4, Thu, 12 h, 9
  row 5, Mon, 18 h, 5
  row 6, Tue, 18 h, 7
  row 7, Wed, 18 h, 8
  row 8, Thu, 18 h, 14

shape bar chart "bar" [chart: bar, data: sales, by: week, sum: total, split: channel, width: 310, height: 220] @ 0,0
shape hbar chart "hbar" [chart: hbar, data: steps, by: step, sum: people, width: 310, height: 220] @ 330,0
shape stacked chart "stacked" [chart: stacked, data: sales, by: week, sum: total, split: channel, width: 310, height: 220] @ 660,0
shape line chart "line" [chart: line, data: sales, by: week, sum: total, split: channel, width: 310, height: 220] @ 0,240
shape area chart "area" [chart: area, data: sales, by: week, sum: total, width: 310, height: 220] @ 330,240
shape combo chart "combo" [chart: combo, data: sales, by: week, sum: total, width: 310, height: 220] @ 660,240
shape pie chart "pie" [chart: pie, data: sales, by: channel, sum: total, width: 310, height: 220] @ 0,480
shape donut chart "donut" [chart: donut, data: trips, by: by, count, width: 310, height: 220] @ 330,480
shape funnel chart "funnel" [chart: funnel, data: steps, by: step, sum: people, width: 310, height: 220] @ 660,480
shape scatter chart "scatter" [chart: scatter, data: trips, x: km, y: minutes, color: by, size: orders, width: 310, height: 220] @ 0,720
shape radar chart "radar" [chart: radar, data: marks, by: aspect, sum: score, split: shop, width: 310, height: 220] @ 330,720
shape heatmap chart "heatmap" [chart: heatmap, data: delays, x: day, y: hour, color: late, width: 310, height: 220] @ 660,720
```

![Twelve small charts, one of each kind, with its name above](../../images/en/type-chart-kinds.svg)

| Kind | Good for |
|---|---|
| `bar` | comparing |
| `hbar` | comparing, with long names |
| `stacked` | the parts of a total, moment by moment |
| `line`, `area` | a change over time |
| `pie`, `donut` | the parts of a total; one circle for each series |
| `combo` | the bars of each moment, and a line that adds them up |
| `scatter` | two numbers of each thing |
| `radar` | from 3 to 8 marks of a few things |
| `funnel` | how many are left after each step |
| `heatmap` | a number for each cell |

The first seven work in any file. `combo`, `scatter`, `radar`, `funnel` and `heatmap` need `format 3` or higher. The picture above needs it too, because it uses [free shapes](../shapes-and-comments.md#free-shapes) of kind `chart`, which show their legend inside.

## Numbers that you write

```oak
chart bar format 4
unit "k€"
yMin 0
categories Jan, Feb, Mar, Apr
series Sales 12, 19, 15, 22
series "Fixed costs" 8, 9, 9, 10
series Goal 14, 16, 18, 20 [status: prop]
```

![Bars for sales, fixed costs and a goal in four months](../../images/en/type-chart.svg)

| Line or attribute | What it does |
|---|---|
| `categories Jan, Feb` | the names along the axis |
| `series Sales 12, 19` | one series: a name and one number for each category |
| `status: prop` | marks a series as a forecast, in a paler colour |
| `status: risk` | marks a series as a risk |
| `unit "k€"` | is added after each number |
| `yMin`, `yMax` | fix the scale of the axis |
| `showValues off` | hides the numbers |
| `aspect 2` | the width divided by the height |

- A name with spaces needs quotes: `series "Fixed costs" 8, 9`.
- In your page, the names of the series or of the slices go in a legend below the drawing. They are [not in the SVG file](../limits.md#what-the-svg-does-not-have), so you do not see them in the pictures of one chart.

## Parts of a total

```oak
chart donut format 4
unit "%"
categories Web, App, Shop
series Orders 55, 30, 15
```

![A donut with orders from the web, the app and the shop](../../images/en/type-chart-donut.svg)

## A chart from data

With `format 3` or higher, a chart reads a [table of data](../data.md#a-table-of-data). In the place of `categories` and `series` there is one line, `data`.

```oak
chart combo format 4
title "Sales by hour"
unit "$"
dataset orders "Orders"
  columns id number, hour number, total number
  row 1001, 9, 46
  row 1002, 9, 13
  row 1003, 10, 30
  row 1004, 11, 25
data orders [by: hour, sum: total, sort: name]
```

![Bars with the sales of three hours, and above them a line that adds them up](../../images/en/type-chart-combo.svg)

| Field | What it says |
|---|---|
| `by` | the column of the categories |
| `sum`, `avg` or `count` | what is measured; only one of them |
| `split` | the column that makes the series |
| `sort` | `value` or `name` |
| `top` | how many you see; the others go together in one |
| `x`, `y` | the columns of the two axes of a `scatter` or a `heatmap` |
| `color` | the column that groups the points of a `scatter`, or that gives the number of a `heatmap` |
| `size` | the column that gives the size of each point of a `scatter` |
| `max` | the top of the colour scale of a `heatmap` |

## The kinds of format 3

A `scatter` can also have its points written by hand: `points x, y, group`.

```oak
chart scatter format 4
title "Distance and time"
points 1, 9, Bike
points 2, 13, Bike
points 3, 21, Bike
points 5, 31, Bike [size: 3, label: "Hill"]
points 4, 19, Van
points 6, 24, Van
points 9, 36, Van
```

![Points of two groups: the time grows with the distance, and the bike is slower](../../images/en/type-chart-scatter.svg)

```oak
chart funnel format 4
categories Visits, Cart, Payment, Paid
series Orders 900, 420, 260, 210
```

![A funnel with four steps, and how many are lost in each one](../../images/en/type-chart-funnel.svg)

```oak
chart heatmap format 4
dataset day "A day"
  columns id number, service text, hour number, latency number
  row 1, API, 9, 180
  row 2, API, 13, 720
  row 3, Payments, 9, 110
  row 4, Payments, 13, 650
data day [x: hour, y: service, color: latency, max: 900]
```

![Four cells, darker where the latency is higher](../../images/en/type-chart-heatmap.svg)

With `format 3` or higher a pie or a donut has 6 parts at most: the smallest ones go together in one.

## A chart next to a diagram

A free shape of kind `chart` puts a chart in any type of diagram. Its brackets have the kind and the query: `[chart: bar, data: orders, by: hour, sum: total]`. The [first picture of this page](#choose-a-kind) has twelve of them. See [free shapes](../shapes-and-comments.md#tables-lists-containers-and-charts).

## Traps

- `categories` and the numbers of each `series` go in the same order.
- A `funnel` draws only the first series.
- A `line` or an `area` that reads data needs categories with an order: numbers or dates.
- A `radar` and a `funnel` do not take negative numbers.
