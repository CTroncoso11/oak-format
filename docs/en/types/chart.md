# Chart

A few numbers, drawn.

```oak
chart bar
unit "k€"
yMin 0
categories Jan, Feb, Mar, Apr
series Sales 12, 19, 15, 22
series "Fixed costs" 8, 9, 9, 10
series Goal 14, 16, 18, 20 [status: prop]
```

![Bars for sales, fixed costs and a goal in four months](../../images/en/type-chart.svg)

The kind goes on the first line:

| Kind | Good for |
|---|---|
| `bar` | comparing |
| `hbar` | comparing, with long names |
| `stacked` | the parts of a total |
| `line`, `area` | a change over time |
| `pie`, `donut` | the parts of one total; they use only the first series |

```oak
chart donut
unit "%"
categories Web, App, Shop
series Orders 55, 30, 15
```

![A donut with orders from the web, the app and the shop](../../images/en/type-chart-donut.svg)

- In your page, the names of the series or of the slices go in a legend below the drawing. They are [not in the SVG file](../limits.md#what-the-svg-does-not-have), so you do not see them in these pictures.
- `categories` and the numbers of each `series` go in the same order.
- A name with spaces needs quotes: `series "Fixed costs" 8, 9`.
- `status: prop` marks a series as a forecast.
- `unit` is added after each number. `yMin` and `yMax` fix the scale. `showValues off` hides the numbers.

## A chart from data

With `format 3`, a chart reads a [table of data](../data.md#a-table-of-data). In the place of `categories` and `series` there is one line, `data`.

```oak
chart combo format 3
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

## The kinds of format 3

| Kind | Good for |
|---|---|
| `combo` | the bars of each moment, and a line that adds them up |
| `scatter` | two numbers of each thing: `points 9, 46, paid [size: 3]`, or `data` with `x`, `y`, `color` and `size` |
| `radar` | from 3 to 8 marks of a few things |
| `funnel` | how many are left after each step |
| `heatmap` | a number for each cell: `data` with `x`, `y` and `color` |

```oak
chart funnel format 3
categories Visits, Cart, Payment, Paid
series Orders 900, 420, 260, 210
```

![A funnel with four steps, and how many are lost in each one](../../images/en/type-chart-funnel.svg)

```oak
chart heatmap format 3
dataset day "A day"
  columns id number, service text, hour number, latency number
  row 1, API, 9, 180
  row 2, API, 13, 720
  row 3, Payments, 9, 110
  row 4, Payments, 13, 650
data day [x: hour, y: service, color: latency, max: 900]
```

![Four cells, darker where the latency is higher](../../images/en/type-chart-heatmap.svg)

With `format 3` a pie or a donut has 6 parts at most: the smallest ones go together in one.
