# Systems (architecture)

Systems, where they live and how they talk. Use it for a picture of your services, a C4 diagram or a deployment. If you want the order of the messages, use [sequence](sequence.md). If you want the inside of the code, use [class](class.md).

- [A finished architecture](#a-finished-architecture)
- [How to write it](#how-to-write-it)
- [Boxes](#boxes)
- [Zones](#zones)
- [C4 diagrams](#c4-diagrams)
- [Deployment](#deployment)
- [Connections](#connections)
- [What an architecture cannot do](#what-an-architecture-cannot-do)

## A finished architecture

An orders API on Google Cloud, with a web shop and a bank outside.

```oak
architecture down format 4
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

## How to write it

| Line | What it is |
|---|---|
| `id "Title"` | a box |
| `id [tech: redis]` | a box with the title and the icon of that technology |
| `zone id "Title"` | an area; its boxes and inner zones go indented below |
| `a -> b : text` | a connection |

A box needs a title or a `tech`.

## Boxes

`variant` changes the look, `status` adds a tag, and the other fields add text, an icon or depth.

```oak
architecture right format 4
v0 "default" [variant: default] @ 0,0
v1 "soft" [variant: soft] @ 200,0
v2 "dark" [variant: dark] @ 400,0
v3 "ext" [variant: ext] @ 600,0
v4 "prop" [variant: prop] @ 800,0
v5 "risk" [variant: risk] @ 0,120
s0 "status: exist" [status: exist] @ 200,120
s1 "status: prop" [status: prop] @ 400,120
s2 "status: risk" [status: risk] @ 600,120
s3 "status: open" [status: open] @ 800,120
b "box3d" [box3d] @ 0,240
t [tech: redis] @ 200,240
l "lines" [lines: ["port 8080", "2 copies"]] @ 400,240
st "stereotype" [stereotype: "«service»"] @ 600,240
ic "icon" [icon: payment] @ 800,240
```

![The box variants, the status tags and the other box fields, each one with its name](../../images/en/type-architecture-boxes.svg)

| Field | Values |
|---|---|
| `tech` | a key of the [catalogue](../icons.md#technologies); gives title, small text and icon |
| `lines` | a list of small texts: `["port 8080", "2 copies"]` |
| `stereotype` | the small text below the title |
| `icon` | an [icon](../icons.md#icons) |
| `variant` | `default`, `soft`, `dark`, `ext` (outside your system), `prop` (proposed), `risk` |
| `box3d` | draws it as a 3D node |
| `status` | `exist` (implemented), `prop` (proposed), `risk`, `open` |
| `kind` | a C4 shape, see [C4 diagrams](#c4-diagrams) |
| `width`, `w`, `h` | the size of the box |
| `source` | where it is in your code; it is not drawn |

It also takes the [style](../styles.md) fields.

With `format 3` or higher a box can also show [data](../data.md): a table, a meter, a number and [endpoints](../data.md#endpoints).

## Zones

A zone is an area with a title. Zones can be inside zones.

```oak
architecture right format 4
zone z0 "plain" [kind: plain, note: "note"]
  n0 "A box" @ 0,0
zone z1 "gcp" [kind: gcp, note: "note"]
  n1 "A box" @ 300,0
zone z2 "country" [kind: country, note: "note"]
  n2 "A box" @ 600,0
zone z3 "store" [kind: store, note: "note"]
  n3 "A box" @ 0,170
zone z4 "boundary" [kind: boundary, note: "note"]
  n4 "A box" @ 300,170
zone z5 "enterprise-boundary" [kind: enterprise-boundary, note: "note"]
  n5 "A box" @ 600,170
zone z6 "system-boundary" [kind: system-boundary, note: "note"]
  n6 "A box" @ 0,340
zone z7 "container-boundary" [kind: container-boundary, note: "note"]
  n7 "A box" @ 300,340
zone z8 "deployment-node" [kind: deployment-node, note: "note"]
  n8 "A box" @ 600,340
```

![The nine kinds of zone with their names, each one with a box inside](../../images/en/type-architecture-zones.svg)

| Kind | What it is for |
|---|---|
| `plain` | any group; it is the kind when you write none |
| `gcp` | a Google Cloud project or network |
| `country` | a country or region |
| `store` | a place where data lives |
| `boundary` | a C4 boundary |
| `enterprise-boundary` | what belongs to the company |
| `system-boundary` | the inside of one system |
| `container-boundary` | the inside of one container |
| `deployment-node` | a machine or a place where software runs |

A zone also takes `note`, a small text below the title. The C4 boundaries and `deployment-node` do not draw it.

## C4 diagrams

`kind` in a box gives the C4 shapes.

```oak
architecture right format 4
x0 "box" [kind: box] @ 0,0
x1 "person" [kind: person] @ 270,0
x2 "external-person" [kind: external-person] @ 540,0
x3 "system" [kind: system] @ 810,0
x4 "external-system" [kind: external-system] @ 0,260
x5 "container" [kind: container] @ 270,260
x6 "component" [kind: component] @ 540,260
x7 "database" [kind: database] @ 810,260
x8 "queue" [kind: queue] @ 0,520
x9 "webapp" [kind: webapp] @ 270,520
x10 "mobile" [kind: mobile] @ 540,520
```

![The box kinds with their names: person, system, container, component, database, queue, web application and mobile application](../../images/en/type-architecture-c4-pieces.svg)

| Kind | What it is |
|---|---|
| `person`, `external-person` | a user of the system, inside or outside the company |
| `system`, `external-system` | a whole system, yours or of another |
| `container` | an application or service that runs by itself |
| `component` | a part inside a container |
| `database`, `queue` | a container that keeps data or messages |
| `webapp`, `mobile` | a container that the person sees |
| `box` | the normal box |

The levels of C4 are four pictures: context (people and systems), container (inside one system), component (inside one container) and code (use [class](class.md)). This is a container diagram.

```oak
architecture right format 4
iconColor brand

buyer "Buyer" [kind: person, lines: ["Buys on the web"]]
zone shop "Shop" [kind: system-boundary]
  web "Web shop" [kind: webapp, stereotype: "Container: React"]
  app "Buyer app" [kind: mobile, stereotype: "Container: Flutter"]
  api "Orders API" [kind: container, stereotype: "Container: NestJS"]
  jobs "Mail jobs" [kind: queue, stereotype: "Container: RabbitMQ"]
  db "Orders" [kind: database, stereotype: "Container: PostgreSQL"]
bank "Bank" [kind: external-system]

buyer -> web : buys
buyer -> app : buys
web -> api : calls
app -> api : calls
api -> db : reads and writes
api -> jobs : order paid [async]
api -> bank : charges
```

![A C4 container diagram of a shop, with a buyer, five containers inside the system and a bank](../../images/en/type-architecture-c4.svg)

The small text in brackets comes from the kind. Write `stereotype` to say more, like the technology.

## Deployment

Where each piece runs: `deployment-node` zones, one inside another, and `box3d` for what runs there.

```oak
architecture right format 4
iconColor brand

zone phone "Buyer phone" [kind: deployment-node, note: "iOS or Android"]
  app "Buyer app" [tech: mobile]
zone cloud "Cloud region" [kind: deployment-node]
  zone run "App server" [kind: deployment-node, note: "3 copies"]
    api "Orders API" [tech: nestjs, box3d]
  zone data "Database server" [kind: deployment-node]
    db "Orders" [tech: postgres, box3d]
    copy "Read copy" [tech: postgres, variant: prop, box3d]

app -> api : HTTPS
api -> db : writes
db -> copy : replicates [async]
```

![A deployment diagram: a phone talks to an app server in a cloud region, which writes to a database that has a read copy](../../images/en/type-architecture-deployment.svg)

The UML shapes of deployment (`device`, `artifact`, `execution-environment`) are in [class](class.md#deployment-diagrams).

## Connections

The arrow points where the **data** goes. `->` is one way and `<->` is both ways.

| Field | What it does |
|---|---|
| `kind` | `flow`, `both`, `ret`, `prop`, `risk`, `sync`, `async`, `plain`, `message`, `association`; [see them](flow.md#connections) |
| `start`, `end` | the shape of each end; [see them](flow.md#connections) |
| `route`, `line`, `weight`, `color`, `motion`, `speed` | the look and the movement: [Styles](../style-fields.md#lines) |
| `via`, `exit`, `enter`, `labelAt` | the route by hand: [Layout](../layout.md#routes-by-hand) |
| `evidence` | code lines that prove the connection: `["src/orders.ts:12"]`; not drawn |

## What an architecture cannot do

- A box cannot be inside a box. Use a zone. Lines indented under a box are read as more boxes, with no error.
- A connection joins two boxes. It cannot point at a zone.
- There are no decisions or steps: use a [flow](flow.md).
