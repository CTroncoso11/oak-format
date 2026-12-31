# Formas libres

Tres maneras de agregar algo que no es parte del diagrama: formas libres, notas y comentarios. Funcionan en los trece tipos, sin indentar.

- [Formas libres](#formas-libres)
- [Todas las formas](#todas-las-formas)
- [Atributos de algunas formas](#atributos-de-algunas-formas)
- [Tablas, listas, contenedores y gráficos](#tablas-listas-contenedores-y-gráficos)
- [Notas que son parte del diagrama](#notas-que-son-parte-del-diagrama)
- [Comentarios de revisión](#comentarios-de-revisión)

## Formas libres

Una forma libre va donde tú digas. Úsala para marcar, explicar o enmarcar una parte del diagrama.

```oak
architecture right format 4
api "API de pedidos" @ 0,60
db "Pedidos" [tech: postgres] @ 300,60
api -> db : SQL

shape zone1 rect [width: 220, height: 130, color: amber, line: dashed] @ 270,35
shape note1 text "Mover esto primero" [color: amber, fill, width: 150] @ 300,190
shape arrow1 arrow "¿por qué?" [color: red, from: note1, to: db] @ 380,190 -> 380,140
```

![Dos cajas con un marco de guiones, una nota y una flecha roja encima](../images/es/shapes.svg)

`shape id tipo "Texto" [atributos] @ x,y`

| Campo | Valores |
|---|---|
| `width`, `height` | el tamaño; sin ellos sale del texto |
| `color` | `teal`, `green`, `amber`, `red`, `gray`, `blue` o `"#rrggbb"` |
| `fill` | la rellena suave; sin él solo se ve el borde |
| tema oscuro | los nombres de la paleta cambian con el tema; un color `"#rrggbb"` queda igual, así que revisa que su texto se lea |
| `line`, `weight` | igual que en las [conexiones](style-fields.md#líneas) |
| `radius` | esquinas redondas, de 0 a 999 píxeles. Funciona en las formas que son una caja, como `rect`, `table`, `list` o `frame`, y en un `text` con `fill` |
| `fixed` | conserva la proporción de la forma; entonces el dibujo puede ser más grande que el tamaño que escribes |
| `z` | cuál queda delante |
| `group` | las formas del mismo grupo se mueven juntas en un editor; `group: "tarjeta/botones"` es el grupo `botones` dentro de `tarjeta` |
| `textColor`, `font`, `fontSize`, `align`, `valign` | igual que en el [texto](style-fields.md#texto) |
| `shadow`, `rotate` | igual que en [sombra y giro](styles.md#sombra-y-giro); no en una flecha |
| `motion`, `speed` | solo en una flecha: [se mueve](animation.md#una-flecha-que-se-mueve) |

Una flecha también necesita su final: `@ x,y -> x,y`. Con `from` y `to` se pega a dos piezas y las sigue, y `exit` y `enter` eligen los lados. `route` es `straight` (por defecto), `ortho` o `curved`. `start` y `end` cambian sus extremos, igual que en las [conexiones](style-fields.md#líneas).

Con [`format 2`](language.md#format-2) o superior, una forma libre también acepta `class`, `opacity`, `dash`, un `weight` con número, [su propia sombra](style-fields.md#tu-propia-sombra) y una [animación](scenes.md#tus-propias-animaciones) tuya. Una flecha acepta además `headSize` y `travel`. [Esta tabla](style-fields.md#quién-acepta-qué) dice quién acepta cada uno.

Una nota girada y una flecha que se mueve:

```oak animated
architecture right format 4
api "API de pedidos" @ 0,0
db "Pedidos" [tech: postgres] @ 300,0
api -> db : SQL [motion: none]

shape card1 note "Pregunta a Ana" [color: amber, fill, width: 130, height: 70, rotate: -6, shadow: deep] @ 60,110
shape way1 arrow [color: red, from: card1, to: api, motion: dot] @ 125,110 -> 80,50
```

![Dos cajas y una nota inclinada a la izquierda; un punto rojo viaja de la nota a la primera caja](../images/es/shapes-motion.svg)

La posición es obligatoria. El punto `0,0` es la esquina superior izquierda del dibujo.

## Todas las formas

Hay 53 tipos. Aquí hay 46, por familia. Los otros siete (`text`, `arrow`, `icon`, `table`, `list`, `container`, `chart`) están [más abajo](#tablas-listas-contenedores-y-gráficos).

Formas básicas:

```oak
flow right format 4

shape s0 rect [width: 100, height: 70, color: teal, fill] @ 30,0
shape t0 text "rect" [width: 160, align: center, font: mono] @ 0,110
shape s1 ellipse [width: 100, height: 70, color: teal, fill] @ 200,0
shape t1 text "ellipse" [width: 160, align: center, font: mono] @ 170,110
shape s2 diamond [width: 100, height: 70, color: teal, fill] @ 370,0
shape t2 text "diamond" [width: 160, align: center, font: mono] @ 340,110
shape s3 triangle [width: 100, height: 70, color: teal, fill] @ 540,0
shape t3 text "triangle" [width: 160, align: center, font: mono] @ 510,110
shape s4 right-triangle [width: 100, height: 70, color: teal, fill] @ 710,0
shape t4 text "right-triangle" [width: 160, align: center, font: mono] @ 680,110
shape s5 pentagon [width: 100, height: 70, color: teal, fill] @ 880,0
shape t5 text "pentagon" [width: 160, align: center, font: mono] @ 850,110
shape s6 hexagon [width: 100, height: 70, color: teal, fill] @ 30,145
shape t6 text "hexagon" [width: 160, align: center, font: mono] @ 0,255
shape s7 octagon [width: 100, height: 70, color: teal, fill] @ 200,145
shape t7 text "octagon" [width: 160, align: center, font: mono] @ 170,255
shape s8 parallelogram [width: 100, height: 70, color: teal, fill] @ 370,145
shape t8 text "parallelogram" [width: 160, align: center, font: mono] @ 340,255
shape s9 trapezoid [width: 100, height: 70, color: teal, fill] @ 540,145
shape t9 text "trapezoid" [width: 160, align: center, font: mono] @ 510,255
shape s10 star [width: 100, height: 70, color: teal, fill] @ 710,145
shape t10 text "star" [width: 160, align: center, font: mono] @ 680,255
shape s11 cross [width: 100, height: 70, color: teal, fill] @ 880,145
shape t11 text "cross" [width: 160, align: center, font: mono] @ 850,255
shape s12 heart [width: 100, height: 70, color: teal, fill] @ 30,290
shape t12 text "heart" [width: 160, align: center, font: mono] @ 0,400
shape s13 donut [width: 100, height: 70, color: teal, fill] @ 200,290
shape t13 text "donut" [width: 160, align: center, font: mono] @ 170,400
shape s14 cube [width: 100, height: 70, color: teal, fill] @ 370,290
shape t14 text "cube" [width: 160, align: center, font: mono] @ 340,400
shape s15 cylinder [width: 100, height: 70, color: teal, fill] @ 540,290
shape t15 text "cylinder" [width: 160, align: center, font: mono] @ 510,400
```

![Dieciséis formas básicas, desde un rectángulo hasta un cilindro, cada una con su nombre](../images/es/shapes-basic.svg)

Notas, globos y personas:

```oak
flow right format 4

shape s0 note [width: 100, height: 70, color: teal, fill] @ 30,0
shape t0 text "note" [width: 160, align: center, font: mono] @ 0,110
shape s1 card [width: 100, height: 70, color: teal, fill] @ 200,0
shape t1 text "card" [width: 160, align: center, font: mono] @ 170,110
shape s2 document [width: 100, height: 70, color: teal, fill] @ 370,0
shape t2 text "document" [width: 160, align: center, font: mono] @ 340,110
shape s3 tape [width: 100, height: 70, color: teal, fill] @ 540,0
shape t3 text "tape" [width: 160, align: center, font: mono] @ 510,110
shape s4 callout [width: 100, height: 70, color: teal, fill] @ 710,0
shape t4 text "callout" [width: 160, align: center, font: mono] @ 680,110
shape s5 callout-oval [width: 100, height: 70, color: teal, fill] @ 880,0
shape t5 text "callout-oval" [width: 160, align: center, font: mono] @ 850,110
shape s6 callout-cloud [width: 100, height: 70, color: teal, fill] @ 30,145
shape t6 text "callout-cloud" [width: 160, align: center, font: mono] @ 0,255
shape s7 cloud [width: 100, height: 70, color: teal, fill] @ 200,145
shape t7 text "cloud" [width: 160, align: center, font: mono] @ 170,255
shape s8 lightning [width: 100, height: 70, color: teal, fill] @ 370,145
shape t8 text "lightning" [width: 160, align: center, font: mono] @ 340,255
shape s9 no-symbol [width: 100, height: 70, color: teal, fill] @ 540,145
shape t9 text "no-symbol" [width: 160, align: center, font: mono] @ 510,255
shape s10 stick-figure [width: 100, height: 70, color: teal, fill] @ 710,145
shape t10 text "stick-figure" [width: 160, align: center, font: mono] @ 680,255
shape s11 person [width: 100, height: 70, color: teal, fill] @ 880,145
shape t11 text "person" [width: 160, align: center, font: mono] @ 850,255
```

![Doce formas para explicar: notas, globos, una nube, un rayo, un signo de prohibido y dos personas](../images/es/shapes-talk.svg)

Flechas, llaves y marcos:

```oak
flow right format 4

shape s0 block-arrow [width: 100, height: 70, color: teal, fill] @ 30,0
shape t0 text "block-arrow" [width: 160, align: center, font: mono] @ 0,110
shape s1 block-arrow-double [width: 100, height: 70, color: teal, fill] @ 200,0
shape t1 text "block-arrow-double" [width: 160, align: center, font: mono] @ 170,110
shape s2 step [width: 100, height: 70, color: teal, fill] @ 370,0
shape t2 text "step" [width: 160, align: center, font: mono] @ 340,110
shape s3 process-arrow [width: 100, height: 70, color: teal, fill] @ 540,0
shape t3 text "process-arrow" [width: 160, align: center, font: mono] @ 510,110
shape s4 brace [width: 100, height: 70, color: teal, fill] @ 710,0
shape t4 text "brace" [width: 160, align: center, font: mono] @ 680,110
shape s5 bracket [width: 100, height: 70, color: teal, fill] @ 30,145
shape t5 text "bracket" [width: 160, align: center, font: mono] @ 0,255
shape s6 swimlane [width: 100, height: 70, color: teal, fill] @ 200,145
shape t6 text "swimlane" [width: 160, align: center, font: mono] @ 170,255
shape s7 group-box [width: 100, height: 70, color: teal, fill] @ 370,145
shape t7 text "group-box" [width: 160, align: center, font: mono] @ 340,255
shape s8 partial-rect [width: 100, height: 70, color: teal, fill] @ 540,145
shape t8 text "partial-rect" [width: 160, align: center, font: mono] @ 510,255
shape s9 frame [width: 100, height: 70, color: teal, fill] @ 710,145
shape t9 text "frame" [width: 160, align: center, font: mono] @ 680,255
```

![Diez formas: flechas de bloque, pasos de un proceso, una llave, un corchete y varios marcos](../images/es/shapes-arrows.svg)

UML:

```oak
flow right format 4

shape s0 subject [width: 100, height: 70, color: teal, fill] @ 30,0
shape t0 text "subject" [width: 160, align: center, font: mono] @ 0,110
shape s1 expansion-region [width: 100, height: 70, color: teal, fill] @ 200,0
shape t1 text "expansion-region" [width: 160, align: center, font: mono] @ 170,110
shape s2 lifeline [width: 100, height: 70, color: teal, fill] @ 370,0
shape t2 text "lifeline" [width: 160, align: center, font: mono] @ 340,110
shape s3 activation [width: 100, height: 70, color: teal, fill] @ 540,0
shape t3 text "activation" [width: 160, align: center, font: mono] @ 510,110
shape s4 destroy [width: 100, height: 70, color: teal, fill] @ 30,145
shape t4 text "destroy" [width: 160, align: center, font: mono] @ 0,255
shape s5 fragment [width: 100, height: 70, color: teal, fill] @ 200,145
shape t5 text "fragment" [width: 160, align: center, font: mono] @ 170,255
shape s6 interaction-frame [width: 100, height: 70, color: teal, fill] @ 370,145
shape t6 text "interaction-frame" [width: 160, align: center, font: mono] @ 340,255
shape s7 gate [width: 100, height: 70, color: teal, fill] @ 540,145
shape t7 text "gate" [width: 160, align: center, font: mono] @ 510,255
```

![Ocho formas UML, como una línea de vida, un fragmento y una puerta](../images/es/shapes-uml.svg)

## Atributos de algunas formas

```oak
flow right format 4

shape a1 block-arrow "derecha" [width: 120, height: 60, color: teal, fill] @ 0,0
shape a2 block-arrow "izquierda" [direction: left, width: 120, height: 60, color: teal, fill] @ 150,0
shape a3 block-arrow "arriba" [direction: up, width: 70, height: 90, color: teal, fill] @ 310,0
shape a4 block-arrow "abajo" [direction: down, width: 70, height: 90, color: teal, fill] @ 400,0
shape s1 process-arrow "1. Pedir" [width: 130, height: 50, color: amber, fill] @ 500,20
shape s2 step "2. Pagar" [width: 130, height: 50, color: amber, fill] @ 630,20
shape s3 step "3. Enviar" [width: 130, height: 50, color: amber, fill] @ 760,20

shape b1 brace [direction: right, width: 24, height: 100, color: blue] @ 0,120
shape bt text "estos dos" [width: 80] @ 34,160
shape k1 bracket [direction: left, width: 24, height: 100, color: blue] @ 130,120
shape w1 swimlane "der." [direction: right, width: 160, height: 100, color: teal] @ 190,120
shape w2 swimlane "abajo" [direction: down, width: 160, height: 100, color: teal] @ 400,120
shape p1 partial-rect "arriba, abajo" [sides: [top, bottom], width: 140, height: 100, color: red] @ 580,120
shape p2 partial-rect "izquierda" [sides: [left], width: 140, height: 100, color: red] @ 740,120

shape t1 table [rows: [[Tamaño, Precio], [Chico, 3], [Grande, 5]], header, colWidths: [2, 1], rowHeights: [1, 2, 2], radius: 8, width: 170, height: 130] @ 0,250
shape l1 list [rows: [["Pendiente"], ["Caja"], ["Etiqueta"]], header, listStyle: bullet, width: 130, height: 90] @ 190,250
shape l2 list [rows: [["Pesar"], ["Armar"], ["Enviar"]], listStyle: number, width: 130] @ 340,250
shape c1 container "Cocina" [header, width: 180, height: 130, color: teal, fill] @ 490,250
shape c2 container "Sin encabezado" [width: 160, height: 130, color: teal, fill] @ 690,250

shape f1 star [width: 90, height: 60, color: amber, fill] @ 0,410
shape f2 star [width: 90, height: 60, color: amber, fill, fixed] @ 130,410
shape x1 ellipse "Sin relleno" [width: 130, height: 60, color: red] @ 260,410
shape x2 ellipse "Punteado" [width: 130, height: 60, color: red, line: dotted, weight: thick] @ 410,410
shape x3 rect "Color propio" [width: 130, height: 60, color: "#7b4fc9", fill, radius: 30] @ 560,410
shape x4 rect "Girado" [width: 130, height: 60, color: green, fill, shadow: hard, rotate: -5] @ 710,410
```

![Flechas de bloque en cuatro direcciones, pasos de un proceso, llaves, carriles, cajas con solo algunos lados, una tabla, dos listas, dos contenedores y varios estilos](../images/es/shapes-attributes.svg)

| Atributo | Formas | Valores |
|---|---|---|
| `direction` | `block-arrow`, `block-arrow-double`, `brace`, `bracket`, `step`, `process-arrow`, `swimlane` | `right`, `left`, `up`, `down` |
| `sides` | `partial-rect` | los lados que se dibujan: `[top, bottom]` |
| `header` | `table`, `list`, `container` | la primera fila, o el título, lleva una franja |
| `rows` | `table`, `list` | las celdas, fila por fila: `[[a, b], [c, d]]` |
| `colWidths`, `rowHeights` | `table`, `list` | un número por columna o fila: `[2, 1]` es el doble de ancho, y luego normal |
| `listStyle` | `list` | `none`, `bullet` o `number` |
| `icon` | `icon` | uno de [tus propios íconos](icons.md#tus-propios-íconos), o uno de una biblioteca, como `"network:router"` |

Dale un `height` a una `list` con encabezado cuando tiene varias filas: sin él la última queda apretada.

Los `ports` y `marker` que ves en otras páginas son de piezas de un [diagrama de clases](types/class.md) y de un [flujo](types/flow.md), no de las formas libres.

## Tablas, listas, contenedores y gráficos

```oak
flow right format 4
icon caja "<svg viewBox='0 0 24 24'><path d='M12 3l8 4v10l-8 4-8-4V7z M4 7l8 4 8-4 M12 11v10' fill='none' stroke='currentColor' stroke-width='2'/></svg>"
dataset semana "Semana"
  columns id number, dia text, pedidos number
  row 1, Lun, 12
  row 2, Mar, 19
  row 3, Mié, 15

shape a text "text" [font: mono] @ 0,40
shape b arrow "arrow" [color: red] @ 70,60 -> 190,60
shape c icon "icon" [icon: own:caja, width: 60, height: 60, color: amber] @ 230,20
shape d table [rows: [[table, ""], [a, 1]], header, width: 140] @ 320,20
shape e list [rows: [["list"], ["ítem"]], listStyle: number, width: 120] @ 480,20
shape f container "container" [header, width: 150, height: 80] @ 620,10
shape g chart "chart" [chart: bar, data: semana, by: dia, sum: pedidos, width: 260, height: 180] @ 0,120
shape h table [table: semana, rows: 3, show: [dia, pedidos], width: 200, height: 130] @ 290,120
```

![Un texto, una flecha, un ícono, una tabla, una lista, un contenedor, un gráfico y una tabla que lee datos](../images/es/shapes-data.svg)

- Un `container` es una caja con título para otras cosas. No las contiene: las pones encima con sus propias posiciones.
- Con [`format 3`](language.md#format-3) o superior, un `chart` lee una [tabla de datos](data.md#una-tabla-de-datos). Los corchetes llevan el [tipo](types/chart.md#elige-un-tipo) y la consulta: `by`, `sum`, `split` y el resto.
- Con `format 3` o superior, una `table` puede mostrar las filas de un dataset: `table` lo nombra, `show` elige las columnas y `rows` dice cuántas.

Una tabla pequeña, una lista y un ícono junto a un flujo:

```oak
flow right format 4
icon caja "<svg viewBox='0 0 24 24'><path d='M12 3l8 4v10l-8 4-8-4V7z M4 7l8 4 8-4 M12 11v10' fill='none' stroke='currentColor' stroke-width='2'/></svg>"

pack "Armar el pedido" @ 0,0
send "Enviarlo" @ 200,0
pack -> send

shape prices table [rows: [[Tamaño, Precio], [Chico, 3], [Grande, 5]], header, radius: 10, width: 140] @ 0,100
shape todo list [rows: [["Cerrar la caja"], ["Escribir la dirección"]], listStyle: number, width: 160] @ 170,100
shape parcel icon "Un paquete" [icon: own:caja, color: amber, width: 60, height: 60] @ 370,100
```

![Dos pasos y, debajo, una tabla de precios, una lista con números y el dibujo de un paquete](../images/es/shapes-more.svg)

## Notas que son parte del diagrama

Algunos tipos tienen su propia nota. El motor la ubica, así que no necesitas una posición.

| Tipo | Cómo |
|---|---|
| flow | `note id "Texto"`, unida con una conexión |
| sequence | `note over a, b : texto` |
| state, mindmap, wireframe | el atributo `note: "texto"` |
| architecture | `note` en una zona, `lines` en una caja |

## Comentarios de revisión

```oak
flow right format 4
pay "Cobrar la tarjeta"
mail "Enviar la boleta"
pay -> mail

comment c1 "¿Y si el banco no responde?" [on: pay, by: Ana, at: 2027-01-14T10:00:00Z] @ 300,40
  reply "Probamos tres veces." [by: Luis]
```

![Dos cajas; el comentario no está en la imagen](../images/es/shapes-comments.svg)

Un comentario es parte del texto pero **nunca se dibuja**. Está para los editores y para quienes revisan el archivo.

- `on` es el id de la pieza de la que habla. Debe existir.
- `by` es quién lo escribe y `at` es cuándo. `resolved` lo cierra.
- Las respuestas van indentadas debajo.

Para una nota que solo tú lees en el texto, usa `#`.
