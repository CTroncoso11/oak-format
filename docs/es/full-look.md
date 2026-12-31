# El aspecto completo

Con `format 5` puedes cambiar cómo se ve todo, en los trece tipos: la página, las zonas, las cajas, las líneas y cada pieza. Pide `oak-format` 0.9.0.

- [Del aspecto de siempre a otro](#del-aspecto-de-siempre-a-otro)
- [La página](#la-página)
- [Zonas](#zonas)
- [La silueta y la luz de una pieza](#la-silueta-y-la-luz-de-una-pieza)
- [Las líneas y sus etiquetas](#las-líneas-y-sus-etiquetas)
- [Las piezas de cada tipo](#las-piezas-de-cada-tipo)
- [Límites y trampas](#límites-y-trampas)

## Del aspecto de siempre a otro

```oak
flow right format 5
title "Llamada a una herramienta"

style page [fill: "#05080f", aura: "#0e749055", auraTo: "#7e22ce45", pattern: grid, patternColor: "#67e8f90f", pad: 44, font: mono, textColor: "#e6edf7", subColor: "#7f93b2", accent: "#22d3ee"]
style zone [fill: "#0b122066", stroke: "#1f3a4d", radius: 18, textColor: "#67e8f9", titleFill: "#00000000"]
style node [fill: "#0a1a22", stroke: "#22d3ee", radius: 12, subColor: "#7fb0b8", iconFill: "#0e2a33", iconColor: "#67e8f9", glow: 6]
style edge [color: "#22d3ee", corner: 18, end: open, labelFill: "#0a1220", labelStroke: "#1f3a4d", labelColor: "#a5f3fc"]
style .riesgo [fill: "#210d1c", stroke: "#f472b6", iconFill: "#3a1530", iconColor: "#f9a8d4", glowColor: "#ec4899", figure: cut]
style .guardia [color: "#f472b6", line: dashed, labelColor: "#fbcfe8", labelStroke: "#5b2145"]

lane one "Pedido"
  user "Usuario" [icon: user, sub: "pregunta"]
  plan "Planificador" [icon: gear, sub: "elige la herramienta"]
lane two "Permisos"
  gate "Aprobación" [icon: lock, sub: "política", class: riesgo]
lane three "Trabajo"
  tool "Herramienta" [icon: api, sub: "ejecuta"]
  db "Memoria" [icon: db, sub: "guarda"]

user -> plan : pide
plan -> gate : revisa [class: guardia]
gate -> tool : permite
tool -> db : escribe
tool -> plan : resultado [dashed]
```

![Una página oscura con una cuadrícula fina y dos luces suaves; tres carriles con cajas celestes que brillan, y una rosada con las esquinas cortadas](../images/es/full-look-signal.svg)

Quita las líneas `style` y el mismo diagrama tiene el aspecto de siempre. Así puedes guardarlas y cambiar solo las cajas.

## La página

`style page [ … ]` vale para todo el dibujo. Hay uno solo, y acepta solo estos campos:

| Campo | Qué hace |
|---|---|
| `fill`, `fillTo`, `fillAngle` | el fondo, con un color o con dos |
| `aura`, `auraTo` | dos luces suaves: una arriba a la izquierda y otra abajo a la derecha |
| `pattern` | un dibujo sobre el fondo: `none`, `grid`, `dots`, `lines`, `cross` o `diagonal` |
| `patternColor`, `patternSize` | su color, y el espacio entre sus líneas: de 6 a 200 píxeles |
| `patternMotion`, `auraMotion` | cómo se mueven solos el dibujo y las luces: `none`, `drift` (avanzan) o `pulse` (aparecen y se apagan) |
| `speed` | qué tan rápido se mueven: `slow`, `normal` o `fast` |
| `pad` | espacio alrededor del dibujo: de 0 a 200 píxeles |
| `textColor`, `subColor`, `font` | los textos que no dicen otra cosa |
| `accent` | el color principal: líneas, puntas y encabezados |
| `surface`, `stroke` | el relleno y las líneas suaves de las piezas |
| `series` | hasta 8 colores que las ramas, las barras y los flujos toman por turno: `series: ["#22d3ee", "#f472b6"]` |

El título, el texto de abajo y la leyenda también toman el fondo, los colores y la fuente de la página.

## Zonas

`style zone [ … ]` vale para todo lo que rodea a otras cosas: una zona, un carril, un namespace, un estado con otros adentro, un bloque de una secuencia, una sección de un gantt y una pantalla de un wireframe. Una zona acepta los campos de una caja para el relleno, el borde, la sombra y el texto, y además `figure`, `glow`, `glowColor`, `subColor` y los tres de su título: `titleFill`, que va detrás; `titleCase`, `upper` (en mayúsculas) o `plain` (como lo escribes); y `titlePlace`, `inside` (adentro), `border` (sobre el borde de arriba) o `above` (encima de la zona). Un namespace ya tiene su título en una pestaña encima, y una sección de un gantt y una pantalla lo dejan en su lugar: ahí `titlePlace` no cambia nada. La pestaña de un bloque de una secuencia sigue las esquinas de su marco. Cada zona puede tener también sus propios campos, su `class` y un [`motion`](scenes.md#tus-propias-animaciones) del archivo que se repite: `zone z "Zona" [motion: latido]`. Se mueve, gira, crece, brilla, y cambia su relleno y su borde. Lo que tiene adentro se queda en su lugar, pero los controles de una pantalla van con ella.

## La silueta y la luz de una pieza

| Campo | Valores |
|---|---|
| `figure` | otra silueta: `rect`, `pill`, `ellipse`, `cut`, `hexagon`, `slant`, `tag`, `ticket` o `diamond`. La pieza sigue siendo lo que era |
| `glow`, `glowColor` | luz a su alrededor, de 0 a 40 píxeles; sin color, la de su borde |
| `scale`, `rotate` | su tamaño al dibujarse, de 0.25 a 4 veces, y su giro en grados |
| `shiftX`, `shiftY` | cuánto va a la derecha y hacia abajo, de -4000 a 4000 píxeles |
| `subColor`, `iconColor`, `iconFill` | los textos pequeños, el ícono y lo que va detrás del ícono |

## Las líneas y sus etiquetas

| Campo | Valores |
|---|---|
| `corner` | cuán redondas son las esquinas de la línea: de 0 a 64 píxeles |
| `glow`, `glowColor` | luz alrededor de la línea |
| `labelFill`, `labelStroke` | el relleno y el borde de la etiqueta |
| `labelColor`, `labelFont`, `labelSize` | el texto de la etiqueta |

Con `format 5`, la punta `open` es corta y con trazo redondo, un poco más gruesa que su línea. Vale para conexiones, flechas libres y mensajes de una secuencia.

## Las piezas de cada tipo

En los tipos sin cajas, `style node` vale para las piezas y `style edge` para las líneas. Una pieza puede tener también sus propios campos:

```oak
sequence format 5

style page [fill: "#f7f1e3", pattern: lines, patternColor: "#c9b99055", patternSize: 28, font: hand, textColor: "#3a3126", pad: 30]
style node [fill: "#fffaf0", stroke: "#7a6a4f", line: dashed, figure: ticket]
style edge [color: "#a14a2a", labelFill: "#fff3d6"]

participant web "Web"
participant api "Pedidos" [figure: hexagon, fill: "#fde2c4"]
web -> api : pedido nuevo
api -> web : guardado
```

![Una secuencia sobre papel con líneas: un boleto de guiones para la web, un hexágono naranja para los pedidos y flechas marrones](../images/es/full-look-sequence.svg)

| Tipo | `style node` | `style edge` | `style zone` |
|---|---|---|---|
| flow, architecture, state, er, class | cajas, tablas y clases | conexiones y relaciones | zonas, carriles, namespaces y estados con otros adentro |
| sequence | participantes, notas y divisiones | mensajes | bloques y sus ramas |
| gantt | tareas, hitos y marcadores | no | secciones |
| mindmap | ideas | no | no |
| gitgraph | commits, ramas y merges | no | no |
| chart | series y puntos | no | no |
| wireframe | los controles | no | pantallas |
| sankey | nodos | flujos | no |
| topic | eventos y grupos | no | no |

## Límites y trampas

- `shiftX`, `shiftY`, `scale` y `rotate` mueven la pieza después de repartir el dibujo. Sus conexiones la siguen, pero las otras cajas no le hacen espacio. Para darle un lugar propio a una caja, escribe [`@ x,y`](layout.md#posiciones-fijas).
- Una página con su propio `fill` es igual con el tema claro y con el oscuro.
- `motion` va también en las piezas de los tipos sin cajas: `commit "v1" [motion: latido]`, y en las zonas. No va en los mensajes ni en los flujos. Las líneas no siguen a una pieza mientras se mueve.
- Sin `format 5`, `style page` y `style zone` son un error que dice qué escribir.

Sigue con los [aspectos para copiar](looks.md), o con todos los [campos de estilo](style-fields.md).
