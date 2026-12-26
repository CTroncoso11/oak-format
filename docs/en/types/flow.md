# Flow

Steps, decisions and who does them.

```oak
flow right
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

## Pieces

| Line | What it is |
|---|---|
| `id "Text"` | an action |
| `id? "Text"` | a decision; the id has no `?` |
| `start`, `end` | the first and the last point; you can add an id: `end sent` |
| `decision id "Text"` | a decision |
| `fork id` | a bar that splits or joins the path |
| `note id "Text"` | a note |
| `lane id "Title"` | a lane; its pieces go indented below |

A lane cannot hold another lane. Pieces outside the lanes go in a strip without a title.

The label of a connection that leaves a decision is drawn as a guard: `yes` becomes `[yes]`.

There are more kinds for classic flow charts, data flow and BPMN: `document`, `database`, `data`, `delay`, `predefined`, `bpmn-task`, `bpmn-gateway`, `bpmn-event` and more. They work the same way:

```oak
flow right
data input "Order file"
predefined clean "Clean the rows"
database store "Orders"
document report "Daily report"
input -> clean
clean -> store
store -> report
```

![A data shape, a predefined process, a database and a document](../../images/en/type-flow-kinds.svg)

If you write a kind that does not exist, the error lists the valid ones: `x "Text" [kind: …]`.

## Attributes of a piece

`sub` (small line), `tech`, `icon`, `status`, and the [style](../styles.md) fields.

## Attributes of a connection

`kind`, `route`, `line`, `weight`, `color`, `motion`, `speed`: see [Styles](../styles.md#connections). `via`, `exit`, `enter`, `labelAt`: see [Layout](../layout.md#routes-by-hand).
