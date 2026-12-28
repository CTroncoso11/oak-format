# States (state)

The states of one thing and what moves it from one to the next. Use it for an order, a ticket or a connection. If you want the steps of a process, use a [flow](flow.md).

- [A finished machine](#a-finished-machine)
- [How to write it](#how-to-write-it)
- [All the kinds of state](#all-the-kinds-of-state)
- [States inside a state](#states-inside-a-state)
- [Paths at the same time and choices](#paths-at-the-same-time-and-choices)
- [Attributes](#attributes)
- [Transitions](#transitions)
- [What a state diagram cannot do](#what-a-state-diagram-cannot-do)

## A finished machine

An order that goes from open to paid or cancelled.

```oak
state right format 4
start
state open "Open" [entry: "reserve the stock"]
state paying "Paying"
  start p0
  state asking "Asking the bank" [do: "wait for the answer"]
  choice answer
state paid "Paid"
state cancelled "Cancelled"
end done

start -> open
open -> paying : pay
p0 -> asking
asking -> answer
answer -> paid : accepted
answer -> cancelled : refused [risk]
paid -> done
cancelled -> done
```

![An order that goes from open to paid or cancelled, with the payment as a composite state](../../images/en/type-state.svg)

## How to write it

| Line | What it is |
|---|---|
| `state id "Name"` | a state |
| `start`, `end`, `choice id`, … | a special point; you write its kind as the first word |
| `a -> b : event` | a transition |

Here every state needs its word: `idle "Idle"` is an error, `state idle "Idle"` is right.

A label that starts with `[` needs quotes: `a -> b : "[paid]"`.

## All the kinds of state

```oak
state right format 4
state a "state" [entry: "beep", do: "wait", exit: "log"] @ 0,0
start b @ 210,30
end c @ 320,30
choice d @ 430,20
junction e @ 540,30
fork f @ 650,5
join g @ 730,5
history h @ 0,160
deep-history i @ 130,160
entry-point j @ 260,165
exit-point k @ 370,165
terminate l @ 480,165
shape t0 text "state" [width: 100, align: center] @ 10,110
shape t1 text "start" [width: 100, align: center] @ 170,110
shape t2 text "end" [width: 100, align: center] @ 280,110
shape t3 text "choice" [width: 100, align: center] @ 392,110
shape t4 text "junction" [width: 100, align: center] @ 497,110
shape t5 text "fork" [width: 60, align: center] @ 625,110
shape t6 text "join" [width: 60, align: center] @ 705,110
shape t7 text "history" [width: 100, align: center] @ -30,220
shape t8 text "deep-history" [width: 100, align: center] @ 95,220
shape t9 text "entry-point" [width: 100, align: center] @ 220,220
shape t10 text "exit-point" [width: 100, align: center] @ 330,220
shape t11 text "terminate" [width: 100, align: center] @ 440,220
```

![The twelve kinds of state with their names](../../images/en/type-state-pieces.svg)

| Kind | What it is for |
|---|---|
| `state` | a situation in which the thing stays |
| `start` | where the machine begins |
| `end` | the thing finished well |
| `terminate` | the thing is destroyed; nothing else happens |
| `choice` | the path depends on a condition that is known at that moment |
| `junction` | joins and splits lines of one decision |
| `fork` | one path becomes paths at the same time |
| `join` | waits for all the paths and continues |
| `history` | returns to the last inner state |
| `deep-history` | the same, also in the states inside the states |
| `entry-point` | a door to enter a composite state |
| `exit-point` | a door to leave a composite state |

## States inside a state

States indented below a state are inside it. Then the outer one is a composite state.

```oak
state right format 4
aspect 2

start @ 0,128
state off "Draft" [entry: "keep the basket"] @ 80,110
state live "Active order" @ 300,0
  state picking "Picking" [do: "collect the items"] @ 340,70
  state packing "Packing" [exit: "print the label"] @ 540,70
  history back @ 582,185
state hold "On hold" [note: "Asks again each day"] @ 560,330
state sent "Sent" [status: exist] @ 800,110
terminate lost "Lost" @ 840,340

start -> off
off -> picking : pay
picking -> packing : all found
packing -> sent : courier
picking -> hold : no stock [exit: bottom, enter: left]
hold -> back : stock arrives
hold -> lost : never
```

![An order machine: draft, an active order with picking, packing and a history point, on hold with a note, sent or lost](../../images/en/type-state-composite.svg)

## Paths at the same time and choices

`fork` starts paths that run together, `join` waits for them and `choice` takes one path.

```oak
state right format 4

start @ 0,128
state received "Received" @ 70,116
fork split @ 250,95
state card "Check the card" @ 330,20
state stock "Reserve stock" @ 330,220
join both @ 530,95
junction j @ 610,128
choice ok @ 690,118
state go "Confirmed" @ 800,30
state no "Rejected" [status: risk] @ 800,220
end @ 990,42

start -> received
received -> split
split -> card
split -> stock
card -> both
stock -> both
both -> j
j -> ok
ok -> go : "[all right]"
ok -> no : "[else]" [risk]
go -> end
```

![The card is checked and the stock is reserved at the same time; then the order is confirmed or rejected](../../images/en/type-state-fork.svg)

## Attributes

| Field | What it does |
|---|---|
| `entry` | what happens when you arrive |
| `do` | what happens while you stay |
| `exit` | what happens when you leave |
| `note` | a note joined to the state |
| `status` | `exist`, `prop`, `risk`, `open` |
| `w`, `h` | the size |

It also takes the [style](../styles.md) fields.

## Transitions

`->` goes one way. The text after `:` is the event, the condition or the action, as you write it: `pay [stock] / reserve`.

A transition takes the same fields as a [connection](../style-fields.md#lines): `kind`, `route`, `line`, `weight`, `color`, `motion`, `speed`, and the ends `start` and `end`.

## What a state diagram cannot do

- There are no separate regions inside a composite state. Use `fork` and `join`.
- A state has no `icon` and no `tech`.
- A transition always joins two states that are written in the diagram.
