/* One small file of each type of diagram, and one with almost every word of `format 3`. They read and draw without a problem. */

const EVERY_WORD = `architecture right format 3
title "Shop"
kicker "04"
lead "An order moves."
aspect 2.4
iconColor brand
legend off
lang en
set theme: default
color brand "#c33c00"
style node [radius: 12, shadow: soft]
style .key [stroke: brand, weight: 2, dash: [4, 2]]
motion beat 500ms
  at 0% [scale: 1]
  at 50% [scale: 1.1, ease: out]
icon box "<svg viewBox='0 0 8 8'><path d='M1 1h6v6h-6z'/></svg>"
packet order "Order" [color: brand, shape: pill, size: 18, body: sale]
  id: 7
  token: "x" [private]
dataset sales "Sales"
  columns id number, city text, total number
  row 1, Lima, 30
  row 2, Quito, 40
body sale json [title: "New"] """
{ "id": 7 }
"""
zone cloud "Cloud" [kind: gcp]
  api "API" [tech: nestjs, class: key]
    endpoint list GET /orders [status: 200, body: sale]
  base "Base" [table: sales, show: [id, total], rows: 5]
web "Web" [icon: own:box, meter: latency, value: 40, warn: 150, max: 250]
web -> api.list : GET /orders [body: sale, latency: 40ms, carry: order]
api -> base [motion: dashes]
shape count text "0" [color: teal, fill] @ 0,220
shape chart1 chart "Total" [chart: bar, data: sales, by: city, sum: total, width: 300, height: 200] @ 0,300
shape line1 arrow @ 0,560 -> 90,560
comment c1 "Look" [on: api, by: "Ana"] @ 5,5
trace "GET /orders" [limit: 250ms]
  web -> api
    api -> base
on tap web [hint: ring]
  camera web [zoom: 1.5]
  play beat on web
on tap api
  set api [fill: brand, over: 300ms]
scenario good "It works" [expect: 201]
  data stock: 3 [on: base]
  step : "Buy" hold 900ms
    send order web -> api [over: 700ms]
      play beat on api [times: 2]
      insert sales 3, Lima, 50
      update sales 1 [total: 35]
      select sales [city: Lima]
      delete sales 2
      count count 0 -> 1 [after: " order", with: up]
      write api "Done" [with: type]
      hide web -> api
      show web -> api [with: draw]
`;

export const SMALL_FILES: readonly (readonly [name: string, text: string])[] = [
  ['every word', EVERY_WORD],
  ['flow', `flow down
title "Order"
lane shop "Shop"
  start
  check "Check" [marker: user]
decision ok "Enough?"
end sold
start -> check
check -> ok : next [dashed]
ok -> sold : yes [color: green, exit: right, enter: left]
animate walkthrough 4s loop
  step start -> check : "It starts" hold 2s
  step ok
`],
  ['architecture', `architecture right
title "Shop"
zone z "Cloud" [kind: gcp]
  a "Orders" [tech: postgres, lines: ["3 copies", "port 80"]]
  zone y "Inside"
    b "Paid" [status: prop] @ 40,20 locked
c "Bank" [variant: ext]
a -> b : saves
b <-> c : charges [async, line: dashed]
`],
  ['sequence', `sequence
autonumber
actor buyer "Buyer"
service api "API" [tech: nestjs]
database db "Orders"
buyer -> api : POST [activate]
alt "good"
  api ->> db : save
  db --> api : id
else "bad"
  api --> buyer : 402 [deactivate]
end
note over buyer, api : Try again
divider Next day
`],
  ['er', `er right
entity users "Users"
  id uuid [pk]
  email "varchar(255)" [uk, nullable: false]
entity orders
  id uuid [pk]
  user_id uuid [fk, note: "who"]
users ||--o{ orders : places [fromColumns: [id], toColumns: [user_id]]
`],
  ['class', `class down
namespace sales "Sales"
  class Order [stereotype: "entity"]
    +id: UUID
    +total(): Money
class Payment [stereotype: "interface"]
  attr "#token: string"
  +pay(amount: Money): void
Order "1" *-- "1..*" Payment : has
Payment ..|> Order
`],
  ['state', `state right
start
state open "Open" [entry: "reserve"]
state paying "Paying"
  start p0
  choice answer
end done
start -> open
open -> paying : pay
p0 -> answer
paying -> done : ok [risk]
`],
  ['gantt', `gantt
today 2027-01-20
workdays
holidays 2027-01-01
critical
section "Design" [color: blue]
  research "Research" [start: 2027-01-04, duration: 1w, status: done, owner: Ana]
  design "Design" [after: research, lag: 2d, duration: 8d, progress: 60]
  approved "Approved" [after: [research, design], milestone]
marker "Fair" [date: 2027-02-19, color: amber]
baseline design [start: 2027-01-11, end: 2027-01-18]
`],
  ['mindmap', `mindmap
root Shop [icon: store]
  Sell
    Offers [status: prop]
  Deliver [note: "2 days"]
`],
  ['gitgraph', `gitgraph
commit First [tag: v1.0]
branch login
commit Page [highlight]
checkout main
commit Fix [id: fix]
merge login [tag: v1.1]
checkout login
cherry-pick fix
`],
  ['chart', `chart bar
unit "k€"
yMin 0
categories Jan, Feb, Mar
series Sales 12, 19, 15
series "Fixed costs" 8, 9, 9 [status: prop]
`],
  ['chart with data', `chart heatmap format 3
dataset day "A day"
  columns id number, service text, hour number, latency number
  row 1, API, 9, 180
  row 2, Pay, 13, 720
data day [x: hour, y: service, color: latency, max: 900]
`],
  ['wireframe', `wireframe
device phone
screen "Pay"
  navbar My shop
  list [items: ["Shirt|M|20", "Socks|3|9"]]
  row
    input "MM/YY"
    checkbox Save [checked]
  button Pay 29 [variant: primary, width: fill]
`],
  ['sankey', `sankey right format 3
unit "$"
web "Web"
card "Card"
paid "Paid" [color: green]
web -> card : 420
card -> paid : 350
`],
  ['topic', `topic orders "Orders" format 3
partitions 2 [key: customer]
event Ana "created" [partition: 0, offset: 0]
event Beto "created" [partition: 1, offset: 0]
group mail "Mail" [committed: [1, 0]]
`],
  ['pages', `pages "Shop" [format: 2]
color brand "#c33c00"
style .key [stroke: brand]
page first "First"
  flow right
  a "One" [class: key]
  b "Two"
  a -> b
page second "Second"
  chart bar
  categories A, B
  series Done 1, 2
`],
  ['scene', `flow right format 2
packet order "Order" [trail]
motion beat 200ms
  at 0% [scale: 1]
  at 100% [scale: 1.1]
take "Take"
pay "Pay"
take -> pay : next
animate scene 1200ms once
  step : "It arrives"
    send order take -> pay [over: 300ms, count: 2, every: 100ms]
      play beat on pay
      set take -> pay [color: green, weight: 4]
  step take hold 1s
`],
];
