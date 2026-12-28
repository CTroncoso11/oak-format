# Steps and decisions (flow)

Steps, decisions and who does them. Use it for a process: an order, an invoice, a refund. If you want the states of one thing, use [state](state.md). If you want the messages between systems, use [sequence](sequence.md).

- [A finished flow](#a-finished-flow)
- [How to write it](#how-to-write-it)
- [Activity diagrams (UML)](#activity-diagrams-uml)
- [Flow charts (ISO)](#flow-charts-iso)
- [Data flow (DFD)](#data-flow-dfd)
- [BPMN](#bpmn)
- [Attributes of a piece](#attributes-of-a-piece)
- [Connections](#connections)
- [What a flow cannot do](#what-a-flow-cannot-do)

## A finished flow

An order with two lanes, the shop and the warehouse.

```oak
flow right format 4
aspect 2.2

lane shop "Shop"
  start
  order "Take the order" [sub: "web or phone"]
  stock? "In stock?"
  end cancelled
lane store "Warehouse"
  pack "Pack it" [icon: container]
  ship "Send it" [status: prop]
  end sent

start -> order
order -> stock
stock -> pack : yes
stock -> cancelled : no
pack -> ship
ship -> sent
```

![An order flow with two lanes: the shop and the warehouse](../../images/en/type-flow.svg)

## How to write it

One line for each piece, one line for each connection.

| Line | What it is |
|---|---|
| `id "Text"` | an action |
| `id? "Text"` | a decision; the id has no `?` |
| `start`, `end` | the first and the last point; you can add an id: `end sent` |
| `kind id "Text"` | any kind of the tables below, like `document report "Daily report"` |
| `id "Text" [kind: …]` | the same, written as an attribute |
| `lane id "Title"` | a lane; its pieces go indented below |
| `a -> b : text` | a connection |

A lane cannot hold another lane. Pieces outside the lanes go in a strip without a title. The word of a kind can be the id: `start` alone has the id `start`.

The label of a connection that leaves a decision is drawn as a guard: `yes` becomes `[yes]`.

A first word that is not a kind is read as the id, with no error. With `[kind: …]`, a wrong kind is an error that lists the valid ones.

The engine places the pieces. When a flow has many turns, you can give the place of each piece with `@ x,y`: the examples below do it. Read [Layout](../layout.md).

## Activity diagrams (UML)

For a process with paths that run at the same time, signals and waits.

```oak
flow right format 4

start @ 0,104
call-behavior pay "Charge the card" @ 60,90
decision ok "Paid?" @ 250,80
flow-final drop "Stop here" @ 296,210
fork split @ 450,75
action pack "Pack the order" @ 510,0
send-signal tell "Order paid" @ 510,180
accept-event scan "Courier scans it" @ 670,0
fork join @ 830,75
object-node parcel "Parcel: sent" @ 880,90
accept-time wait "After 3 days" @ 1040,92
action ask "Ask for a review" @ 1150,86
end @ 1310,100

start -> pay
pay -> ok
ok -> split : yes [exit: right, enter: left]
ok -> drop : no
split -> pack
split -> tell
pack -> scan
scan -> join
tell -> join
join -> parcel
parcel -> wait
wait -> ask
ask -> end
```

![An activity diagram: charge the card, then pack the order and announce it at the same time, wait three days and ask for a review](../../images/en/type-flow-activity.svg)

```oak
flow right format 4
start n0 "start" @ 0,0
action n1 "action" @ 170,0
decision n2 "decision" @ 340,0
fork n3 "fork" @ 510,0
shape t3 text "fork" [width: 140, fontSize: 12, align: center] @ 444,86
end n4 "end" @ 680,0
flow-final n5 "flow-final" @ 850,0
call-behavior n6 "call-behavior" @ 0,120
object-node n7 "object-node" @ 170,120
pin n8 "pin" @ 340,120
send-signal n9 "send-signal" @ 510,120
accept-event n10 "accept-event" @ 680,120
accept-time n11 "accept-time" @ 850,120
merge n12 "merge" @ 0,240
note n13 "note" @ 170,240
```

![All the activity pieces with their names](../../images/en/type-flow-uml-pieces.svg)

| Kind | What it is for |
|---|---|
| `start` | where the activity begins |
| `end` | where the whole activity ends |
| `flow-final` | one path ends; the others continue |
| `action` | one step; it is the kind when you write none |
| `call-behavior` | a step that is a whole activity of its own |
| `decision` | one of several paths, by a condition |
| `merge` | several paths become one |
| `fork` | a bar: one path splits into paths at the same time, or they join again |
| `object-node` | a thing that moves through the process |
| `pin` | a small square: an input or output of an action |
| `send-signal` | the process sends a signal |
| `accept-event` | the process waits for an event |
| `accept-time` | the process waits for a time |
| `note` | a comment; join it with a connection |

`fork` shows no text.

## Flow charts (ISO)

The classic symbols for programs, paperwork and data processing.

```oak
flow right format 4

terminator go "Invoice arrives" @ 0,8
manual-input type "Type the data" @ 190,6
predefined check "Check the supplier" @ 370,6
decision ok "Correct?" @ 580,0
manual-operation call "Call the supplier" @ 380,120
database erp "Accounting" @ 770,0
document pay "Payment order" @ 770,130
delay wait "Until due date" @ 580,140
display done "Screen: paid" @ 380,240
terminator stop "Done" @ 190,244

go -> type
type -> check
check -> ok
ok -> call : no
call -> type
ok -> erp : yes
erp -> pay
pay -> wait
wait -> done
done -> stop
```

![A flow chart of an invoice: type the data, check the supplier, record it, make the payment order and wait](../../images/en/type-flow-chart.svg)

```oak
flow right format 4
terminator n0 "terminator" @ 0,0
data n1 "data" @ 170,0
document n2 "document" @ 340,0
multi-document n3 "multi-document" @ 510,0
predefined n4 "predefined" @ 680,0
database n5 "database" @ 850,0
manual-input n6 "manual-input" @ 0,120
manual-operation n7 "manual-operation" @ 170,120
preparation n8 "preparation" @ 340,120
delay n9 "delay" @ 510,120
display n10 "display" @ 680,120
loop-limit n11 "loop-limit" @ 850,120
stored-data n12 "stored-data" @ 0,240
direct-data n13 "direct-data" @ 170,240
internal-storage n14 "internal-storage" @ 340,240
punched-card n15 "punched-card" @ 510,240
paper-tape n16 "paper-tape" @ 680,240
sort n17 "sort" @ 850,240
merge n18 "merge" @ 0,360
extract n19 "extract" @ 170,360
collate n20 "collate" @ 340,360
shape t20 text "collate" [width: 140, fontSize: 12, align: center] @ 305,446
or n21 "or" @ 510,360
shape t21 text "or" [width: 140, fontSize: 12, align: center] @ 467,446
summing-junction n22 "summing-junction" @ 680,360
shape t22 text "summing-junction" [width: 140, fontSize: 12, align: center] @ 637,446
parallel-mode n23 "parallel-mode" @ 850,360
shape t23 text "parallel-mode" [width: 140, fontSize: 12, align: center] @ 833,446
connector n24 "A" @ 0,480
off-page n25 "off-page" @ 170,480
annotation n26 "annotation" @ 340,480
sequential-data n27 "sequential-data" @ 510,480
```

![All the flow chart symbols with their names](../../images/en/type-flow-chart-pieces.svg)

| Kind | What it is for |
|---|---|
| `terminator` | begin or end |
| `data` | input or output of data |
| `document` | a document |
| `multi-document` | several documents |
| `predefined` | a routine that is defined in another place |
| `database` | a database |
| `manual-input` | a person types data |
| `manual-operation` | a step that a person does |
| `preparation` | set values before the next steps |
| `delay` | a wait |
| `display` | something shown on a screen |
| `loop-limit` | the start or end of a loop |
| `stored-data` | data that is stored |
| `direct-data` | storage with direct access, like a disk |
| `sequential-data` | storage that is read in order, like a tape |
| `internal-storage` | memory inside the machine |
| `punched-card` | a punched card |
| `paper-tape` | a paper tape |
| `sort` | put in order |
| `merge` | join several sets into one |
| `extract` | take one set out of another |
| `collate` | mix and order two sets |
| `or` | the path goes to one of several |
| `summing-junction` | several paths add into one |
| `parallel-mode` | the parts between the two lines run at the same time |
| `connector` | the flow continues at the same letter |
| `off-page` | the flow continues on another page |
| `annotation` | a comment with a bracket |

`collate`, `or`, `summing-junction` and `parallel-mode` show no text. Add a `shape … text` under them if you need a name, as the picture does. See [Free shapes](../shapes-and-comments.md).

## Data flow (DFD)

For what information goes where: who gives it, what changes it and where it stays. Each arrow is data, not order.

```oak
flow right format 4
dfd-external buyer "Buyer" @ 0,20
dfd-process take "1. Take order" @ 230,0
dfd-store orders "D1 Orders" @ 440,25
dfd-process bill "2. Bill" @ 660,0
dfd-external bank "Bank" @ 880,20
dfd-store invoices "D2 Invoices" @ 660,180

buyer -> take : order
take -> orders : new order
orders -> bill : lines
bill -> bank : charge
bill -> invoices : invoice
bill -> buyer : receipt
```

![A data flow diagram: a buyer sends an order, one process saves it, another one bills it with the bank](../../images/en/type-flow-data.svg)

| Kind | What it is for |
|---|---|
| `dfd-external` | a person or system outside yours that gives or receives data |
| `dfd-process` | something that changes data; it is a circle |
| `dfd-store` | data that stays; it is a box open at one side |

## BPMN

For business processes, with events, tasks, gateways and lanes.

```oak
flow right format 4

lane customer "Customer"
  bpmn-event ask "Refund asked" [marker: start-message] @ 40,0
  bpmn-event told "Customer told" [marker: end-message] @ 700,0
lane support "Support"
  bpmn-task read "Read the case" [marker: user] @ 140,130
  bpmn-gateway fair "Fair?" [marker: exclusive] @ 320,148
  bpmn-task no "Write the refusal" [marker: send] @ 470,130
lane finance "Finance"
  bpmn-task pay "Refund the money" [marker: service] @ 470,290
  bpmn-data-store ledger "Ledger" @ 660,300
  bpmn-data-object slip "Refund slip" [marker: output] @ 340,290

ask -> read
read -> fair
fair -> no : no
fair -> pay : yes [exit: bottom, enter: left]
pay -> told
no -> told
pay -> ledger [kind: association]
pay -> slip [kind: association]
```

![A BPMN process of a refund with three lanes: customer, support and finance](../../images/en/type-flow-bpmn.svg)

```oak
flow right format 4
bpmn-task n0 "bpmn-task" @ 0,0
bpmn-subprocess n1 "bpmn-subprocess" @ 170,0
bpmn-call n2 "bpmn-call" @ 340,0
bpmn-event n3 "bpmn-event" @ 510,0
bpmn-gateway n4 "bpmn-gateway" @ 0,120
bpmn-data-object n5 "bpmn-data-object" @ 170,120
bpmn-data-store n6 "bpmn-data-store" @ 340,120
```

![The seven BPMN shapes with their names](../../images/en/type-flow-bpmn-shapes.svg)

| Kind | What it is for |
|---|---|
| `bpmn-task` | one piece of work |
| `bpmn-subprocess` | work that has its own steps; it has a `+` |
| `bpmn-call` | it calls a process defined in another place |
| `bpmn-event` | something that happens; its `marker` says what |
| `bpmn-gateway` | the path splits or joins; its `marker` says how |
| `bpmn-data-object` | a document or piece of data that a task uses |
| `bpmn-data-store` | data that stays after the process |

`marker` puts the sign inside the shape. Always write one in an event and in a gateway: without it they are drawn as a plain box.

Tasks:

```oak
flow right format 4
bpmn-task n0 "user" [marker: user] @ 0,0
bpmn-task n1 "service" [marker: service] @ 170,0
bpmn-task n2 "script" [marker: script] @ 340,0
bpmn-task n3 "manual" [marker: manual] @ 510,0
bpmn-task n4 "send" [marker: send] @ 0,120
bpmn-task n5 "receive" [marker: receive] @ 170,120
bpmn-task n6 "rule" [marker: rule] @ 340,120
```

![The seven task markers with their names](../../images/en/type-flow-bpmn-tasks.svg)

| Marker | The task is |
|---|---|
| `user` | a person does it in a system |
| `manual` | a person does it without a system |
| `service` | a system does it |
| `script` | a script does it |
| `rule` | a business rule decides it |
| `send` | it sends a message |
| `receive` | it waits for a message |

Events:

```oak
flow right format 4
bpmn-event n0 "start" [marker: start] @ 0,0
bpmn-event n1 "start-message" [marker: start-message] @ 140,0
bpmn-event n2 "start-timer" [marker: start-timer] @ 280,0
bpmn-event n3 "start-signal" [marker: start-signal] @ 420,0
bpmn-event n4 "start-conditional" [marker: start-conditional] @ 560,0
bpmn-event n5 "intermediate" [marker: intermediate] @ 700,0
bpmn-event n6 "catch-message" [marker: catch-message] @ 840,0
bpmn-event n7 "throw-message" [marker: throw-message] @ 0,110
bpmn-event n8 "catch-timer" [marker: catch-timer] @ 140,110
bpmn-event n9 "catch-error" [marker: catch-error] @ 280,110
bpmn-event n10 "catch-signal" [marker: catch-signal] @ 420,110
bpmn-event n11 "throw-signal" [marker: throw-signal] @ 560,110
bpmn-event n12 "catch-link" [marker: catch-link] @ 700,110
bpmn-event n13 "throw-link" [marker: throw-link] @ 840,110
bpmn-event n14 "end" [marker: end] @ 0,220
bpmn-event n15 "end-message" [marker: end-message] @ 140,220
bpmn-event n16 "end-error" [marker: end-error] @ 280,220
bpmn-event n17 "end-terminate" [marker: end-terminate] @ 420,220
bpmn-event n18 "end-signal" [marker: end-signal] @ 560,220
```

![The nineteen event markers with their names](../../images/en/type-flow-bpmn-events.svg)

| Marker | What happens |
|---|---|
| `start` | the process starts |
| `start-message`, `start-timer`, `start-signal`, `start-conditional` | it starts when a message arrives, at a time, by a signal or when a condition is true |
| `intermediate` | something happens in the middle |
| `catch-message`, `throw-message` | it waits for a message, or sends it |
| `catch-timer`, `catch-error` | it waits for a time, or catches an error |
| `catch-signal`, `throw-signal` | it waits for a signal, or sends it |
| `catch-link`, `throw-link` | a jump to another part of the diagram: arrive and leave |
| `end` | the path ends |
| `end-message`, `end-error`, `end-signal` | it ends and sends a message, an error or a signal |
| `end-terminate` | everything stops |

Gateways and data:

```oak
flow right format 4
bpmn-gateway n0 "exclusive" [marker: exclusive] @ 0,0
bpmn-gateway n1 "parallel" [marker: parallel] @ 140,0
bpmn-gateway n2 "inclusive" [marker: inclusive] @ 280,0
bpmn-gateway n3 "event-based" [marker: event-based] @ 420,0
bpmn-gateway n4 "complex" [marker: complex] @ 560,0
bpmn-data-object n5 "input" [marker: input] @ 700,0
bpmn-data-object n6 "output" [marker: output] @ 840,0
```

![The five gateway markers and the two markers of a data object](../../images/en/type-flow-bpmn-gateways.svg)

| Marker | What it does |
|---|---|
| `exclusive` | only one path |
| `parallel` | all the paths at the same time |
| `inclusive` | one or more paths |
| `event-based` | the path is chosen by what happens first |
| `complex` | a rule of its own |
| `input`, `output` | a data object that enters or leaves the process |

## Attributes of a piece

| Field | What it does |
|---|---|
| `sub` | a small line of text |
| `tech` | a key of the [catalogue](../icons.md#technologies) |
| `icon` | an [icon](../icons.md) |
| `status` | `exist`, `prop`, `risk`, `open` |
| `marker` | the sign of a BPMN shape |
| `w`, `h` | the size |

It also takes the [style](../styles.md) fields.

## Connections

`->` joins two pieces. `-->` is the same, and `<->` has two heads. `kind` says what the line means.

```oak
flow right format 4
connector a0 "" @ 0,0
connector b0 "" @ 200,0
connector a1 "" @ 300,0
connector b1 "" @ 500,0
connector a2 "" @ 0,80
connector b2 "" @ 200,80
connector a3 "" @ 300,80
connector b3 "" @ 500,80
connector a4 "" @ 0,160
connector b4 "" @ 200,160
connector a5 "" @ 300,160
connector b5 "" @ 500,160
connector a6 "" @ 0,240
connector b6 "" @ 200,240
connector a7 "" @ 300,240
connector b7 "" @ 500,240
connector a8 "" @ 0,320
connector b8 "" @ 200,320
connector a9 "" @ 300,320
connector b9 "" @ 500,320
a0 -> b0 : flow [kind: flow]
a1 -> b1 : both [kind: both]
a2 -> b2 : ret [kind: ret]
a3 -> b3 : prop [kind: prop]
a4 -> b4 : risk [kind: risk]
a5 -> b5 : sync [kind: sync]
a6 -> b6 : async [kind: async]
a7 -> b7 : plain [kind: plain]
a8 -> b8 : message [kind: message]
a9 -> b9 : association [kind: association]
```

![The ten kinds of connection with their names](../../images/en/type-flow-connections.svg)

`start` and `end` change each end of the line.

```oak
flow right format 4
connector a0 "" @ 0,0
connector b0 "" @ 200,0
connector a1 "" @ 300,0
connector b1 "" @ 500,0
connector a2 "" @ 600,0
connector b2 "" @ 800,0
connector a3 "" @ 0,80
connector b3 "" @ 200,80
connector a4 "" @ 300,80
connector b4 "" @ 500,80
connector a5 "" @ 600,80
connector b5 "" @ 800,80
connector a6 "" @ 0,160
connector b6 "" @ 200,160
connector a7 "" @ 300,160
connector b7 "" @ 500,160
connector a8 "" @ 600,160
connector b8 "" @ 800,160
connector a9 "" @ 0,240
connector b9 "" @ 200,240
connector a10 "" @ 300,240
connector b10 "" @ 500,240
connector a11 "" @ 600,240
connector b11 "" @ 800,240
connector a12 "" @ 0,320
connector b12 "" @ 200,320
connector a13 "" @ 300,320
connector b13 "" @ 500,320
connector a14 "" @ 600,320
connector b14 "" @ 800,320
a0 -> b0 : arrow [end: arrow]
a1 -> b1 : open [end: open]
a2 -> b2 : triangle [end: triangle]
a3 -> b3 : triangle-filled [end: triangle-filled]
a4 -> b4 : diamond [end: diamond]
a5 -> b5 : diamond-filled [end: diamond-filled]
a6 -> b6 : circle [end: circle]
a7 -> b7 : circle-filled [end: circle-filled]
a8 -> b8 : cross [end: cross]
a9 -> b9 : slash [end: slash]
a10 -> b10 : cf-one [end: cf-one]
a11 -> b11 : cf-zero-one [end: cf-zero-one]
a12 -> b12 : cf-many [end: cf-many]
a13 -> b13 : cf-zero-many [end: cf-zero-many]
a14 -> b14 : none [end: none]
```

![The fifteen ends of a line with their names](../../images/en/type-flow-ends.svg)

| Field | What it does |
|---|---|
| `kind` | `flow`, `both`, `ret`, `prop`, `risk`, `sync`, `async`, `plain`, `message`, `association` |
| `start`, `end` | the shape of each end; the names are in the picture above |
| `fromCard`, `toCard`, `fromRole`, `toRole` | a small text at each end: how many and as what |
| `route`, `line`, `weight`, `color`, `motion`, `speed` | the look and the movement: [Styles](../style-fields.md#lines) |
| `via`, `exit`, `enter`, `labelAt` | the route by hand: [Layout](../layout.md#routes-by-hand) |

With [`format 4`](../format4.md) you can write a chain in one line: `a -> b -> c`.

## What a flow cannot do

- A lane cannot hold another lane.
- A connection joins two pieces. It cannot point at a lane.
- There are no zones: use lanes, or [architecture](architecture.md) for areas inside areas.
- A BPMN event cannot sit on the border of a task. Put it beside the task and join them.
