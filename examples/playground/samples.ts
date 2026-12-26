export const SAMPLES: Readonly<Record<string, string>> = {
  Flow: `flow right
title "An order, step by step"

start
take "Take the order"
paid? "Paid?"
pack "Pack it" [icon: queue]
end done

start -> take
take -> paid
paid -> pack : yes
paid -> done : no
pack -> done

animate build 6s loop
`,
  Architecture: `architecture right
title "Orders in production"

shop "Web shop" [tech: react]
zone cloud "Google Cloud" [kind: gcp]
  api "Orders API" [tech: gcp.cloudrun]
  db "Orders" [tech: gcp.cloudsql]

shop -> api : HTTPS
api -> db : SQL
`,
  Sequence: `sequence
actor person "Customer"
service api "API"
database db "Orders"

person -> api : POST /orders [activate]
api -> db : insert
db --> api : id
api --> person : 201 [deactivate]
`,
  Tables: `er right
entity customer "Customer"
  id uuid [pk]
  email text [uk]
entity order "Order"
  id uuid [pk]
  customer_id uuid [fk]
  total numeric

customer ||--o{ order [fromColumns: [id], toColumns: [customer_id]]
`,
  Gantt: `gantt
title "Launch"
workdays
today "2027-01-20"

section "Build" [blue]
  api "API" [start: 2027-01-04, duration: 3w, status: active, progress: 60]
  web "Web shop" [after: api, duration: 2w]
section "Open"
  open "Open to everyone" [after: web, milestone]
`,
  Chart: `chart donut
title "Where orders come from"
categories Web, App, Shops
series Orders 54, 31, 15
`,
  Scenarios: `architecture right format 3
title "One order, two endings"
packet post "POST /orders" [shape: pill, size: 20, body: order]
packet ok "201" [color: green, shape: pill, size: 20]
packet no "402" [color: red, shape: pill, size: 20]
client "Client" [tech: mobile]
api "Orders API" [tech: nestjs]
bank "Bank" [icon: lock]
client -> api : POST /orders [body: order, latency: 40ms]
api -> bank : charge [latency: 120ms]

on tap bank [hint: hand]
  camera bank [zoom: 1.6]
  write bank "Says yes or no" [with: type]
  camera all [delay: 1500ms]

scenario paid "Card with money" [expect: 201]
  data card: good
  step : "The bank says yes" hold 2s
    send post client -> api -> bank
      send ok bank -> api -> client
scenario refused "Card without money" [expect: 402]
  data card: empty
  step : "The bank says no" hold 2s
    send post client -> api -> bank
      send no bank -> api -> client

body order json [type: "application/json", title: "New order"] """
{
  "id": 1042,
  "lines": [{ "product": "Shoes", "total": 46 }],
  "token": "made-up"
}
"""
`,
  'Live data': `architecture right format 3
title "A table that changes"
dataset orders "Orders"
  columns id number, product text, total number, state text
  row 1001, Shoes, 46, paid
  row 1002, Shirt, 13, pending
packet order "Order" [shape: pill, size: 20]
api "API" [tech: nestjs]
db "Orders" [tech: postgres, table: orders, rows: 4]
api -> db
shape sales chart "Sales" [chart: bar, data: orders, by: product, sum: total, width: 380, height: 220] @ 0,200
animate scene loop
  step : "A new order is a new row" hold 2s
    send order api -> db
      insert orders 1003, Bag, 30, pending
  step : "The bank says yes" hold 2s
    update orders 1002 [state: paid]
`,
  'Heat map': `architecture right format 3
title "Where it is slow"
dataset day "A day"
  columns id number, service text, hour number, latency number
  row 1, shop, 9, 140
  row 2, api, 9, 180
  row 3, bank, 9, 110
  row 4, shop, 13, 780
  row 5, api, 13, 720
  row 6, bank, 13, 650
  row 7, shop, 18, 420
  row 8, api, 18, 365
  row 9, bank, 18, 250
shop "Shop" [tech: react]
api "API" [tech: nestjs]
bank "Bank" [icon: lock]
shop -> api
api -> bank
heat latency [data: day, on: service, time: hour, max: 900]
`,
  Sankey: `sankey right format 3
title "Where the orders go"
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
`,
  Topic: `topic orders "Orders" format 3
partitions 3 [key: customer]
event Ana "created" [partition: 0, offset: 0]
event Beto "created" [partition: 1, offset: 0]
event Ana "paid" [partition: 0, offset: 1]
event Caro "created" [partition: 2, offset: 0]
group mail "Mail" [committed: [2, 1, 1]]
group reports "Reports" [committed: [1, 0, 1]]
`,
};
