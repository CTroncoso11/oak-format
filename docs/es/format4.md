# Formato 4: valores, plantillas, cadenas y paquetes

Escribe `format 4` al final de la primera línea, o `[format: 4]` en una línea `pages`. Trae todo lo de format 2 y format 3, y agrega unas maneras de escribir menos y compartir un aspecto.

- [Constantes](#constantes)
- [Plantillas](#plantillas)
- [Cadenas](#cadenas)
- [Estilos basados en estilos](#estilos-basados-en-estilos)
- [Paquetes en un archivo](#paquetes-en-un-archivo)

## Constantes

```oak
architecture right format 4
title "Tienda {{version}}"
value version "2.1"
value region "Chile"

shop "Tienda {{version}}" [tech: react]
api "API {{region}}" [tech: nestjs]
db "Pedidos" [tech: postgres]

shop -> api -> db : pedido nuevo
```

![Una tienda, una API y una base de datos unidas en fila; los títulos muestran los valores 2.1 y Chile](../images/es/format4-values.svg)

`value nombre "texto"` le da un nombre a un texto. Escribe `{{nombre}}` donde lo quieras. Funciona en títulos, subtítulos, etiquetas de conexiones, zonas, pasos y mensajes, y en `title`, `kicker` y `lead` de la raíz. Nunca funciona en ids, cuerpos, iconos, `tech` ni nombres.

Un nombre que no existe queda tal como está escrito y da un aviso. Un valor no puede llevar otro `{{...}}`; escribe el texto final en el valor.

## Plantillas

```oak
architecture right format 4

template service [tech: nestjs, class: critical]
template database [tech: postgres, class: critical]
style .critical [stroke: red, weight: 2.4]
style .quiet [line: dashed, opacity: 0.5]

web "Web" [tech: react]
api "Pedidos" [as: service]
db "Base de pedidos" [as: database]
reports "Reportes" [as: service, class: quiet]

web -> api
api -> db
api -> reports
```

![Una web, dos servicios con borde rojo y una base de datos; el servicio de reportes tiene borde discontinuo](../images/es/format4-templates.svg)

`template nombre [campos]` guarda campos de una caja: su texto, `tech`, `icon`, `class`, `w`, `h`, `fill`, `stroke`, `shadow` y el resto. No puede tener su propio id ni su lugar. Úsala en una caja con `[as: nombre]`. Una caja tiene una plantilla. Una plantilla puede basarse en otra plantilla con `as` en sus campos.

La plantilla da sus campos como si la caja los hubiera escrito, pero más débil que la caja: lo que escribe la caja gana. Su `class` se une con la clase de la caja. Más en [quién gana](packages.md#quién-gana).

## Cadenas

```oak
flow right format 4

start
check "Revisar el stock"
decision enough "¿Alcanza?"
end sold
end waiting

start -> check -> enough : siguiente [kind: sync]
enough -> sold : sí [color: green]
enough -> waiting : no [color: red]
sold -> waiting : después
```

![Un flujo con una cadena de dos flechas que comparten el texto siguiente, y dos respuestas de una decisión](../images/es/format4-chains.svg)

`a -> b -> c : texto [campos]` escribe una conexión por cada flecha. El texto y los campos van a todas. En los datos sigue habiendo una conexión por cada flecha, para que dos personas las editen aparte; la línea se vuelve a unir al escribir el archivo cuando las vecinas comparten la flecha, el texto y los campos.

Las cadenas funcionan en architecture, flow, state, class y er. En una secuencia cada mensaje es su propia línea, así que ahí una cadena es un error. Un ciclo como `a -> b -> a` está bien.

## Estilos basados en estilos

```oak
architecture right format 4

style .base [fill: "#f7f9fc", stroke: blue, radius: 12, shadow: soft]
style .danger [class: base, stroke: red, weight: 3]
style .warning [class: danger, fill: "#fff1e8"]

api "API" [tech: nestjs, class: base]
payments "Pagos" [tech: nestjs, class: warning]
db "Pedidos" [tech: postgres, class: base]

api -> payments
payments -> db : cobra
```

![Una caja base, una caja de advertencia con borde rojo y relleno cálido, y otra caja base](../images/es/format4-styles.svg)

`style .x [class: y]` basa un estilo en otro. Toma todos los campos de `y` que no escribe él mismo. Una cadena puede tener hasta cuatro niveles. Un círculo de estilos, donde cada uno espera al siguiente, es un error que nombra los estilos.

## Paquetes en un archivo

```oak
architecture right format 4

package acme/brand 2 [title: "Acme", author: "Acme", license: "MIT"]
  palette teal "#d7eef2" "#0e3b45"
  color brand "#c33c00"
  style .critical [stroke: brand, weight: 3, radius: 12]
  value company "Acme"
  template service [tech: nestjs, class: critical]

shop "Tienda {{company}}" [tech: react]
api "Pedidos" [as: service, fill: teal]
db "Base de pedidos" [tech: postgres, class: critical]

shop -> api -> db : guarda
```

![Una tienda, una API con relleno verde azulado claro y borde naranja, y una base de datos con borde naranja](../images/es/format4-packages.svg)

Un bloque `package dueño/nombre versión [title, author, license, hash]` lleva una copia completa de un paquete. Las líneas de abajo usan los mismos lectores que un archivo: `palette`, `color`, `style`, `motion`, `packet`, `icon`, `value`, `template`, `transition` y `effect`.

Un archivo puede llevar hasta cinco paquetes, y 256 KB entre todos. Usa sus nombres directamente, o `brand.critical` para llegar a lo de un paquete cuando otro tiene algo con el mismo nombre: la última parte del nombre del paquete, un punto y el nombre. Eso funciona para `class`, `as`, `with`, `run`, `play`, colores, los paquetes que viajan (`packet`) e iconos.

La copia es completa, no solo lo que el archivo usa, para que se pueda comprobar su huella y elegir el resto sin la red. Una copia sin líneas da un aviso, y una copia cambiada a mano también. Mira [paquetes y quién gana](packages.md).
