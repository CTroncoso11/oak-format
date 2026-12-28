# Estilos y colores

Un diagrama se ve bien sin ningún estilo. Usa los estilos para decir algo, no para adornar.

- [Estado](#estado)
- [Colores de una pieza](#colores-de-una-pieza)
- [Texto de una pieza](#texto-de-una-pieza)
- [Sombra y giro](#sombra-y-giro)
- [Conexiones](#conexiones)
- [Tus propios colores y estilos](#tus-propios-colores-y-estilos)
- [Esquinas, bordes y degradados](#esquinas-bordes-y-degradados)
- [Tu propia sombra](#tu-propia-sombra)
- [Líneas gruesas, guiones y puntas](#líneas-gruesas-guiones-y-puntas)
- [Quién acepta qué](#quién-acepta-qué)
- [Tema y fondo](#tema-y-fondo)

## Estado

```oak
flow right
a "Funciona hoy" [status: exist]
b "Por decidir" [status: open]
c "Planeado" [status: prop]
d "Peligroso" [status: risk]
a -> b
b -> c [prop]
c -> d [risk]
```

![Cuatro cajas, una por estado, con la planeada en ámbar de guiones y la peligrosa en rojo](../images/es/styles-status.svg)

`status` es lo primero que conviene probar. Tiene un significado, así que quien lee lo entiende sin leyenda.

| Valor | Aspecto | Úsalo para |
|---|---|---|
| `exist` | una etiqueta | lo que ya funciona |
| `open` | una etiqueta | lo que no está decidido |
| `prop` | ámbar, de guiones | lo que propones |
| `risk` | rojo | lo que puede salir mal |

## Colores de una pieza

```oak
flow right
a "Claro" [fill: "#e0f2fe", stroke: "#2f6db5"]
b "Oscuro" [fill: "#0b4f59"]
c "Solo el borde" [stroke: "#b23a48"]
a -> b
b -> c
```

![Tres cajas con sus propios colores; el texto de la oscura es blanco](../images/es/styles-colours.svg)

- `fill` es el interior y `stroke` es el borde. Los dos aceptan `#rrggbb`, o `#rgb` en corto, con comillas o sin ellas. Con [`format 2`](#tus-propios-colores-y-estilos) aceptan también nombres.
- Sobre un `fill` oscuro el texto pasa a blanco solo.
- Un `fill` y un `stroke` pueden dejar ver lo que hay detrás. Lee [Colores transparentes](#colores-transparentes).
- `z` es un número entero. Si dos piezas se tapan, la mayor queda delante. Por defecto es 0.

Funcionan en las piezas de flow, architecture y state, en las tablas de er y en las clases de class. En una tabla y en una clase, `fill` pinta solo la parte de arriba, la del nombre.

### Colores transparentes

Dos dígitos más al final de un color dicen cuánto tapa: `00` es nada y `ff` es todo. `#rrggbbaa` es la forma larga y `#rgba` es la corta: `"#2f6db580"` es un azul que tapa la mitad.

- Solo los llevan el interior y el borde: `fill`, `fillTo` y `stroke`. Los llevan en un elemento, en un [estilo](#tus-propios-colores-y-estilos), en un `set` y, sin `fillTo`, en los cuadros de [tus propias animaciones](scenes.md#tus-propias-animaciones).
- El texto, las conexiones, las formas libres, los paquetes y las sombras llevan solo colores sólidos. Con transparencia dan un [problema](limits.md#errores-comunes). El nombre de un color transparente se dibuja sólido ahí, con un aviso.
- El texto de una caja transparente es oscuro o blanco según el color que se ve: el de la caja sobre el papel del tema. Si la caja está sobre otra cosa, como una zona oscura, escribe `textColor`.
- `opacity` es otra cosa: vuelve pálida toda la pieza, con su texto. Los dos pueden ir juntos.

## Texto de una pieza

```oak
flow right
a "Serif, grande" [font: serif, fontSize: 20]
b "Mono, a la izquierda" [font: mono, align: left, sub: "línea pequeña debajo"]
c "A mano, en rojo" [font: hand, textColor: red]
a -> b
b -> c
```

![Tres cajas con distintas fuentes, tamaños y colores de texto](../images/es/styles-text.svg)

| Campo | Valores |
|---|---|
| `textColor` | `teal`, `green`, `amber`, `red`, `gray`, `blue` o `"#rrggbb"`. Gana sobre el blanco que da un `fill` oscuro |
| `font` | `sans`, `serif`, `mono`, `hand` |
| `fontSize` | 8 a 48; la caja crece con él |
| `align` | `left`, `center`, `right` |
| `valign` | `top`, `middle`, `bottom` |

## Sombra y giro

`shadow` levanta una pieza de la página:

```oak
flow right
a "Sin el campo"
b "Ninguna" [shadow: none]
c "Suave" [shadow: soft]
d "Grande" [shadow: deep]
e "Dura" [shadow: hard]
a -> b
b -> c
c -> d
d -> e
```

![Cinco cajas: una sin el campo, una plana, una con sombra suave, una con sombra grande y una con sombra dura](../images/es/styles-shadow.svg)

| `shadow` | Aspecto |
|---|---|
| `none` | plana; quita también la sombra muy pequeña que tienen casi todas las cajas |
| `soft` | pequeña |
| `deep` | grande |
| `hard` | corrida hacia un lado, con el borde nítido |

Para elegir su color y su lugar, haz [tu propia sombra](#tu-propia-sombra).

`rotate` gira una pieza sobre su centro, con su texto:

```oak
architecture right
idea "Primera idea" [rotate: -8, shadow: hard]
plan "Plan"
ship "Publicar" [rotate: 8, shadow: deep]
idea -> plan
plan -> ship
```

![Tres cajas; la primera se inclina a la izquierda y la última a la derecha](../images/es/styles-rotate.svg)

Es un número de grados, de -360 a 360. Un número positivo gira la pieza como las agujas del reloj. Las flechas siguen llegando a su borde.

No todos los elementos los aceptan:

| Elemento | `shadow` | `rotate` |
|---|---|---|
| una pieza de flow, architecture o state | sí | sí |
| una tabla de er, una clase de class | sí | sí |
| una [forma libre](shapes-and-comments.md#formas-libres) | sí | sí |
| un estado con otros estados dentro | sí | se conserva, pero no se dibuja |
| una flecha libre | un error | un error |
| una zona, un carril, un namespace y las piezas de los otros tipos | un error | un error |

- Lo que escribes gana sobre el tema. Pero el tema `print` no dibuja ninguna sombra.
- La sombra cae siempre hacia el mismo lado, también cuando la pieza está girada.
- `@ x,y` es la esquina de la pieza antes del giro.
- Puedes escribir la sombra sola: `[deep]`. Pero escribe la clave en `shadow: soft` dentro de architecture y en `shadow: none` dentro de una forma libre, porque otros campos también conocen esas palabras.

## Conexiones

```oak
architecture right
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

Primero elige el `kind`. Da un aspecto completo:

| `kind` | Aspecto | Úsalo para |
|---|---|---|
| `flow` (por defecto) | línea continua | datos en un sentido |
| `both`, o `<->` | dos puntas | datos en los dos sentidos |
| `ret` | gris, de guiones | una respuesta o una dependencia |
| `prop` | ámbar, de guiones | algo que propones |
| `risk` | rojo | un camino peligroso |
| `sync` | punta llena | una llamada que espera |
| `async` | punta abierta | un mensaje que no espera |
| `plain` | sin punta | una relación simple |

Después cambia solo lo que necesitas:

| Campo | Valores |
|---|---|
| `route` | `ortho` (por defecto), `curved`, `straight` |
| `line` | `solid`, `dashed`, `dotted` |
| `weight` | `thin`, `normal`, `thick` |
| `color` | `teal`, `green`, `amber`, `red`, `gray`, `blue` o `"#rrggbb"` |
| `start`, `end` | el extremo de la línea: `none`, `arrow`, `open`, `triangle`, `diamond`, `circle`, `cross`, `slash`, y también `triangle-filled`, `diamond-filled` y `circle-filled` |
| `motion`, `speed` | la flecha [se mueve](animation.md#una-flecha-que-se-mueve) |

Puedes escribir las palabras solas: `a -> b [curved, dashed, red]`.

Estos campos funcionan en flow, architecture y state. `route`, `motion` y `speed` funcionan también en las relaciones de er y class. Para un grosor con número, tus propios guiones o una punta más grande, mira [líneas gruesas, guiones y puntas](#líneas-gruesas-guiones-y-puntas).

## Tus propios colores y estilos

Escribe [`format 2`](language.md#format-2) al final de la primera línea. Así puedes dar nombre a un color y a un aspecto, y usarlos en muchas piezas. El aspecto se cambia en un solo lugar.

```oak
architecture right format 2

color marca "#c33c00"

style node [shadow: soft]
style .critico [fill: "#fff1e8", stroke: marca, weight: 2.4]
style .dinero [color: marca, weight: 4]
style .viejo [line: dashed, opacity: 0.45]

shop "Tienda" [tech: react]
checkout "Compra" [tech: nestjs, class: critico]
payments "Pagos" [tech: nestjs, class: critico, fill: "#ffffff"]
reports "Reportes" [tech: java, class: viejo]

shop -> checkout : paga [class: dinero]
checkout -> payments : cobro [class: dinero]
checkout -> reports : copia nocturna [class: viejo]
```

![Dos cajas con el borde naranja unidas por flechas naranjas gruesas, y una caja vieja, pálida y con el borde de guiones](../images/es/styles-named.svg)

| Línea | Qué hace |
|---|---|
| `color marca "#c33c00"` | da nombre a un color, `#rrggbb` o `#rgb`. Con [transparencia](#colores-transparentes), `#rrggbbaa` o `#rgba` |
| `style .critico […]` | un estilo con nombre; se usa con `[class: critico]`, sin el punto |
| `style node […]` | el aspecto de todas las piezas: también las tablas de er y las clases de class |
| `style edge […]` | el aspecto de todas las conexiones |
| `style shape […]` | el aspecto de todas las [formas libres](shapes-and-comments.md#formas-libres) |

- Un nombre empieza con una minúscula. Lleva solo minúsculas sin tilde, números y `-`, hasta 40 caracteres.
- `fill`, `fillTo`, `stroke`, `color`, `textColor` y `shadowColor` aceptan tus nombres y la paleta: `teal`, `green`, `amber`, `red`, `gray`, `blue`. La paleta no se puede cambiar.
- Un elemento puede tener varios estilos: `[class: [critico, viejo]]`.
- Estas líneas van sin indentar, antes o después de las piezas que las usan.

**Quién gana**, de menos a más: el tema, el `kind` y el `status`; después `style node`, `style edge` o `style shape`; después los estilos de `class`, en el orden de sus líneas en el archivo; y al final lo que dice el propio elemento. En el ejemplo, `payments` es blanca aunque su estilo no lo es.

**Qué va en un estilo.** Todos los campos de la tabla [quién acepta qué](#quién-acepta-qué). Cada elemento toma solo lo que conoce, así que un estilo puede vestir una caja y una flecha. `rotate`, `z`, las posiciones, los tamaños, los íconos y los textos no van en un estilo.

- Sin `format 2` nada cambia: una caja todavía puede llamarse `color` o `style`.
- En gantt, sequence, mindmap, gitgraph, chart y wireframe, los estilos funcionan solo en las formas libres.
- Un nombre que no existe no detiene el dibujo. `render` te avisa en [`warnings`](api.md#render), y `validate` lo da como un [problema](limits.md#errores-comunes) con su línea.
- Varias [páginas](pages.md#estilos-para-todas-las-páginas) pueden compartir sus estilos.

`format 2` también abre los aspectos de las tres secciones que siguen. Escríbelos en un estilo o en un solo elemento.

## Esquinas, bordes y degradados

```oak
flow right format 2
a "Redonda" [radius: 20]
b "Tu propio borde" [stroke: red, weight: 3, dash: [10, 4]]
c "Dos colores" [fill: "#fff1e8", fillTo: "#ffb787"]
d "De izquierda a derecha" [fill: "#e0f2fe", fillTo: "#8dbcf0", fillAngle: 0]
e "Pálida" [opacity: 0.4]
a -> b
b -> c
c -> d
d -> e
```

![Cinco cajas: una con esquinas redondas, una con un borde rojo grueso de guiones, una que va de naranja pálido a naranja, una que va de celeste a azul, y una pálida](../images/es/styles-corners.svg)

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
- Si un elemento tiene `line` y `dash`, gana `dash`. Pero el `line` de un elemento gana sobre el `dash` de su estilo.
- Sobre dos colores, el texto es oscuro o blanco según el promedio de los dos. Si no se lee, escribe `textColor`.

## Tu propia sombra

```oak
architecture right format 2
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

## Líneas gruesas, guiones y puntas

```oak
architecture right format 2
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

## Quién acepta qué

Aquí, «una pieza» es una pieza de flow, architecture o state, una tabla de er o una clase de class.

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
- En un estilo con nombre, un campo que un elemento no acepta no hace nada. En `style node`, `style edge` y `style shape` es un error.
- Las zonas, los carriles y los namespaces no aceptan ninguno de estos campos.

## Tema y fondo

El tema no está en el texto. Lo eliges al dibujar, así un mismo texto sirve en una página clara y en una oscura:

```oak theme=dark
architecture right
web "Web" [tech: react]
api "API" [tech: nestjs]
db "Pedidos" [tech: postgres, box3d]
web -> api : REST
api -> db : SQL
```

![Un diagrama con el tema oscuro](../images/es/styles-dark.svg)

```ts
import { render } from 'oak-format';

const text = `flow right
a "Pedido"
b "Pagado"
a -> b`;

const { svg } = await render(text, { theme: 'dark', background: 'solid' });
```

`theme` es `light`, `dark` o `print` (grises, para papel). `background` es `solid` o `transparent`.

Un diagrama en tu página es sólido, así que se lee sobre cualquier color. Un SVG o un canvas con el tema light es transparente: en una página oscura sus letras oscuras no se leen, así que escribe `theme: 'dark'` o `background: 'solid'`. Mira la [API](api.md#opciones).
