# Sequence

Who talks to whom, in order of time.

```oak
sequence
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

`participant id "Name"`, or a more exact word: `actor`, `service`, `database`, `queue`, `external`. Attributes: `tech`, `icon`, `status`.

They are drawn from left to right in the order in which you write them.

## Messages

| Line | Meaning |
|---|---|
| `a -> b : text` | a call that waits |
| `a ->> b : text` | a message that does not wait |
| `a --> b : text` | an answer |
| `a -> b : text [kind: create]` | creates the other one |
| `a -> b : text [kind: destroy]` | ends the other one |
| `a -> a : text` | a message to itself |

`activate` starts the activity bar of the one who receives. `deactivate` ends the bar of the one who sends. `status` marks a message as `prop` or `risk`.

`autonumber` puts a number on each message.

## Blocks, notes and dividers

| Line | What it is |
|---|---|
| `loop "each item"` | a part that repeats |
| `opt "if there is stock"` | a part that can be skipped |
| `alt "yes"` … `else "no"` | one of several paths |
| `par "mail"` … `else "bill"` | parts at the same time |
| `critical "save"`, `break "timeout"` | a part that must not stop, and an early exit |
| `note over a, b : text` | a note above one or two of them |
| `note left of a : text`, `note right of a : text` | a note at one side |
| `divider Next day` | a line across the whole diagram |

The steps of a block go indented. Close the block with `end`. Blocks can go inside blocks.

```oak
sequence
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
