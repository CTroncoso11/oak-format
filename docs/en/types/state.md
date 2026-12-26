# State

The states of one thing and what moves it from one to the next.

```oak
state right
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

## States

| Line | What it is |
|---|---|
| `state id "Name"` | a state |
| `start`, `end` | the first and the last point; you can add an id |
| `choice id` | a point where the path depends on a condition |
| `fork id`, `join id` | paths that split and join |
| `history id` | returns to the last inner state |

`junction`, `deep-history`, `entry-point`, `exit-point` and `terminate` also exist.

States indented below a state are **inside** it.

Here every state needs its word: `idle "Idle"` is an error, `state idle "Idle"` is right.

## Attributes

- `entry`, `do`, `exit`: what happens when you arrive, while you stay and when you leave.
- `note`, `status` and the [style](../styles.md) fields.

Transitions take the same attributes as [connections](../styles.md#connections).
