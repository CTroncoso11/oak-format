# Tables (er)

Tables, columns and keys. Use it for a database, or for the model of the data before there is a database. If you want classes with methods, use [class](class.md).

- [A finished model](#a-finished-model)
- [Tables](#tables)
- [Relations](#relations)
- [Views and routines](#views-and-routines)
- [Chen notation](#chen-notation)
- [What an ER diagram cannot do](#what-an-er-diagram-cannot-do)

## A finished model

Users, orders and items.

```oak
er right format 4
entity users "Users"
  id uuid [pk]
  email "varchar(255)" [uk, nullable: false]
entity orders "Orders"
  id uuid [pk]
  user_id uuid [fk]
  note text [nullable]
entity order_items "Items"
  order_id uuid [fk]
  product text
  quantity int [note: "1 or more"]

users ||..o{ orders : places [fromColumns: [id], toColumns: [user_id]]
orders ||--|{ order_items : has
```

![Users, orders and items, with their columns and how they relate](../../images/en/type-er.svg)

## Tables

`entity id "Name"`, and one line for each column, indented: `name type [attributes]`.

- The id is the name of the table. The text in quotes is only the name that people see.
- Attributes of a column: `pk` (primary key), `fk` (foreign key), `uk` (unique), `nullable`, `note`.
- A column has one key. For two, write `[pk, fk]`: it shows the last one.
- A type with a comma or a bracket needs quotes: `"numeric(10,2)"`.
- An entity also takes `status`, `w`, `h` and the [style](../styles.md) fields. `fill` paints the header.

## Relations

An arrow has three parts: left end, line, right end.

```oak
er right format 4
entity a1 "a" @ 0,0
entity a2 "b" @ 320,0
entity b1 "a" @ 0,90
entity b2 "b" @ 320,90
entity c1 "a" @ 0,180
entity c2 "b" @ 320,180
entity d1 "a" @ 0,270
entity d2 "b" @ 320,270

a1 ||--|| a2 : exactly one
b1 |o--o| b2 : zero or one
c1 }|..|{ c2 : one or many
d1 }o..o{ d2 : zero or many
```

![The four crow's foot ends with their names](../../images/en/type-er-cardinalities.svg)

| Left | Right | Value | Meaning |
|---|---|---|---|
| `\|\|` | `\|\|` | `one` | exactly one |
| `\|o` | `o\|` | `zero-one` | zero or one |
| `}\|` | `\|{` | `many` | one or many |
| `}o` | `o{` | `zero-many` | zero or many |

The line is `--` when the child cannot live without the parent, and `..` when it can. So `users ||..o{ orders` says: one user has zero or many orders.

You can write the same with `->` and the fields: `a -> b [fromCard: one, toCard: zero-many, identifying: false]`. `none` draws an end with no mark. A plain `a -> b` draws one at `a` and many at `b`.

| Field | What it does |
|---|---|
| `fromCard`, `toCard` | `one`, `zero-one`, `many`, `zero-many`, `none` |
| `identifying` | `true` is a solid line, `false` a dashed one |
| `fromColumns`, `toColumns` | which columns are joined; they go together and with the same number of columns |
| `status` | `exist`, `prop`, `risk`, `open` |
| `route`, `color`, `weight`, `motion`, `speed` | the look and the [movement](../animation.md#one-arrow-that-moves) |
| `via`, `exit`, `enter`, `labelAt` | the [route by hand](../layout.md#routes-by-hand) |

## Views and routines

A view and a routine are tables drawn with a dashed border. `stereotype` says which one it is.

```oak
er right format 4
entity orders "Orders" @ 0,30
  id uuid [pk]
  buyer_id uuid [fk]
  total "numeric(10,2)"
  paid_at timestamptz [nullable]
entity items "Items" @ 330,0
  order_id uuid [pk]
  line int [pk]
  product text [note: "as sold"]
entity daily "Daily sales" [kind: view, stereotype: "materialized view"] @ 0,230
  day date
  total numeric
entity close "close_day" [kind: routine, stereotype: procedure] @ 330,240
  "in p_day" date

orders ||--|{ items : has [fromColumns: [id], toColumns: [order_id]]
daily -> orders : reads
close -> daily : refreshes
```

![Two tables, a materialized view that reads them and a procedure that refreshes it](../../images/en/type-er-views.svg)

| Kind | `stereotype` |
|---|---|
| `view` | `view`, `materialized view` |
| `routine` | `procedure`, `function`, `routine` |

## Chen notation

The classic notation with diamonds for relations and ovals for attributes. Each one is an `entity` with a `kind`.

```oak
er right format 4
entity e1 "entity" [kind: entity] @ 0,0
entity e2 "weak-entity" [kind: weak-entity] @ 200,0
entity e3 "associative" [kind: associative] @ 400,0
entity e4 "relationship" [kind: relationship] @ 600,0
entity e5 "identifying-relationship" [kind: identifying-relationship] @ 800,0
entity e6 "attribute" [kind: attribute] @ 0,130
entity e7 "key-attribute" [kind: key-attribute] @ 200,130
entity e8 "multivalued" [kind: multivalued] @ 400,130
entity e9 "derived" [kind: derived] @ 600,130
entity v1 "view" [kind: view] @ 0,260
  total numeric
entity v2 "materialized view" [kind: view, stereotype: "materialized view"] @ 190,260
  total numeric
entity r1 "routine" [kind: routine] @ 500,260
entity r2 "procedure" [kind: routine, stereotype: procedure] @ 710,260
entity r3 "function" [kind: routine, stereotype: function] @ 930,260
```

![All the kinds of entity with their names: entities, relationships, attributes, views and routines](../../images/en/type-er-pieces.svg)

| Kind | What it is |
|---|---|
| `entity` | a thing that you keep data about |
| `weak-entity` | it cannot be identified without another one |
| `associative` | a relation that is also an entity |
| `relationship` | how two entities relate |
| `identifying-relationship` | the relation that identifies a weak entity |
| `attribute` | a piece of data |
| `key-attribute` | it identifies the entity; it is underlined |
| `multivalued` | it can have several values |
| `derived` | it is calculated from others |

Join them with `->` and say `none` where the line has no mark.

```oak
er right format 4
entity student "Student" [kind: entity] @ 0,130
entity enrols "enrols" [kind: relationship] @ 250,130
entity course "Course" [kind: entity] @ 500,130
entity room "Section" [kind: weak-entity] @ 750,130
entity has "has" [kind: identifying-relationship] @ 625,250
entity sid "student_id" [kind: key-attribute] @ 0,0
entity phones "phone" [kind: multivalued] @ 0,260
entity age "age" [kind: derived] @ 140,0
entity grade "grade" [kind: attribute] @ 250,0
entity title "title" [kind: attribute] @ 500,0

sid -> student [fromCard: none, toCard: none, identifying: true]
age -> student [fromCard: none, toCard: none, identifying: true]
phones -> student [fromCard: none, toCard: none, identifying: true]
grade -> enrols [fromCard: none, toCard: none, identifying: true]
title -> course [fromCard: none, toCard: none, identifying: true]
student -> enrols [fromCard: many, toCard: none, identifying: true]
enrols -> course [fromCard: none, toCard: many, identifying: true]
course -> has [fromCard: one, toCard: none, identifying: true]
has -> room [fromCard: none, toCard: many, identifying: true]
```

![A Chen diagram: a student enrols in courses; a course has sections, which are weak entities](../../images/en/type-er-chen.svg)

## What an ER diagram cannot do

- There are no zones or schemas to group tables.
- A column cannot be joined by itself: use `fromColumns` and `toColumns`.
- There are no `tech` or `icon` fields.
