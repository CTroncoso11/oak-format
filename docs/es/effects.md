# Efectos, transiciones y estallidos

El formato 4 te deja darle un nombre a un movimiento tuyo y usarlo en muchos pasos. También agrega partes a las chispas de una animación: un color, una figura, anillos, una banda de luz, desenfoque y brillo.

- [Efectos](#efectos)
- [Transiciones](#transiciones)
- [Estallidos y sus partes nuevas](#estallidos-y-sus-partes-nuevas)

## Efectos

```oak
architecture right format 4

motion alarm 600ms [burst: 8, burstColor: red, burstFigure: star, ripple: 2]
  at 0% [scale: 1]
  at 40% [scale: 1.08]
  at 100% [scale: 1]

effect alert target
  play alarm on target [times: 2]
    set target [stroke: red, glow: 8]

api "API"
db "Pedidos"
api -> db : SQL

animate scene
  step : "La llamada falla y el objetivo brilla"
    run alert on db [delay: 200ms]
```

![Una API y una base de datos; la base de datos reproduce el efecto de alerta con borde rojo y brillo](../images/es/effects-effects.svg)

Un `effect nombre target` guarda acciones que representan a la pieza. Escribe `target` donde va la pieza, y usa el efecto en un paso con `run nombre on pieza`. Las palabras `delay` y `then` funcionan como en las otras acciones. `then` empieza cuando termina la última acción del efecto, y `delay` mueve todo el efecto.

Un efecto puede guardar cualquier acción que apunte a `target` o a nada, pero no `run`: un efecto no puede correr otro, y sus acciones solo pueden apuntar a `target`. El límite de 200 acciones cuenta después de abrir los efectos. Más en [escenas](scenes.md#las-acciones-de-un-paso).

## Transiciones

```oak animated
architecture right format 4

transition drop 520ms
  at 0% [y: -60, opacity: 0, blur: 4]
  at 100% [y: 0, opacity: 1, blur: 0]

transition calm 420ms
  at 0% [opacity: 0]

entry "Entrada" [tech: lb]
v1 "Versión 1" [tech: docker]
v2 "Versión 2" [tech: docker]
entry -> v1
entry -> v2

animate scene
  step : "Aparece la versión 2"
    show v2 [with: calm]
    hide v1 [with: drop]
```

![Una entrada con dos versiones; la versión 2 aparece con la transición calm y la versión 1 se va con la transición drop](../images/es/effects-transitions.svg)

Una `transition nombre tiempo` tiene los puntos de una entrada, igual que un movimiento. Úsala en `show` y `hide` con `[with: nombre]`. `show` la reproduce hacia adelante; `hide` la reproduce al revés. Su tiempo es el de la transición, salvo que la acción escriba `over`.

El estado final después del paso es el mismo que con `fade`. Con menos movimiento pedido, nada se mueve y se muestra el estado final. Las transiciones de un archivo quedan con el dibujo, así que un archivo de páginas también puede usarlas.

## Estallidos y sus partes nuevas

```oak animated
architecture right format 4

motion spark 900ms [burst: 16, burstColor: amber, burstFigure: star, ripple: 3, shine]
  at 0% [scale: 1, blur: 2, glow: 0]
  at 50% [scale: 1.12, glow: 18]
  at 100% [scale: 1, blur: 0, glow: 0]

api "API" [tech: nestjs]
db "Pedidos" [tech: postgres]
api -> db : guarda

animate scene
  step : "Un estallido de estrellas y un brillo"
    play spark on api
    set db [blur: 3, glow: 6, over: 300ms]
```

![Una API con un estallido de estrellas ámbar, anillos y una banda de luz, y una base de datos con desenfoque y brillo](../images/es/effects-burst.svg)

Las chispas de un movimiento ya tienen `burst`. El formato 4 agrega:

| Campo | Valores | Qué es |
|---|---|---|
| `burst` | 4 a 40 | cuántas chispas |
| `burstColor` | un color de la paleta, un nombre de un color o `"#rrggbb"` | el color de las chispas |
| `burstFigure` | `drop`, `circle`, `square`, `star`, `heart` | la figura de cada chispa |
| `ripple` | 1 a 5 | anillos que crecen alrededor de la pieza |
| `shine` | `on` u `off` | una banda de luz que cruza la pieza |

Los puntos de un movimiento y `set` también toman `blur` (0 a 12) y `glow` (0 a 24). Como máximo 20 piezas se desenfocan o brillan a la vez; el resto da un aviso y queda quieto. Con menos movimiento pedido, nada se mueve y se muestra el estado final. Más en [escenas](scenes.md#tus-propias-animaciones).
