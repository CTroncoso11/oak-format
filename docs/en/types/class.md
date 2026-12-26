# Class

Classes, their members and how they relate.

```oak
class down
namespace sales "Sales"
  class Order [stereotype: "entity"]
    +id: UUID
    -items: Item[]
    +total(): Money
  class Item
    +product: string
    +quantity: number
class Payment [stereotype: "interface"]
  +pay(amount: Money): void
class CardPayment
  attr "#token: string"
  +pay(amount: Money): void

Order "1" *-- "1..*" Item : contains
CardPayment ..|> Payment
Order --> Payment : uses
```

![An order made of items, and a card payment that implements an interface](../../images/en/type-class.svg)

## Classes

`class Id "Name"`, and one line for each member, indented. The name is optional.

- Write a member as you do in UML: `+` public, `-` private, `#` protected, `~` package.
- A member with `(` is a method. The rest are attributes.
- A member that starts with `#` looks like a comment. Write `attr "#token: string"` or `method "#save()"`.
- `namespace id "Title"` groups the classes indented below.
- Attributes of a class: `stereotype`, `status` and the [style](../styles.md) fields. `fill` paints the header.

`kind` changes the shape: `object`, `package`, `component`, `node`, `actor`, `usecase`, `note`, `artifact`, `device` and more.

## Relations

| Arrow | Meaning | Read it as |
|---|---|---|
| `A --\|> B` | inheritance | A is a B |
| `A ..\|> B` | implementation | A does what B says |
| `A *-- B` | composition | A is made of B |
| `A o-- B` | aggregation | A groups B |
| `A --> B` | association | A knows B |
| `A ..> B` | dependency | A needs B |
| `A -- B` | a plain line | A and B are related |

You can turn an arrow around: `Payment <|.. CardPayment` is the same relation.

How many goes in quotes next to the arrow: `Order "1" *-- "1..*" Item`.

A relation can also [move](../animation.md#one-arrow-that-moves): `[motion: dot]`.
