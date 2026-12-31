# Elementos

Un elemento es una caja que diseñas tú: dónde va cada texto, dónde está el ícono, qué líneas tiene y en qué puntos puede terminar una conexión. Lo escribes una vez, y lo usan muchas cajas.

Un elemento es una [plantilla](format4.md#plantillas) con partes. Escribe `format 6` al final de la primera línea. Pide `oak-format` 0.10.0.

```oak
architecture right format 6

template servicio [w: 210, h: 92, fill: "#e1ebe5", stroke: "#bfd2c7", radius: 14]
  part icon [kind: icon, x: 12, y: 11, size: 18, icon: server, color: "#2f5d50", fill: "#ffffff", radius: 9]
  part title [x: 52, y: 12, color: "#2f5d50"]
  part sub [x: 52, y: 31, size: 11, color: "#4b695f"]
  part version [at: top-right, x: 12, y: 14, size: 10, sample: "v1"]
  part rule [kind: line, at: bottom, x: 12, y: 32, color: "#bfd2c7"]
  part equipo [at: bottom-left, x: 13, y: 8, size: 11]
  part health [kind: status, at: bottom-right, x: 13, y: 12]
  port http [side: left]
  port sql [side: right]

tienda "Tienda"
pedidos "Pedidos" [as: servicio, stereotype: "NestJS", parts: { version: "v2.1", equipo: "Equipo Ventas" }]
pagos "Pagos" [as: servicio, stereotype: "Go", parts: { version: "v1.8", equipo: "Equipo Cobros", health: warn }]
base "Base de datos" [tech: postgres]

tienda -> pedidos.http : crea
tienda -> pagos.http : cobra
pedidos.sql -> base
pagos.sql -> base
```

![Una tienda conectada a dos cajas verdes; cada una tiene un ícono, un nombre, una tecnología, una versión, un equipo y un punto de estado](../images/es/elements.svg)

- `part nombre [campos]`, con sangría debajo del `template`, es algo dentro de la caja.
- `port nombre [side: right]` es un punto del borde. Una conexión termina ahí con `caja.puerto`, como en `pedidos.sql -> base`.
- `parts: { version: "v2.1" }` en la caja llena las partes por su nombre.

Funciona en `architecture`, `flow`, `state` y `class`.

## Las partes

| `kind` | Qué es | Sus campos |
|---|---|---|
| `text`, o nada | un texto | `w`, `size`, `bold`, `maxLines`, `color`, `fill`, `radius`, `label`, `sample` |
| `icon` | un ícono | `icon`, `size`, `color`, `fill`, `radius` |
| `figure` | un dibujo detrás de los demás | `figure` (`rect`, `pill` o `circle`), `w`, `h`, `fill`, `stroke`, `radius` |
| `line` | una línea; `vertical: true` la pone de arriba abajo | `w`, `h`, `size`, `color` |
| `status` | un punto de color | `state` (`ok`, `warn`, `error` u `off`), `size` |

Tres nombres son especiales: `title` escribe el nombre de la caja, `sub` su segunda línea (`stereotype` en architecture, `sub` en flow), e `icon` dibuja su ícono.

`label` es el texto de una caja que no dice uno. `sample` se ve solo mientras dibujas el elemento en el editor.

## El lugar de una parte

`at` es uno de nueve lugares: `top-left`, `top`, `top-right`, `left`, `center`, `right`, `bottom-left`, `bottom` y `bottom-right`. `x` e `y` son la distancia desde ese lugar, hacia adentro. Una parte conserva su lugar cuando la caja crece.

Un texto que no cabe se corta con `…`. Una línea o una figura sin `w` va de un margen al otro.

`group: cabecera` une varias partes: en el editor se mueven como una sola. No cambia el dibujo, y un puerto no lo lleva.

## Los puertos

`side` es `left`, `right`, `top` o `bottom`. `along` es el lugar en ese lado, de 0 a 1. Los puertos que no lo dicen se reparten el lado en partes iguales.

Si escribes el nombre de un puerto que no existe, la conexión va a la caja, y un aviso te lo dice.

## Límites

- Un elemento tiene hasta 24 partes y 16 puertos.
- Un elemento no puede tener otro elemento dentro. Puede basarse en otro: `template trabajador [as: servicio]`.
- Los nombres llevan minúsculas, números y `-`.

En el [editor](https://editor.openarchkit.dev), **Biblioteca → Elementos** los dibuja sin escribir, y trae diez listos para arquitectura de software.
