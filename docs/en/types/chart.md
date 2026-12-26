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
