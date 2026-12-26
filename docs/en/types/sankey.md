# Sankey

How an amount is shared out from one stage to the next. The wider the band, the bigger the amount.

```oak
sankey right format 3
title "Where the orders go"
unit "$"
web "Web"
app "App"
card "Card"
transfer "Transfer"
paid "Paid" [color: green]
refused "Refused" [color: red]
web -> card : 420
web -> transfer : 180
app -> card : 260
card -> paid : 610
card -> refused : 70
transfer -> paid : 140
transfer -> refused : 40
```

![Bands that go from the web and the app to the card and the transfer, and from there to paid and refused](../../images/en/type-sankey.svg)

- The first line always has `format 3`.
- `id "Title" [color: green]` is a stage. `a -> b : 420` is an amount, and it must be more than 0.
- The bands cannot go in a circle.
- `unit` is written with each number.

## From data

A [table of data](../data.md#a-table-of-data) can give the bands. `steps` has the column of each stage.

```oak
sankey right format 3
dataset orders "Orders"
  columns id number, city text, payment text, state text, total number
  row 1001, Santiago, Card, paid, 46
  row 1002, Temuco, Transfer, refused, 13
  row 1003, Temuco, Card, paid, 30
data orders [steps: [city, payment, state], sum: total, color: state]
```

![Bands from two cities to two ways to pay, and from there to paid and refused](../../images/en/type-sankey-data.svg)

`sum`, `avg` or `count` say what is measured. `color` is the column that gives the colour. There, you do not write connections by hand.
