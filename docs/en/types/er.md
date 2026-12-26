# Entity–relationship

Tables, columns and keys.

```oak
er right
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
- A type with a comma or a bracket needs quotes: `"numeric(10,2)"`.
- An entity also takes `status` and the [style](../styles.md) fields. `fill` paints the header.

## Relations

An arrow has three parts: left end, line, right end.

| Left | Right | Meaning |
|---|---|---|
| `\|\|` | `\|\|` | exactly one |
| `\|o` | `o\|` | zero or one |
| `}\|` | `\|{` | one or many |
| `}o` | `o{` | zero or many |

The line is `--` when the child cannot live without the parent, and `..` when it can.

So `users ||..o{ orders` says: one user has zero or many orders.

`a -> b` also works, without saying how many.

`fromColumns` and `toColumns` say which columns are joined. They go together and with the same number of columns.

A relation can also [move](../animation.md#one-arrow-that-moves): `[motion: dot]`.
