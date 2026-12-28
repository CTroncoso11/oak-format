# Classes (class)

Classes, their members and how they relate. With `kind` it also draws the other UML pictures of the structure: objects, use cases, components and deployment. If you want database tables, use [er](er.md).

- [A finished class diagram](#a-finished-class-diagram)
- [Classes](#classes)
- [Relations](#relations)
- [All the kinds of box](#all-the-kinds-of-box)
- [Use case diagrams](#use-case-diagrams)
- [Component diagrams](#component-diagrams)
- [Deployment diagrams](#deployment-diagrams)
- [What a class diagram cannot do](#what-a-class-diagram-cannot-do)

## A finished class diagram

An order made of items, and a card payment that implements an interface.

```oak
class down format 4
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

A bigger one, with two namespaces, an amount at each end and the role of one end.

```oak
class right format 4
namespace sales "Sales"
  class Order "Order" [stereotype: "entity"] @ 250,0
    +id: UUID
    -items: Item[]
    +total(): Money
  class Item [stereotype: "value"] @ 510,0
    +product: string
    +quantity: number
namespace payment "Payment"
  class Payment [stereotype: "interface"] @ 0,190
    +pay(amount: Money): void
  class CardPayment @ 0,0
    attr "#token: string"
    +pay(amount: Money): void
class Buyer @ 250,240
  +name: string

Order "1" *-- "1..*" Item : contains
CardPayment ..|> Payment
Order ..> Payment : uses [exit: left, enter: right]
Buyer "1" --> "*" Order : places [toRole: "history"]
```

![Two namespaces, sales and payments, with an order, its items, a buyer and two ways of payment](../../images/en/type-class-namespaces.svg)

## Classes

`class Id "Name"`, and one line for each member, indented. The name is optional.

- Write a member as you do in UML: `+` public, `-` private, `#` protected, `~` package.
- A member with `(` is a method. The rest are attributes.
- A member that starts with `#` looks like a comment. Write `attr "#token: string"` or `method "#save()"`.
- `namespace id "Title"` groups the classes indented below. A namespace cannot be inside another one.
- Attributes of a class: `stereotype`, `kind`, `ports`, `status`, `w`, `h` and the [style](../styles.md) fields. `fill` paints the header.

## Relations

```oak
class right format 4
class a0 "A" @ 0,0
class b0 "B" @ 260,0
class a1 "A" @ 470,0
class b1 "B" @ 730,0
class a2 "A" @ 940,0
class b2 "B" @ 1200,0
class a3 "A" @ 0,90
class b3 "B" @ 260,90
class a4 "A" @ 470,90
class b4 "B" @ 730,90
class a5 "A" @ 940,90
class b5 "B" @ 1200,90
class a6 "A" @ 0,180
class b6 "B" @ 260,180
class a7 "A" @ 470,180
class b7 "B" @ 730,180
class a8 "A" @ 940,180
class b8 "B" @ 1200,180
class a9 "A" @ 0,270
class b9 "B" @ 260,270
class a10 "A" @ 470,270
class b10 "B" @ 730,270
class a11 "A" @ 940,270
class b11 "B" @ 1200,270
a0 --|> b0 : inheritance
a1 ..|> b1 : implementation
a2 *-- b2 : composition
a3 o-- b3 : aggregation
a4 --> b4 : association
a5 ..> b5 : dependency
a6 -- b6 : a plain line
a7 -- b7 : directed-association [kind: directed-association]
a8 -- b8 : usage [kind: usage]
a9 -- b9 : include [kind: include]
a10 -- b10 : extend [kind: extend]
a11 -- b11 : anchor [kind: anchor]
```

![The twelve relations between two classes, each one with its name](../../images/en/type-class-relations.svg)

| Arrow | Meaning | Read it as |
|---|---|---|
| `A --\|> B` | inheritance | A is a B |
| `A ..\|> B` | implementation | A does what B says |
| `A *-- B` | composition | A is made of B |
| `A o-- B` | aggregation | A groups B |
| `A --> B` | association, without an arrowhead | A knows B |
| `A ..> B` | dependency | A needs B |
| `A -- B` | a plain line | A and B are related |

Four more have no arrow of their own: write `A -- B [kind: …]`.

| `kind` | What it says |
|---|---|
| `directed-association` | A knows B, and B does not know A |
| `usage` | A uses B |
| `include` | the use case A always does B |
| `extend` | the use case A sometimes adds to B |
| `anchor` | joins a note to what it talks about |

You can turn an arrow around: `Payment <|.. CardPayment` is the same relation.

How many goes in quotes next to the arrow: `Order "1" *-- "1..*" Item`. The role goes in `fromRole` and `toRole`.

A relation also takes `route`, `color`, `weight`, `motion`, `speed` and the [route by hand](../layout.md#routes-by-hand). `line` and `start`, `end` are part of the notation, so you cannot change them.

## All the kinds of box

```oak
class right format 4
class a "class" [kind: class] @ 0,0
  +id: UUID
  +save()
class b "object" [kind: object] @ 220,0
  total = 30
class c "package" [kind: package] @ 440,0
class d "component" [kind: component] @ 660,0
class e "node" [kind: node] @ 0,150
class f "device" [kind: device] @ 220,150
class g "execution-environment" [kind: execution-environment] @ 440,150
class h "artifact" [kind: artifact] @ 700,150
class i "actor" [kind: actor] @ 0,290
class j "usecase" [kind: usecase] @ 150,310
class k "note" [kind: note] @ 370,305
class l "provided-interface" [kind: provided-interface] @ 540,310
class m "required-interface" [kind: required-interface] @ 700,310
class n "provided" [kind: component, ports: provided] @ 0,430
class o "required" [kind: component, ports: required] @ 220,430
class p "both" [kind: component, ports: both] @ 440,430
```

![All the kinds of box of a class diagram with their names, and a component with each kind of port](../../images/en/type-class-pieces.svg)

| Kind | What it is | Picture of |
|---|---|---|
| `class` | a class; the kind when you write none | classes |
| `object` | one instance, with its values | objects |
| `package` | a folder of things | packages |
| `component` | a part of the software that can be replaced | components |
| `provided-interface` | what a component offers | components |
| `required-interface` | what a component needs | components |
| `node` | a machine | deployment |
| `device` | a physical machine | deployment |
| `execution-environment` | software that runs other software | deployment |
| `artifact` | a file that you deploy | deployment |
| `actor` | who uses the system | use cases |
| `usecase` | something that the system does for an actor | use cases |
| `note` | a comment | all |

## Use case diagrams

Who uses the system and for what. A `namespace` is the border of the system. Write `«include»` and `«extend»` in the label: they are not added by themselves.

```oak
class right format 4
class buyer "Buyer" [kind: actor] @ 0,110
namespace shop "Web shop"
  class browse "Browse products" [kind: usecase] @ 170,0
  class buy "Place an order" [kind: usecase] @ 170,130
  class coupon "Use a coupon" [kind: usecase] @ 170,260
  class login "Sign in" [kind: usecase] @ 480,40
  class pay "Pay" [kind: usecase] @ 480,200
class bank "Bank" [kind: actor] @ 740,190

buyer -- browse
buyer -- buy
pay -- bank
buy -- login : «include» [kind: include]
buy -- pay : «include» [kind: include]
coupon -- buy : «extend» [kind: extend]
```

![A use case diagram: a buyer browses and places an order inside the web shop, which includes sign in and pay with a bank](../../images/en/type-class-use-cases.svg)

## Component diagrams

The parts of the software and what each one offers and needs. `ports` draws the small signs on a component: `provided`, `required` or `both`.

```oak
class right format 4
class web "Web shop" [kind: component, ports: required] @ 0,40
class api "Orders" [kind: component, ports: both] @ 280,40
class pay "Payments" [kind: component, ports: provided] @ 560,40
class iorders "IOrders" [kind: provided-interface] @ 290,180
class note "Same version in all copies" [kind: note] @ 560,180

web ..> api : calls [kind: usage]
api ..> pay : charges [kind: usage]
api -- iorders
note -- pay [kind: anchor]
```

![Three components joined by the interfaces that they need and offer, with an interface and a note](../../images/en/type-class-components.svg)

## Deployment diagrams

Which file runs on which machine.

```oak
class right format 4
class phone "Buyer phone" [kind: device] @ 0,0
class server "Server" [kind: node] @ 330,0
class jvm "Node.js 22" [kind: execution-environment] @ 330,140
class jar "orders.tar.gz" [kind: artifact] @ 640,140
class app "shop.apk" [kind: artifact] @ 0,140

phone -- server : HTTPS
app ..> phone : deploy [kind: usage]
jar ..> jvm : deploy [kind: usage]
jvm -- server
```

![A phone and a server with a Node.js environment, and the two files that are deployed on them](../../images/en/type-class-deployment.svg)

## What a class diagram cannot do

- A `package` box does not hold other boxes. To put boxes inside a frame, use `namespace`.
- A connection cannot point at a namespace.
- There is no nesting of nodes. For machines inside machines, use [architecture](architecture.md#deployment).
