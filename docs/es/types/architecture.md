# Sistemas (architecture)

Sistemas, dónde viven y cómo se hablan. Úsala para una imagen de tus servicios, un diagrama C4 o un despliegue. Si quieres el orden de los mensajes, usa [secuencia](sequence.md). Si quieres el interior del código, usa [clases](class.md).

- [Una arquitectura terminada](#una-arquitectura-terminada)
- [Cómo se escribe](#cómo-se-escribe)
- [Cajas](#cajas)
- [Zonas](#zonas)
- [Diagramas C4](#diagramas-c4)
- [Despliegue](#despliegue)
- [Conexiones](#conexiones)
- [Lo que una arquitectura no puede hacer](#lo-que-una-arquitectura-no-puede-hacer)

## Una arquitectura terminada

Una API de pedidos en Google Cloud, con una tienda web y un banco afuera.

```oak
architecture down format 4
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

## Cómo se escribe

| Línea | Qué es |
|---|---|
| `id "Título"` | una caja |
| `id [tech: redis]` | una caja con el título y el ícono de esa tecnología |
| `zone id "Título"` | un área; sus cajas y zonas interiores van indentadas debajo |
| `a -> b : texto` | una conexión |

Una caja necesita un título o un `tech`.

## Cajas

`variant` cambia el aspecto, `status` agrega una etiqueta y los otros campos agregan texto, un ícono o volumen.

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
l "lines" [lines: ["puerto 8080", "2 copias"]] @ 400,240
st "stereotype" [stereotype: "«servicio»"] @ 600,240
ic "icon" [icon: payment] @ 800,240
```

![Las variantes de caja, las etiquetas de estado y los otros campos de una caja, cada uno con su nombre](../../images/es/type-architecture-boxes.svg)

| Campo | Valores |
|---|---|
| `tech` | una clave del [catálogo](../icons.md#tecnologías); da título, texto pequeño e ícono |
| `lines` | una lista de textos pequeños: `["puerto 8080", "2 copias"]` |
| `stereotype` | el texto pequeño bajo el título |
| `icon` | un [ícono](../icons.md#íconos) |
| `variant` | `default`, `soft`, `dark`, `ext` (fuera de tu sistema), `prop` (propuesto), `risk` |
| `box3d` | la dibuja como un nodo 3D |
| `status` | `exist` (implementado), `prop` (propuesto), `risk`, `open` |
| `kind` | una forma C4, mira [Diagramas C4](#diagramas-c4) |
| `width`, `w`, `h` | el tamaño de la caja |
| `source` | dónde está en tu código; no se dibuja |

También acepta los campos de [estilo](../styles.md).

Con `format 3` o superior una caja además puede mostrar [datos](../data.md): una tabla, un medidor, un número y [endpoints](../data.md#endpoints).

## Zonas

Una zona es un área con título. Puede haber zonas dentro de zonas.

```oak
architecture right format 4
zone z0 "plain" [kind: plain, note: "nota"]
  n0 "Una caja" @ 0,0
zone z1 "gcp" [kind: gcp, note: "nota"]
  n1 "Una caja" @ 300,0
zone z2 "country" [kind: country, note: "nota"]
  n2 "Una caja" @ 600,0
zone z3 "store" [kind: store, note: "nota"]
  n3 "Una caja" @ 0,170
zone z4 "boundary" [kind: boundary, note: "nota"]
  n4 "Una caja" @ 300,170
zone z5 "enterprise-boundary" [kind: enterprise-boundary, note: "nota"]
  n5 "Una caja" @ 600,170
zone z6 "system-boundary" [kind: system-boundary, note: "nota"]
  n6 "Una caja" @ 0,340
zone z7 "container-boundary" [kind: container-boundary, note: "nota"]
  n7 "Una caja" @ 300,340
zone z8 "deployment-node" [kind: deployment-node, note: "nota"]
  n8 "Una caja" @ 600,340
```

![Los nueve tipos de zona con sus nombres, cada uno con una caja dentro](../../images/es/type-architecture-zones.svg)

| Tipo | Para qué sirve |
|---|---|
| `plain` | cualquier grupo; es el tipo cuando no escribes ninguno |
| `gcp` | un proyecto o una red de Google Cloud |
| `country` | un país o una región |
| `store` | un lugar donde viven datos |
| `boundary` | un límite C4 |
| `enterprise-boundary` | lo que pertenece a la empresa |
| `system-boundary` | el interior de un sistema |
| `container-boundary` | el interior de un contenedor |
| `deployment-node` | una máquina o un lugar donde corre software |

Una zona también acepta `note`, un texto pequeño bajo el título. Los límites C4 y `deployment-node` no lo dibujan.

## Diagramas C4

`kind` en una caja da las formas C4.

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

![Los tipos de caja con sus nombres: persona, sistema, contenedor, componente, base de datos, cola, aplicación web y aplicación móvil](../../images/es/type-architecture-c4-pieces.svg)

| Tipo | Qué es |
|---|---|
| `person`, `external-person` | un usuario del sistema, dentro o fuera de la empresa |
| `system`, `external-system` | un sistema completo, tuyo o de otro |
| `container` | una aplicación o servicio que corre por sí solo |
| `component` | una parte dentro de un contenedor |
| `database`, `queue` | un contenedor que guarda datos o mensajes |
| `webapp`, `mobile` | un contenedor que la persona ve |
| `box` | la caja normal |

Los niveles de C4 son cuatro imágenes: contexto (personas y sistemas), contenedores (dentro de un sistema), componentes (dentro de un contenedor) y código (usa [clases](class.md)). Este es un diagrama de contenedores.

```oak
architecture right format 4
iconColor brand

buyer "Comprador" [kind: person, lines: ["Compra en la web"]]
zone shop "Tienda" [kind: system-boundary]
  web "Tienda web" [kind: webapp, stereotype: "Container: React"]
  app "App del comprador" [kind: mobile, stereotype: "Container: Flutter"]
  api "API de pedidos" [kind: container, stereotype: "Container: NestJS"]
  jobs "Correos" [kind: queue, stereotype: "Container: RabbitMQ"]
  db "Pedidos" [kind: database, stereotype: "Container: PostgreSQL"]
bank "Banco" [kind: external-system]

buyer -> web : compra
buyer -> app : compra
web -> api : llama
app -> api : llama
api -> db : lee y escribe
api -> jobs : pedido pagado [async]
api -> bank : cobra
```

![Un diagrama C4 de contenedores de una tienda, con un comprador, cinco contenedores dentro del sistema y un banco](../../images/es/type-architecture-c4.svg)

El texto pequeño entre corchetes viene del tipo. Escribe `stereotype` para decir más, como la tecnología.

## Despliegue

Dónde corre cada pieza: zonas `deployment-node`, unas dentro de otras, y `box3d` para lo que corre ahí.

```oak
architecture right format 4
iconColor brand

zone phone "Teléfono del comprador" [kind: deployment-node, note: "iOS o Android"]
  app "App del comprador" [tech: mobile]
zone cloud "Región de la nube" [kind: deployment-node]
  zone run "Servidor de apps" [kind: deployment-node, note: "3 copias"]
    api "API de pedidos" [tech: nestjs, box3d]
  zone data "Servidor de base de datos" [kind: deployment-node]
    db "Pedidos" [tech: postgres, box3d]
    copy "Copia de lectura" [tech: postgres, variant: prop, box3d]

app -> api : HTTPS
api -> db : escribe
db -> copy : replica [async]
```

![Un diagrama de despliegue: un teléfono habla con un servidor de aplicaciones en una región de la nube, que escribe en una base de datos con una copia de lectura](../../images/es/type-architecture-deployment.svg)

Las formas UML de despliegue (`device`, `artifact`, `execution-environment`) están en [clases](class.md#diagramas-de-despliegue).

## Conexiones

La flecha apunta hacia donde van los **datos**. `->` es en un sentido y `<->` en los dos.

| Campo | Qué hace |
|---|---|
| `kind` | `flow`, `both`, `ret`, `prop`, `risk`, `sync`, `async`, `plain`, `message`, `association`; [míralos](flow.md#conexiones) |
| `start`, `end` | la forma de cada extremo; [míralas](flow.md#conexiones) |
| `route`, `line`, `weight`, `color`, `motion`, `speed` | el aspecto y el movimiento: [Estilos](../style-fields.md#líneas) |
| `via`, `exit`, `enter`, `labelAt` | la ruta a mano: [Disposición](../layout.md#rutas-a-mano) |
| `evidence` | líneas de código que prueban la conexión: `["src/orders.ts:12"]`; no se dibuja |

## Lo que una arquitectura no puede hacer

- Una caja no puede ir dentro de otra caja. Usa una zona. Las líneas indentadas bajo una caja se leen como más cajas, sin error.
- Una conexión une dos cajas. No puede apuntar a una zona.
- No hay decisiones ni pasos: usa un [flujo](flow.md).
