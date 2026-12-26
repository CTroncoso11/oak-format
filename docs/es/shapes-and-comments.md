# Formas libres, notas y comentarios

Tres maneras de agregar algo que no es parte del diagrama. Funcionan en los trece tipos, sin indentar.

## Formas libres

```oak
architecture right
api "API de pedidos" @ 0,60
db "Pedidos" [tech: postgres] @ 300,60
api -> db : SQL

shape zone1 rect [width: 220, height: 130, color: amber, line: dashed] @ 270,35
shape note1 text "Mover esto primero" [color: amber, fill, width: 150] @ 300,190
shape arrow1 arrow "¿por qué?" [color: red, from: note1, to: db] @ 380,190 -> 380,140
```

![Dos cajas con un marco de guiones, una nota y una flecha roja encima](../images/es/shapes.svg)

`shape id tipo "Texto" [atributos] @ x,y`

Los tipos que más usarás son `rect`, `ellipse`, `diamond`, `text` y `arrow`. Hay más: `triangle`, `hexagon`, `star`, `cloud`, `cylinder`, `note`, `callout`, `frame`, `person`…

| Campo | Valores |
|---|---|
| `width`, `height` | el tamaño; sin ellos sale del texto |
| `color` | `teal`, `green`, `amber`, `red`, `gray`, `blue` o `"#rrggbb"` |
| `fill` | la rellena suave; sin él solo se ve el borde |
| `line`, `weight` | igual que en las [conexiones](styles.md#conexiones) |
| `radius` | esquinas redondas, de 0 a 999 píxeles. Funciona en las formas que son una caja, como `rect`, `table`, `list` o `frame`, y en un `text` con `fill` |
| `z` | cuál queda delante |
| `group` | las formas del mismo grupo se mueven juntas en un editor |
| `textColor`, `font`, `fontSize`, `align`, `valign` | igual que en el [texto](styles.md#texto-de-una-pieza) |
| `shadow`, `rotate` | igual que en [sombra y giro](styles.md#sombra-y-giro); no en una flecha |
| `motion`, `speed` | solo en una flecha: [se mueve](animation.md#una-flecha-que-se-mueve) |

Una flecha también necesita su final: `@ x,y -> x,y`. Con `from` y `to` se pega a dos elementos y los sigue. `route` es `straight` (por defecto), `ortho` o `curved`. `start` y `end` cambian sus extremos, igual que en las [conexiones](styles.md#conexiones).

Con [`format 2`](language.md#format-2), una forma libre también acepta `class`, `opacity`, `dash`, un `weight` con número, [su propia sombra](styles.md#tu-propia-sombra) y una [animación](scenes.md#tus-propias-animaciones) tuya. Una flecha acepta además `headSize` y `travel`. [Esta tabla](styles.md#quién-acepta-qué) dice quién acepta cada uno.

Una nota girada y una flecha que se mueve:

```oak animated
architecture right
api "API de pedidos" @ 0,0
db "Pedidos" [tech: postgres] @ 300,0
api -> db : SQL [motion: none]

shape card1 note "Pregunta a Ana" [color: amber, fill, width: 130, height: 70, rotate: -6, shadow: deep] @ 60,110
shape way1 arrow [color: red, from: card1, to: api, motion: dot] @ 125,110 -> 80,50
```

![Dos cajas y una nota inclinada a la izquierda; un punto rojo viaja de la nota a la primera caja](../images/es/shapes-motion.svg)

La posición es obligatoria. El punto `0,0` es la esquina superior izquierda del dibujo.

Una tabla, una lista y un ícono solo:

```oak
flow right format 2
icon caja "<svg viewBox='0 0 24 24'><path d='M12 3l8 4v10l-8 4-8-4V7z M4 7l8 4 8-4 M12 11v10' fill='none' stroke='currentColor' stroke-width='2'/></svg>"

pack "Armar el pedido" @ 0,0
send "Enviarlo" @ 200,0
pack -> send

shape prices table [rows: [[Tamaño, Precio], [Chico, 3], [Grande, 5]], header, radius: 10, width: 140] @ 0,100
shape todo list [rows: [["Cerrar la caja"], ["Escribir la dirección"]], listStyle: number, width: 160] @ 170,100
shape parcel icon "Un paquete" [icon: own:caja, color: amber, width: 60, height: 60] @ 370,100
```

![Dos pasos y, debajo, una tabla de precios, una lista con números y el dibujo de un paquete](../images/es/shapes-more.svg)

- `rows` tiene las celdas, fila por fila. `header` destaca la primera fila de una tabla. `listStyle` es `none`, `bullet` o `number`.
- La forma `icon` acepta [tus propios íconos](icons.md#tus-propios-íconos) y los de las bibliotecas de productos, como `"cisco19:router"`.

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
flow right
pay "Cobrar la tarjeta"
mail "Enviar la boleta"
pay -> mail

comment c1 "¿Y si el banco no responde?" [on: pay, by: Ana, at: 2027-01-14T10:00:00Z] @ 300,40
  reply "Probamos tres veces." [by: Luis]
```

![Dos cajas; el comentario no está en la imagen](../images/es/shapes-comments.svg)

Un comentario es parte del texto pero **nunca se dibuja**. Está para los editores y para quienes revisan el archivo.

- `on` es el id del elemento del que habla. Debe existir.
- `by` es quién lo escribe y `at` es cuándo. `resolved` lo cierra.
- Las respuestas van indentadas debajo.

Para una nota que solo tú lees en el texto, usa `#`.
