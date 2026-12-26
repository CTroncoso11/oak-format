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
};
