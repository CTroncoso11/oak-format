# Messages (sequence)

Who talks to whom, in order of time. Use it for a request and its answers, a payment or a login. If you want the steps of a process, use a [flow](flow.md). If you want the systems and not the order, use [architecture](architecture.md).

- [A finished sequence](#a-finished-sequence)
- [Who takes part](#who-takes-part)
- [Messages](#messages)
- [Blocks](#blocks)
- [Notes and dividers](#notes-and-dividers)
- [A checkout with every block](#a-checkout-with-every-block)
- [What a sequence cannot do](#what-a-sequence-cannot-do)

## A finished sequence

A buyer sends an order; the API saves it and answers in one of two ways.

```oak
sequence format 4
autonumber

actor buyer "Buyer"
service api "Orders API" [tech: nestjs]
database db "Orders"
queue mail "Mail queue"

buyer -> api : POST /orders [activate]
api -> db : save the order
db --> api : id 42
alt "card accepted"
  api ->> mail : send the receipt
  api --> buyer : 201 [deactivate]
else "card refused"
  api --> buyer : 402
end
note over buyer, api : The buyer can try again
```

![A buyer sends an order; the API saves it and answers in one of two ways](../../images/en/type-sequence.svg)

## Who takes part

`participant id "Name"`, or a more exact word. They are drawn from left to right in the order in which you write them.

```oak
sequence format 4
participant p "participant"
actor a "actor"
service s "service"
database d "database"
queue q "queue"
external e "external"

p -> a : sync ->
p ->> s : async ->>
s --> p : reply -->
s -> d : create [kind: create]
s -> d : destroy [kind: destroy]
a -> a : to itself
s -> e : proposed [status: prop]
s -> e : a risk [status: risk]
```

![The six kinds of participant and every kind of message, each one with its name](../../images/en/type-sequence-pieces.svg)

| Word | What it is |
|---|---|
| `participant` | anyone |
| `actor` | a person |
| `service` | a program that answers |
| `database` | a database |
| `queue` | a queue of messages |
| `external` | a system that is not yours |

Attributes: `tech`, `icon`, `status`.

## Messages

| Line | Meaning |
|---|---|
| `a -> b : text` | a call that waits |
| `a ->> b : text` | a message that does not wait |
| `a --> b : text` | an answer; `-->>` is the same |
| `a -> b : text [kind: create]` | creates the other one |
| `a -> b : text [kind: destroy]` | ends the other one |
| `a -> a : text` | a message to itself |

| Field | What it does |
|---|---|
| `activate` | starts the activity bar of the one who receives |
| `deactivate` | ends the bar of the one who sends |
| `labelAt` | where the text goes on the line, from `0` (start) to `1` (end). In a message to itself: `0` over, `0.5` beside and `1` under |
| `status` | `prop` and `risk` change the line |
| `body` | the data that the message carries; it needs `format 3` or higher: [Interaction](../interaction.md) |

`autonumber`, alone on a line, puts a number on each message.

## Blocks

A block is a frame around some steps. The steps go indented. Close the block with `end`. Blocks can go inside blocks.

| Line | What it is |
|---|---|
| `loop "each item"` | a part that repeats |
| `opt "if there is stock"` | a part that can be skipped |
| `alt "yes"` … `else "no"` | one of several paths |
| `par "mail"` … `else "bill"` | parts at the same time |
| `critical "save"` | a part that must not be interrupted |
| `break "timeout"` | an early exit |

## Notes and dividers

| Line | What it is |
|---|---|
| `note over a, b : text` | a note above one or two of them |
| `note left of a : text`, `note right of a : text` | a note at one side |
| `divider Next day` | a line across the whole diagram |

A night job with a loop, an optional part, a divider and a message to itself.

```oak
sequence format 4
service job "Night job"
database db "Orders"
external bank "Bank"

loop "each open order"
  job -> db : read the order
  opt "older than one day"
    job -> bank : ask for the payment
    note right of bank : up to 30 s
  end
end
divider Next day
job ->> job : clean up
```

![A loop with an optional part inside, a divider and a message to itself](../../images/en/type-sequence-blocks.svg)

## A checkout with every block

```oak
sequence format 4
autonumber

actor buyer "Buyer"
service api "Orders API" [tech: nestjs]
database db "Orders" [tech: postgres]
external bank "Bank" [icon: payment]
queue mail "Mail queue" [tech: rabbitmq]

divider Checkout
buyer -> api : POST /orders [activate]
api -> db : save as pending
db --> api : id 42
loop "until the bank answers, 3 times at most"
  api -> bank : charge 30 € [activate]
  bank --> api : result [deactivate]
  break "no answer"
    api --> buyer : 504 try later
  end
end
alt "card accepted"
  par "receipt"
    api ->> mail : send the receipt
  else "stock"
    critical "one transaction"
      api -> db : reserve the items
    end
  end
  api --> buyer : 201 [deactivate]
else "card refused"
  api --> buyer : 402
end
opt "first order"
  api ->> mail : welcome
end
note over api, bank : The bank limit is 30 s
note left of buyer : Can try again
note right of mail : Sent later
```

![A checkout with a loop that can break, two paths, parts at the same time, a critical part, an optional part and notes at each side](../../images/en/type-sequence-checkout.svg)

## What a sequence cannot do

- Each message goes on its own line: there are no chains like `a -> b -> c`.
- There are no `and` branches: `par` and `alt` add branches with `else`.
- You cannot give places with `@`: the order of the lines is the order of the picture.
- A message cannot arrive from outside or go outside the diagram.
