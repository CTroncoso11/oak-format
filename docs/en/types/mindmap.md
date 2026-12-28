# Ideas (mindmap)

One idea and its branches. Use it to put ideas in order, such as the parts of a product, the options of a decision or the topics of a meeting.

- [A first mind map](#a-first-mind-map)
- [Lines and branches](#lines-and-branches)
- [What a branch can have](#what-a-branch-can-have)
- [All branches to one side](#all-branches-to-one-side)
- [Traps](#traps)

## A first mind map

```oak
mindmap format 4
root Online shop [icon: store]
  Sell
    Catalogue
    Offers [status: prop]
  Deliver [icon: container]
    Own trucks
    Partners [note: "2 days or less"]
  Grow
    SEO
    Friends
```

![A mind map of an online shop with three branches](../../images/en/type-mindmap.svg)

## Lines and branches

- `root Text` is the centre. There is only one.
- Every line below is a branch. More indentation means a deeper branch.
- Texts need no quotes. You can also start a branch with `- ` or `* `.
- Each main branch gets its own colour.
- `layout both` (the default) puts branches on the two sides. `layout right` puts all of them on the right.

## What a branch can have

| Attribute | What it does |
|---|---|
| `icon` | an [icon](../icons.md#icons) before the text |
| `tech` | the title and icon of a [technology](../icons.md#technologies); the text can then be left out: `[tech: redis]` |
| `note` | a small text inside the box |
| `status` | `exist`, `prop`, `risk` or `open` |
| `w`, `h` | a fixed width and height of the box |

## All branches to one side

```oak
mindmap format 4
layout right
root Online shop [icon: store]
  Status [icon: check]
    It exists [status: exist]
    A proposal [status: prop]
    A risk [status: risk]
    An open question [status: open]
  Technologies
    [tech: postgres]
    [tech: redis]
    Cards [icon: payment]
  Size and notes
    Returns [note: "30 days, free in the shop"]
    A wide box [w: 260, h: 60]
```

![A mind map with all its branches on the right: the four statuses, two technologies, a note and a wide box](../../images/en/type-mindmap-right.svg)

## Traps

- A second line without indentation is a second root, and that is an error.

```oak invalid
mindmap format 4
root Shop
Deliver
```

```text
3:1 There is only one root: indent this line under “root” to make it a branch.
```
