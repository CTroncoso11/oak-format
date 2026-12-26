# Arquitectura (architecture)

Sistemas, dónde viven y cómo se hablan.

```oak
architecture down
iconColor brand

web "Tienda web" [tech: react]
bank "Banco" [variant: ext, icon: payment]
zone cloud "Google Cloud" [kind: gcp]
  api "API de pedidos" [tech: gcp.cloudrun, lines: ["NestJS", "mín. 1 copia"], status: exist]
  zone data "Datos" [note: "red privada"]
    db "Pedidos" [tech: gcp.cloudsql, box3d]
    events "Eventos" [tech: gcp.pubsub]

web -> api : REST
bank <-> api : pagos
api -> db : SQL
api -> events : pedido pagado [async]
```

![Una API de pedidos en Google Cloud con su base de datos y sus eventos; una tienda web y un banco externo hablan con ella](../../images/es/type-architecture.svg)

## Piezas

| Línea | Qué es |
|---|---|
| `id "Título"` | una caja |
| `id [tech: redis]` | una caja con el título y el ícono de esa tecnología |
| `zone id "Título"` | un área; sus cajas y zonas interiores van indentadas debajo |

Una caja necesita un título o un `tech`.

## Atributos de una caja

| Campo | Valores |
|---|---|
| `tech` | una clave del [catálogo](../icons.md#tecnologías); da título, texto pequeño e ícono |
| `lines` | una lista de textos pequeños: `["puerto 8080", "2 copias"]` |
| `stereotype` | el texto pequeño bajo el título |
| `icon` | un [ícono](../icons.md#íconos) |
| `variant` | `default`, `soft`, `dark`, `ext` (fuera de tu sistema), `prop` (propuesto), `risk` |
| `box3d` | la dibuja como un nodo 3D |
| `status` | `exist`, `prop`, `risk`, `open` |
| `width` | el ancho de la caja |
| `source` | dónde está en tu código; solo para ti |

También acepta los campos de [estilo](../styles.md).

## Atributos de una zona

`kind` y `note` (un texto pequeño bajo el título). Los tipos son `plain` (por defecto), `gcp`, `country`, `store` y los límites C4 `boundary`, `enterprise-boundary`, `system-boundary`, `container-boundary`, `deployment-node`.

## Diagramas C4

`kind` en una caja da las formas C4: `person`, `external-person`, `system`, `external-system`, `container`, `component`, `database`, `queue`, `webapp`, `mobile`.

```oak
architecture down
buyer "Comprador" [kind: person, lines: ["Compra en la web"]]
zone shop "Tienda" [kind: system-boundary]
  web "Tienda web" [kind: webapp, stereotype: "Container: React"]
  api "API de pedidos" [kind: container, stereotype: "Container: NestJS"]
  db "Pedidos" [kind: database, stereotype: "Container: PostgreSQL"]
bank "Banco" [kind: external-system]

buyer -> web : compra
web -> api : llama
api -> db : lee y escribe
api -> bank : cobra
```

![Un diagrama C4 de contenedores de una tienda](../../images/es/type-architecture-c4.svg)

## Conexiones

La flecha apunta hacia donde van los **datos**. `kind`, `route`, `line`, `weight`, `color`, `motion` y `speed` están en [Estilos](../styles.md#conexiones). `evidence` es una lista de líneas de código que prueban la conexión: `[evidence: ["src/orders.ts:12"]]`.
