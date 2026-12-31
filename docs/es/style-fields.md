# Campos de estilo

Todos los campos de un aspecto, con sus valores y límites, y lo que necesitas menos seguido. Para empezar, lee [Estilos y colores](styles.md).

- [Quién acepta qué](#quién-acepta-qué)
- [Quién gana, y qué va en un estilo](#quién-gana-y-qué-va-en-un-estilo)
- [Colores transparentes](#colores-transparentes)
- [Texto](#texto)
- [Esquinas y bordes](#esquinas-y-bordes)
- [Sombra y giro](#sombra-y-giro)
- [Tu propia sombra](#tu-propia-sombra)
- [Líneas](#líneas)
- [Líneas gruesas, guiones y puntas](#líneas-gruesas-guiones-y-puntas)
- [Los extremos de una línea](#los-extremos-de-una-línea)
- [Zonas](#zonas)
- [Desenfoque y brillo](#desenfoque-y-brillo)
- [Una paleta con dos tonos](#una-paleta-con-dos-tonos)

## Quién acepta qué

La columna «Una pieza» es para piezas de flow, architecture o state, tablas de er y clases de class.

| Campo | Una pieza | Una conexión | Una relación de er o class | Una [forma libre](shapes-and-comments.md#formas-libres) | Una flecha libre |
|---|---|---|---|---|---|
| `fill` | un color | no | no | `true` o `false` | no |
| `fillTo`, `fillAngle`, `stroke` | sí | no | no | no | no |
| `radius` | sí | no | no | sí | no |
| `color` | no | sí | sí | sí | sí |
| `textColor`, `font`, `fontSize` | sí | no | no | sí | sí |
| `align`, `valign` | sí | no | no | sí | no |
| `shadow` y los campos de [tu propia sombra](#tu-propia-sombra) | sí | no | no | sí | no |
| `line`, `dash` | sí | sí | no | sí | sí |
| `weight`, `opacity` | sí | sí | sí | sí | sí |
| `start`, `end` | no | sí | no | no | sí |
| `headSize` | no | sí | sí | no | sí |
| `route`, `speed`, `travel` | no | sí | sí | no | sí |
| `motion` | `none` o una [animación](scenes.md#tus-propias-animaciones) tuya | sí | sí | igual que una pieza | sí |
| `carry`, `every` | no | sí | sí | no | no |

- En er y class, la línea y sus extremos dicen el tipo de la relación. Por eso `line`, `dash`, `start` y `end` son un error en una relación y en `style edge`. Si vienen de un `class`, no hacen nada.
- En una forma libre, `fill` solo enciende o apaga el relleno. El color va en `color`. En la forma y en `style shape` también puedes escribir `fill` solo, `on` u `off`. En un estilo con nombre escribe `true` o `false`: ahí, `on` es el nombre de un color.
- En un estilo con nombre, un campo que una pieza no acepta no hace nada. En `style node`, `style edge` y `style shape` es un error.
- `status`, `z`, los tamaños y los íconos se escriben en cada pieza, y también `rotate` antes de `format 5`. Una [plantilla](format4.md#plantillas) los puede llevar, y un estilo no.
- Con `format 5`, las zonas y las piezas de los otros tipos también aceptan un aspecto, y hay más campos: `figure`, `glow`, `labelFill`… Están en [El aspecto completo](full-look.md).

## Quién gana, y qué va en un estilo

**Qué valor gana**, de menos a más: el tema, el `kind` y el `status`; después `style node`, `style edge` o `style shape`; después los estilos de `class`, en el orden de sus líneas en el archivo; después los campos de su [plantilla](format4.md#plantillas); y al final lo que dice la propia pieza.

**Qué va en un estilo.** Todos los campos de la tabla [quién acepta qué](#quién-acepta-qué). Cada pieza toma solo lo que conoce, así que un estilo puede vestir una caja y una flecha. `z`, las posiciones, los tamaños, los íconos y los textos no van en un estilo. `rotate` va en uno con `format 5`.

- Sin `format 2` nada cambia: una caja todavía puede llamarse `color` o `style`.
- En gantt, sequence, mindmap, gitgraph, chart, wireframe, sankey y topic, los estilos funcionan solo en las formas libres, hasta [`format 5`](full-look.md#las-piezas-de-cada-tipo).
- Un nombre que no existe no detiene el dibujo. `render` te avisa en [`warnings`](api.md#render), y `validate` lo da como un [problema](limits.md#errores-comunes) con su línea.
- Varias [páginas](pages.md#estilos-para-todas-las-páginas) pueden compartir sus estilos.

## Colores transparentes

Dos dígitos más al final de un color dicen cuánto tapa: `00` es nada y `ff` es todo. `#rrggbbaa` es la forma larga y `#rgba` es la corta: `"#2f6db580"` es un azul que tapa la mitad.

- Solo los llevan el interior y el borde: `fill`, `fillTo` y `stroke`, y en [`format 5`](full-look.md) también `titleFill`, `iconFill`, `labelFill`, `labelStroke`, `patternColor`, `aura`, `auraTo` y `surface`. Los llevan en una pieza, en un [estilo](styles.md#tus-propios-colores-y-estilos), en un `set` y, sin `fillTo`, en los cuadros de [tus propias animaciones](scenes.md#tus-propias-animaciones).
- El texto, las conexiones, las formas libres, los paquetes y las sombras llevan solo colores sólidos. Con transparencia dan un [problema](limits.md#errores-comunes). El nombre de un color transparente se dibuja sólido ahí, con un aviso.
- El texto de una caja transparente es oscuro o blanco según el color que se ve: el de la caja sobre el papel del tema. Si la caja está sobre otra cosa, como una zona oscura, escribe `textColor`.
- `opacity` es otra cosa: vuelve pálida toda la pieza, con su texto. Los dos pueden ir juntos.

## Texto

| Campo | Valores |
|---|---|
| `textColor` | `teal`, `green`, `amber`, `red`, `gray`, `blue` o `"#rrggbb"`. Gana sobre el blanco que da un `fill` oscuro |
| `font` | `sans`, `serif`, `mono`, `hand` |
| `fontSize` | 8 a 48; la caja crece con él |
| `align` | `left`, `center`, `right` |
| `valign` | `top`, `middle`, `bottom` |

## Esquinas y bordes

Necesitan `format 2` o superior. [Míralos dibujados](styles.md#esquinas-bordes-y-degradados).

| Campo | Valores |
|---|---|
| `radius` | qué tan redondas son las esquinas: de 0 a 64 píxeles |
| `line` | el borde: `solid`, `dashed`, `dotted` |
| `dash` | tus propios guiones, `[línea, hueco]`: de 2 a 6 números, de 0.5 a 64 píxeles |
| `weight` | el grosor del borde: `thin`, `normal`, `thick` o un número de 0.5 a 24 píxeles |
| `fillTo` | el segundo color del interior. El primero es `fill` o, sin él, el color normal de la pieza |
| `fillAngle` | dónde queda el segundo color: `0` a la derecha, `90` abajo (por defecto), hasta 360 |
| `opacity` | de 0 a 1: con `0` la pieza no se ve |

- `radius` funciona solo en las cajas. Una decisión, una nota, un `box3d`, un `start` y un `end` conservan su forma.
- Si una pieza tiene `line` y `dash`, gana `dash`. Pero el `line` de una pieza gana sobre el `dash` de su estilo.
- Sobre dos colores, el texto es oscuro o blanco según el promedio de los dos. Si no se lee, escribe `textColor`.

## Sombra y giro

[Míralas dibujadas](styles.md#sombra-y-giro). No todas las piezas los aceptan:

| Pieza | `shadow` | `rotate` |
|---|---|---|
| una pieza de flow, architecture o state | sí | sí |
| una tabla de er, una clase de class | sí | sí |
| una [forma libre](shapes-and-comments.md#formas-libres) | sí | sí |
| un estado con otros estados dentro | sí | se conserva, pero no se dibuja |
| una flecha libre | un error | un error |
| una zona, un carril, un namespace y las piezas de los otros tipos | un error | un error |

- Lo que escribes gana sobre el tema. Pero el tema `print` no dibuja ninguna sombra.
- `rotate` es un número de grados. Uno positivo gira la pieza sobre su centro como las agujas del reloj.
- La sombra cae siempre hacia el mismo lado, también cuando la pieza está girada.
- `@ x,y` es la esquina de la pieza antes del giro.
- Puedes escribir la sombra sola: `[deep]`. Pero escribe la clave en `shadow: soft` dentro de architecture y en `shadow: none` dentro de una forma libre, porque otros campos también conocen esas palabras.

## Tu propia sombra

Necesita `format 2` o superior.

```oak
flow right format 4
a "Abajo" [shadowColor: blue, shadowY: 12, shadowBlur: 20, shadowOpacity: 0.5]
b "A un lado" [shadow: hard, shadowColor: amber, shadowX: 10, shadowY: 10]
c "Alrededor" [shadowColor: green, shadowX: 0, shadowY: 0, shadowBlur: 28, shadowOpacity: 0.7]
a -> b
b -> c
```

![Tres cajas: una con una sombra azul suave abajo, una con una sombra ámbar dura a un lado, y una con una luz verde alrededor](../images/es/styles-own-shadow.svg)

| Campo | Qué dice | Valores |
|---|---|---|
| `shadowColor` | su color | un color |
| `shadowX` | cuánto se corre a la derecha; un número negativo, a la izquierda | de -64 a 64 píxeles |
| `shadowY` | cuánto se corre hacia abajo; un número negativo, hacia arriba | de -64 a 64 píxeles |
| `shadowBlur` | qué tan suave es su borde; `0` es un borde nítido | de 0 a 64 píxeles |
| `shadowOpacity` | qué tan fuerte es | de 0 a 1 |

Lo que no escribes sale del `shadow` de la pieza. Sin `shadow`, sale de `soft`:

| `shadow` | `shadowX` | `shadowY` | `shadowBlur` | `shadowOpacity` |
|---|---|---|---|---|
| `soft` | 0 | 2 | 6 | 0.22 |
| `deep` | 0 | 8 | 18 | 0.34 |
| `hard` | 5 | 5 | 0 | 0.85 |

- Con el tema `dark`, `soft` y `deep` son más fuertes: 0.6.
- `shadow: none` gana: no hay sombra, aunque haya un `shadowColor`.

## Líneas

```oak
flow right format 4
a "Tienda"
b "API"
c "Banco"
d "Correo"
e "Registro"
a -> b : por defecto
b -> c : curva [route: curved, color: blue]
b -> d : guiones y gruesa [line: dashed, weight: thick, color: "#7c3aed"]
d -> e : recta [route: straight, line: dotted, weight: thin]
```

![Cuatro conexiones con distintas rutas, líneas, grosores y colores](../images/es/styles-connections.svg)

| Campo | Valores |
|---|---|
| `route` | `ortho` (por defecto), `curved`, `straight` |
| `line` | `solid`, `dashed`, `dotted` |
| `weight` | `thin`, `normal`, `thick` |
| `color` | `teal`, `green`, `amber`, `red`, `gray`, `blue` o `"#rrggbb"` |
| `start`, `end` | [los dos extremos de la línea](#los-extremos-de-una-línea) |
| `motion`, `speed` | la flecha [se mueve](animation.md#una-flecha-que-se-mueve) |

Puedes escribir las palabras solas: `a -> b [curved, dashed, red]`.

Estos campos funcionan en flow, architecture y state. `route`, `motion` y `speed` funcionan también en las relaciones de er y class.

## Líneas gruesas, guiones y puntas

Un número en `weight` y los campos de esta tabla necesitan `format 2` o superior.

```oak
flow right format 4
a "Tienda"
b "Pedidos"
c "Banco"
d "Correo"
a -> b : un número [weight: 6]
b -> c : tus propios guiones [weight: 3, dash: [2, 8], color: blue]
c -> d : una punta grande [headSize: 2.5]
```

![Tres flechas: una muy gruesa, una azul hecha de puntos, y una fina con una punta grande](../images/es/styles-lines.svg)

| Campo | Valores |
|---|---|
| `weight` | también un número, de 0.5 a 24 píxeles. La punta crece con él, y la etiqueta queda al lado de la línea |
| `dash` | tus propios guiones, `[línea, hueco]`: de 2 a 6 números, de 0.5 a 64 píxeles |
| `headSize` | cuántas veces más grande es la punta: de 0.5 a 4 |
| `opacity` | de 0 a 1 |
| `travel` | `forward`, `back`, `both`: el sentido de una [flecha que se mueve](animation.md#una-flecha-que-se-mueve) con `dashes`, `dot` o `carry` |
| `carry`, `every` | un [paquete que pasa siempre](scenes.md#paquetes) por la conexión, y el tiempo entre uno y otro |

Los nombres de `weight` en píxeles:

| `weight` | Una conexión | El borde de una pieza | Una forma libre |
|---|---|---|---|
| `thin` | 1 | 1 | 1 |
| `normal` | 1.4 | 1.25 | 1.5 |
| `thick` | 2.4 | 2.4 | 2.5 |

## Los extremos de una línea

`start` es el extremo de donde sale la línea, y `end` es adonde llega.

```oak
flow right format 4
a "start" [w: 90, h: 560, fill: "#ffffff00"]
b "end" [w: 90, h: 560, fill: "#ffffff00"]
a -> b : none [end: none]
a -> b : arrow [start: arrow, end: arrow]
a -> b : open [start: open, end: open]
a -> b : triangle [start: triangle, end: triangle]
a -> b : triangle-filled [start: triangle-filled, end: triangle-filled]
a -> b : diamond [start: diamond, end: diamond]
a -> b : diamond-filled [start: diamond-filled, end: diamond-filled]
a -> b : circle [start: circle, end: circle]
a -> b : circle-filled [start: circle-filled, end: circle-filled]
a -> b : cross [start: cross, end: cross]
a -> b : slash [start: slash, end: slash]
a -> b : cf-one [start: cf-one, end: cf-one]
a -> b : cf-zero-one [start: cf-zero-one, end: cf-zero-one]
a -> b : cf-many [start: cf-many, end: cf-many]
a -> b : cf-zero-many [start: cf-zero-many, end: cf-zero-many]
```

![Quince líneas entre dos cajas altas, cada una con su nombre y su figura en los dos extremos](../images/es/styles-ends.svg)

- Los cuatro `cf-` son las marcas de una tabla: exactamente uno, ninguno o uno, uno o más, ninguno o más. En [er](types/er.md) los escribes con la flecha.
- `circle`, `circle-filled`, `cross` y `slash` van sobre el propio borde, así que una caja les tapa la mitad. Las dos cajas de este dibujo dejan ver lo que hay detrás.

## Zonas

Una zona es el lugar donde están las piezas. Eliges su `kind`, y los colores vienen con él. Con [`format 5`](full-look.md#zonas) también puedes escribir los tuyos.

```oak
architecture right format 4
zone office "plain"
  user "Cliente" [icon: user, stereotype: "una persona"]
zone cloud "gcp" [kind: gcp]
  api "Pedidos" [tech: gcp.cloudrun]
zone chile "country" [kind: country]
  tax "Impuestos" [icon: cert, stereotype: "público"]
zone shop "store" [kind: store]
  till "Caja 4" [icon: payment, stereotype: "en la puerta"]
zone partner "boundary" [kind: boundary]
  ship "Despacho" [icon: scale, stereotype: "afuera"]
user -> api
api -> tax
api -> till
api -> ship
```

![Cinco zonas, una de cada tipo: una sin color, una naranja, una arena, una verde y una con borde gris de guiones](../images/es/styles-zones.svg)

- Antes de `format 5`, `fill`, `stroke`, `class` y los demás campos de esta página son un error en una zona, en un carril y en un namespace. Ahí, para dar a un área un color tuyo, pon detrás una [forma libre](shapes-and-comments.md#formas-libres) o [una caja con `z: -1`](looks.md#vidrio).
- Los colores de una zona cambian con el tema, así que su título siempre se lee.
- Una zona de architecture acepta `kind` y `note`, un texto pequeño debajo de su título. Todos los tipos están en [Architecture](types/architecture.md#zonas).
- En una escena, una zona acepta `opacity`, `fill`, `stroke`, `weight` y lo que la mueve con [`set`](scenes.md#las-acciones-de-un-paso), para dejar pálida una parte del diagrama o para señalarla.

## Desenfoque y brillo

`blur` desenfoca una pieza y `glow` le pone luz alrededor, del color de su borde. Son solo para lo que se mueve: se escriben en un `set`, en un [`motion`](scenes.md#tus-propias-animaciones) o en una [`transition`](transitions.md), y necesitan `format 4`.

```oak animated
architecture right format 4

style .principal [fill: "#fff1e8", stroke: "#c65a1e", radius: 12]

web "Web" [tech: react]
api "Pedidos" [tech: nestjs, class: principal]
db "Datos" [tech: postgres]
web -> api -> db

animate scene
  step : "Todo enfocado" hold 1s
  step : "Mira el servicio" hold 3s
    set api [glow: 16, scale: 1.06, over: 500ms]
    set web [blur: 3, opacity: 0.6, over: 500ms]
    set db [blur: 3, opacity: 0.6, over: 500ms]
```

![La caja del medio crece un poco y recibe una luz naranja alrededor, mientras las otras dos se desenfocan](../images/es/styles-focus.svg)

| Campo | Valores |
|---|---|
| `blur` | de 0 a 12 píxeles |
| `glow` | de 0 a 24 píxeles |

- En `style` y en una pieza son un error. Para una luz que esté siempre, usa [tu propia sombra](#tu-propia-sombra) con `shadowX: 0` y `shadowY: 0`.
- Funcionan en las piezas y en las formas libres, y no en las conexiones. Hasta 20 piezas pueden desenfocarse o brillar a la vez.

## Una paleta con dos tonos

Dentro de un [paquete](packages.md) puedes decir qué es cada nombre de la paleta en una página clara y en una oscura. Necesita `format 4`. Así `fill: teal` es pálido de día y oscuro de noche, y el texto también cambia. Aquí está en una página oscura:
```oak theme=dark
architecture right format 4

package acme/tonos 1 [title: "Tonos de Acme"]
  palette teal "#d7eef2" "#0e3b45"
  palette amber "#f9ecd0" "#4a3500"
  palette gray "#f3f2f0" "#24211d"
  color linea "#1f8a80"
  style node [fill: gray, stroke: linea, radius: 10]
  style .datos [fill: teal]
  style .dinero [fill: amber, stroke: "#a87200"]
  style edge [color: linea, weight: 2]

web "Web" [tech: react]
api "Pedidos" [tech: nestjs, class: datos]
bank "Pagos" [icon: payment, stereotype: "con tarjeta", class: dinero]
web -> api -> bank
```

![Tres cajas en una página oscura: gris oscuro, verde azulado oscuro y ámbar oscuro, con texto blanco](../images/es/styles-palette-dark.svg)

El mismo aspecto en las dos páginas está en [Pon un aspecto en un paquete](looks.md#pon-un-aspecto-en-un-paquete).

`palette nombre "#claro" "#oscuro"`. El nombre es uno de los seis: `teal`, `green`, `amber`, `red`, `gray`, `blue`. Los dos colores son sólidos.

- El nombre cambia en todo el archivo, también en las líneas. Un tono pálido sirve para el interior de una caja y no para una flecha, así que da a las líneas un `color` con un tono medio, como aquí.
- Si el texto sobre un tono tiene un contraste menor que 4.5, hay un aviso con el número.
- `palette` va solo dentro de un `package`. Afuera, esa línea se lee como una caja con el nombre `palette`.
- Un `color` tiene un solo tono. Es igual en las dos páginas.
