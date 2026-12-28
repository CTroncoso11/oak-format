# Hoja de referencia

Las palabras del lenguaje .oak en una página, para buscar lo que no recuerdas.

## Líneas para todo diagrama

```oak
# tipo, right o down, formato
flow right format 4
# ancho / alto
aspect 2
# id, atributos; @ x,y es opcional
a "Texto" [status: prop] @ 0,0
# un color libre
b "Texto" [fill: "#e0f2fe", shadow: deep]
# una flecha por línea, con espacios
a -> b : etiqueta [dashed, blue]

shape s1 text "Aquí" [color: red] @ 240,90
comment c1 "No se dibuja" [on: a] @ 0,0
# paso a paso, en este orden
animate build
  step a
  # un texto bajo el dibujo, por 2s
  step a -> b : "Texto debajo" hold 2s
```

![El resultado de las líneas de arriba](../images/es/cheat-sheet.svg)

| Quiero | Escribo |
|---|---|
| un sentido, los dos sentidos | `a -> b`, `a <-> b` |
| algo planeado, un peligro | `[status: prop]`, `[status: risk]` |
| una línea de guiones, gruesa o curva | `[dashed]`, `[thick]`, `[curved]` |
| un color de la paleta | `teal`, `green`, `amber`, `red`, `gray`, `blue` |
| un color libre | `#rrggbb` o `#rgb`, con o sin comillas |
| un color [transparente](style-fields.md#colores-transparentes), solo en `fill`, `fillTo` y `stroke` | `#rrggbbaa` o `#rgba` |
| un nombre para un color | `color marca "#c33c00"` y `[fill: marca]` (necesita `format 2` o superior) |
| un aspecto para muchas piezas | `style .critico [fill: "#fff1e8", weight: 2.4]` y `[class: critico]` (necesita `format 2` o superior) |
| una sombra: `none`, `soft`, `deep`, `hard` | `[shadow: deep]` |
| una pieza girada, en grados | `[rotate: -8]` |
| una flecha que se mueve: `dashes`, `dot`, `glow`, `none` | `[motion: dot]` |
| qué tan rápido se mueve: `slow`, `normal`, `fast` | `[motion: dot, speed: fast]` |
| pasos, con un texto debajo | `animate build` o `animate walkthrough 8s once`, y luego `step a -> b : "Texto"` |
| paquetes que viajan, piezas que cambian | [una escena](#una-escena-con-acciones) |
| un ícono | `[tech: postgres]`, `[icon: db]`, `[icon: "si:github"]` |
| un salto de línea en un texto | `"uno\ndos"` |
| una nota solo para mí | `# texto` |
| una palabra reservada como id | `node title "Título"` |

## Una escena con acciones

```oak animated
flow right format 4
# lo que viaja
packet pedido "Pedido" [color: amber]
# una animación tuya
motion latido 500ms
  # cómo se ve a la mitad de su tiempo
  at 50% [scale: 1.1]
a "Tienda"
b "API"
c "Pedidos"
a -> b
b -> c

# solo se mueve lo que va debajo
animate scene
  step : "Texto debajo" hold 5s
    # primero esto
    send pedido a -> b -> c [over: 2s]
      # cuando llega
      play latido on c
      # junto con la línea de arriba
      set c [fill: green, over: 1s]
```

![Un pedido pasa por tres cajas; al final, la última late y se pone verde](../images/es/cheat-sheet-scene.svg)

| Quiero | Escribo |
|---|---|
| una tras otra, o juntas | más indentada, o con la misma indentación |
| esperar un poco, durar más | `[delay: 500ms]`, `[over: 2s]`, siempre con `s` o `ms` |
| tres paquetes | `send pedido a -> b [count: 3, every: 400ms]` |
| un paquete que pasa siempre | `a -> b [carry: pedido, every: 900ms]` |
| una pieza que se mueve siempre | `a "Tienda" [motion: latido]` |
| que algo aparezca o desaparezca | `show c, b -> c [with: grow]`, `hide a [with: fade]` |
| cómo aparece | `fade`, `grow`, `draw` para una línea, `slide-left`, `slide-right`, `slide-up`, `slide-down` |
| cómo empieza y termina | `[ease: out]`: `linear`, `in`, `out`, `smooth`, `back` |
| la figura de un paquete | `[shape: pill, size: 20]`: `circle`, `square`, `diamond`, `hexagon`, `pill`, `none` |
| un paquete con ícono, o con estela | `[icon: mail]`, `[trail]` |
| un ícono mío | `icon caja "<svg viewBox='0 0 24 24'>…</svg>"`, y luego `[icon: own:caja]` |

Más en [Escenas](scenes.md).

## Datos y toques

Necesitan `format 3` o superior.

| Quiero | Escribo |
|---|---|
| una tabla de datos | `dataset pedidos`, e indentado `columns id number, estado text` y `row 1, pagado` |
| una caja con sus filas | `base "Pedidos" [table: pedidos, rows: 5]` |
| un gráfico desde la tabla | `data pedidos [by: producto, sum: total]` |
| un medidor | `api "API" [meter: cpu, value: 40, warn: 70, crit: 85, max: 100, unit: "%"]` |
| colores por valor | `heat latencia [data: dia, on: servicio, time: hora]` |
| el tiempo de una llamada | `a -> b [latency: 40ms]` |
| un endpoint | indentado bajo su caja, `endpoint crear POST /pedidos [status: 201]` |
| qué hace un toque | `on tap api`, e indentadas las acciones |
| un caso con su final | `scenario bien "Funciona" [expect: 201]`, e indentados sus pasos |
| un dato sobre una caja o con los paquetes | en el escenario, `data stock: 3 [on: base]` o `data total: 46 [travels: true]` |
| ese dato cambia | `value stock 2`, en un paso |
| lo que lleva un mensaje | `body pedido json """`, el texto, `"""`, y luego `a -> b [body: pedido]` |
| un valor que nadie ve | bajo su paquete, `token: "abc" [private]` |

Más en [Datos](data.md) y en [Toques y escenarios](interaction.md).

## Las acciones de un paso

Cada una es una línea debajo de un `step`. El formato mínimo va entre paréntesis.

| Escribo | Qué hace |
|---|---|
| `send pedido a -> b` (2) | viaja un paquete |
| `play latido on a` (2) | una animación |
| `set a [fill: green]` (2) | cambia el aspecto |
| `show a [with: fade]`, `hide a` (2) | hace que aparezca o desaparezca |
| `count a 0 -> 100` (3) | cuenta un número |
| `write a "Pagado" [with: type]` (3) | cambia un texto |
| `camera a [zoom: 1.8]`, `camera all` (3) | mueve la vista |
| `insert`, `update`, `delete`, `select` (3) | cambian las filas de una [tabla](data.md#acciones-que-cambian-los-datos) |
| `data pedido "Título" [id: 7]` (3) | cambia un paquete |
| `value stock 2` (3) | cambia un dato de un caso |
| `run listo on a` (4) | un [efecto](effects.md) |

Las opciones son `delay`, `over`, `ease` (`linear`, `in`, `out`, `smooth`, `back` o cuatro números), `count`, `every` y `times`. Las formas listas de mostrar y ocultar son `fade`, `grow`, `draw`, `slide-left`, `slide-right`, `slide-up` y `slide-down`.

## Formato 4

`format 4` tiene todo lo de `format 2` y `format 3`, y además esto:

```oak animated
architecture right format 4
# un texto, se usa como {{version}}
value version "2.1"
# campos que se repiten
template svc [tech: nestjs, class: tarjeta]
style .tarjeta [radius: 12, shadow: soft]
# cómo aparece una pieza
transition caida 600ms
  at 0% [y: -30, opacity: 0]
# acciones con nombre
effect listo target
  set target [stroke: green, weight: 3]

web "Web {{version}}" [tech: react]
api "Pedidos" [as: svc]
db "Datos" [tech: postgres, class: tarjeta]
# una cadena
web -> api -> db

animate scene
  step : "Aparecen las piezas" hold 2s
    show api [with: caida]
    show web -> api [with: draw]
      show db [with: caida]
      show api -> db [with: draw]
  step : "Efecto en el servicio" hold 3s
    run listo on api
```

![Hay una web; un servicio de pedidos y su base de datos caen con sus flechas, y el servicio queda con un borde verde grueso](../images/es/cheat-sheet-four.svg)

| Quiero | Escribo |
|---|---|
| un texto que se repite | `value version "2.1"`, y luego `"API {{version}}"` |
| campos que se repiten | `template svc [tech: nestjs]`, y luego `[as: svc]` |
| un camino en una línea | `a -> b -> c` |
| un estilo basado en otro | `style .urgente [class: tarjeta, stroke: red]` |
| una transición mía | `transition caida 600ms`, puntos `at 0% [y: -30]`, y luego `[with: caida]` |
| un efecto | `effect listo target`, acciones debajo, y luego `run listo on api` |
| chispas, anillos, luz | `motion gana 1s [burst: 10, burstColor: amber, burstFigure: star, ripple: 2, shine]` |
| desenfocado, o con luz | `[blur: 6]`, `[glow: 12]` en `set`, `motion` y `transition` |
| un cambio suave de página | `transition pages slide`, o `fade`, `zoom`, antes de la primera `page` |
| el mismo aspecto en muchos archivos | `package acme/marca 1`, con sus líneas debajo |

Más en [Formato 4](format4.md), [Transiciones](transitions.md), [Efectos](effects.md), [Paquetes](packages.md) y [Aspectos para copiar](looks.md). Todo lo que Oak puede hacer, con enlaces, está en [Todo lo que puedes hacer](everything.md).

## Cada tipo de diagrama

| Tipo | Líneas principales |
|---|---|
| [flow](types/flow.md) | `start`, `end`, `a "Acción"`, `ok? "Decisión"`, `lane id "Título"` |
| [architecture](types/architecture.md) | `api "API" [tech: nestjs]`, `zone id "Título"` |
| [sequence](types/sequence.md) | `actor a "Ana"`, `a -> b : llamada`, `a ->> b : mensaje`, `b --> a : respuesta`, `alt "x"` … `else "y"` … `end` |
| [er](types/er.md) | `entity users`, indentado `id uuid [pk]`, `users \|\|..o{ orders` |
| [class](types/class.md) | `class Order`, indentado `+total(): Money`, `A --\|> B`, `A *-- B`, `A --> B` |
| [state](types/state.md) | `state open "Abierto"`, `choice ok`, `open -> paid : pagar` |
| [gantt](types/gantt.md) | `section "Construir"`, indentado `api "API" [start: 2027-01-04, duration: 2w]`, `web "Web" [after: api, duration: 1w]` |
| [mindmap](types/mindmap.md) | `root Idea`, ramas indentadas |
| [gitgraph](types/gitgraph.md) | `commit Mensaje`, `branch x`, `checkout main`, `merge x` |
| [chart](types/chart.md) | `chart bar`, `categories Ene, Feb`, `series Ventas 12, 19` |
| [wireframe](types/wireframe.md) | `screen "Acceso"`, indentado `input Correo`, `button Entrar [variant: primary]` |
| [sankey](types/sankey.md) | `sankey right format 4`, `web "Web"`, `web -> pagado : 120` |
| [topic](types/topic.md) | `topic pedidos "Pedidos" format 4`, `partitions 3`, `event Ana "creado"`, `group correo "Correo"` |
| [varias páginas](pages.md) | `pages "Título"`, `page id "Nombre"` con un diagrama indentado |

## En una página web

```html
<script src="oak/oak-format.js"></script>
<pre class="oak">
flow right format 4
a "Pedido"
b "Pagado"
a -> b
</pre>
```

Aquí `oak` es la carpeta `dist` del paquete. Para que un diagrama se mueva desde el principio, escribe `<pre class="oak" data-animated>`.

En código: `parse`, `validate`, `stringify`, `render`, `mount`, `run`, `paint`. Mira la [API](api.md).
