# Architecture

Systems, where they live and how they talk.

```oak
architecture down
iconColor brand

web "Web shop" [tech: react]
bank "Bank" [variant: ext, icon: payment]
zone cloud "Google Cloud" [kind: gcp]
  api "Orders API" [tech: gcp.cloudrun, lines: ["NestJS", "min 1 copy"], status: exist]
  zone data "Data" [note: "private network"]
    db "Orders" [tech: gcp.cloudsql, box3d]
    events "Events" [tech: gcp.pubsub]

web -> api : REST
bank <-> api : payments
api -> db : SQL
api -> events : order paid [async]
```

![An orders API on Google Cloud with its database and its events; a web shop and an external bank talk to it](../../images/en/type-architecture.svg)

## Pieces

| Line | What it is |
|---|---|
| `id "Title"` | a box |
| `id [tech: redis]` | a box with the title and the icon of that technology |
| `zone id "Title"` | an area; its boxes and inner zones go indented below |

A box needs a title or a `tech`.

## Attributes of a box

| Field | Values |
|---|---|
| `tech` | a key of the [catalogue](../icons.md#technologies); gives title, small text and icon |
| `lines` | a list of small texts: `["port 8080", "2 copies"]` |
| `stereotype` | the small text below the title |
| `icon` | an [icon](../icons.md#icons) |
| `variant` | `default`, `soft`, `dark`, `ext` (outside your system), `prop` (proposed), `risk` |
| `box3d` | draws it as a 3D node |
| `status` | `exist`, `prop`, `risk`, `open` |
| `width` | the width of the box |
| `source` | where it is in your code; only for you |

It also takes the [style](../styles.md) fields.

## Attributes of a zone

`kind` and `note` (a small text below the title). The kinds are `plain` (the default), `gcp`, `country`, `store` and the C4 boundaries `boundary`, `enterprise-boundary`, `system-boundary`, `container-boundary`, `deployment-node`.

## C4 diagrams

`kind` in a box gives the C4 shapes: `person`, `external-person`, `system`, `external-system`, `container`, `component`, `database`, `queue`, `webapp`, `mobile`.

```oak
architecture down
buyer "Buyer" [kind: person, lines: ["Buys on the web"]]
zone shop "Shop" [kind: system-boundary]
  web "Web shop" [kind: webapp, stereotype: "Container: React"]
  api "Orders API" [kind: container, stereotype: "Container: NestJS"]
  db "Orders" [kind: database, stereotype: "Container: PostgreSQL"]
bank "Bank" [kind: external-system]

buyer -> web : buys
web -> api : calls
api -> db : reads and writes
api -> bank : charges
```

![A C4 container diagram of a shop](../../images/en/type-architecture-c4.svg)

## Connections

The arrow points where the **data** goes. `kind`, `route`, `line`, `weight`, `color`, `motion` and `speed` are in [Styles](../styles.md#connections). `evidence` is a list of code lines that prove the connection: `[evidence: ["src/orders.ts:12"]]`.
