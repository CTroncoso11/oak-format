# Disposición

El motor ubica todo. Estas son las formas de ayudarlo, de la menor a la mayor.

- [Dirección y proporción](#dirección-y-proporción)
- [Posiciones fijas](#posiciones-fijas)
- [Rutas a mano](#rutas-a-mano)

## Dirección y proporción

```oak
flow right
aspect 1.8
a "Uno"
b "Dos"
c "Tres"
d "Cuatro"
e "Cinco"
f "Seis"
a -> b
b -> c
c -> d
d -> e
e -> f
```

![Seis pasos en más de una fila](../images/es/layout-aspect.svg)

- `flow right` o `flow down` gira todo el dibujo.
- `aspect` es el ancho dividido por el alto que quieres. Corta una fila larga en varias. Funciona en flow, y en architecture sin zonas.
- El orden de las líneas también cuenta. Si dos flechas se cruzan, cambia el orden de las piezas.

## Posiciones fijas

```oak
architecture right
web "Web" @ 0,0
api "API" @ 280,0 locked
db "Base de datos" @ 280,160
web -> api
api -> db
```

![Tres cajas en los lugares que da el texto](../images/es/layout-positions.svg)

`@ x,y` al final de la línea fija la esquina superior izquierda de una pieza. Una unidad es un píxel al 100 %. Las demás piezas las sigue ubicando el motor.

- Funciona en flow, architecture, er, class y state.
- `locked` le dice a un editor que no mueva la pieza. No cambia el dibujo.
- También puedes poner todas las posiciones juntas al final:

```oak
architecture right
web "Web"
api "API"
web -> api

positions
  web 0, 0
  api 320, 80
```

![Dos cajas ubicadas por el bloque de posiciones](../images/es/layout-positions-block.svg)

Empieza sin posiciones. Agrega una solo cuando no te guste el resultado.

## Rutas a mano

```oak
architecture right
a "Pedidos" @ 0,0
b "Pagos" @ 320,140
a -> b : por arriba [exit: right, enter: top]
a -> b : por abajo [via: [75 160], exit: bottom, enter: left, labelAt: 0.7]
```

![Dos conexiones entre Pedidos y Pagos: una va por arriba y la otra por abajo](../images/es/layout-routes.svg)

| Campo | Valores |
|---|---|
| `via` | los puntos por donde pasa la línea: `[x y, x y]`, 64 como máximo |
| `exit` | el lado por donde sale: `top`, `right`, `bottom`, `left` |
| `enter` | el lado por donde llega |
| `labelAt` | dónde va la etiqueta en la línea, de `0` (inicio) a `1` (fin) |

Funcionan en flow, architecture, state, er y class. Escribe la clave: `exit: right`, no `right` solo.

Usa `via` junto con posiciones fijas. Si el motor mueve las piezas, los puntos se quedan donde están.

Deja los puntos entre las piezas: el dibujo mide lo que miden sus piezas, así que una línea que sale de ahí queda cortada. Con [`format 2`](language.md#format-2) no se corta: el dibujo crece hasta que caben las líneas y sus etiquetas.
