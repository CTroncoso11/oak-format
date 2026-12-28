# Estilos y colores

Un diagrama se ve bien sin ningún estilo. Usa los estilos para decir algo, no para adornar. Si quieres un aspecto terminado para copiar, ve a [Aspectos para copiar](looks.md).

- [Dónde escribir un aspecto](#dónde-escribir-un-aspecto)
- [Estado](#estado)
- [Colores de una pieza](#colores-de-una-pieza)
- [Colores para claro y oscuro](#colores-para-claro-y-oscuro)
- [Texto de una pieza](#texto-de-una-pieza)
- [Sombra y giro](#sombra-y-giro)
- [Conexiones](#conexiones)
- [Zonas](#zonas)
- [Tus propios colores y estilos](#tus-propios-colores-y-estilos)
- [Varios estilos, y estilos basados en otros](#varios-estilos-y-estilos-basados-en-otros)
- [Esquinas, bordes y degradados](#esquinas-bordes-y-degradados)
- [Tu propia sombra](#tu-propia-sombra)
- [Líneas gruesas, guiones y puntas](#líneas-gruesas-guiones-y-puntas)
- [Desenfoque y brillo](#desenfoque-y-brillo)
- [Una paleta con dos tonos](#una-paleta-con-dos-tonos)
- [Quién acepta qué](#quién-acepta-qué)
- [Tema y fondo](#tema-y-fondo)

## Dónde escribir un aspecto

El mismo borde naranja se puede escribir en cinco lugares. Usa el primero que alcance:

| Quiero | Escribo | Pide |
|---|---|---|
| decir en qué estado está algo | [`status`](#estado), o el `kind` de una [conexión](#conexiones) | nada |
| cambiar una sola pieza | el campo en la pieza: `[stroke: red]` | nada |
| el mismo aspecto en muchas piezas | [`style .critico […]`](#tus-propios-colores-y-estilos) y `[class: critico]` | `format 2` |
| la misma tecnología, tamaño y aspecto en muchas cajas | una [`template`](format4.md#plantillas) y `[as: servicio]` | `format 4` |
| el mismo aspecto en muchos archivos | un [paquete](packages.md) | `format 4` |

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
- El texto es oscuro o blanco por sí solo: el que se puede leer sobre ese `fill`.
- Un `fill` y un `stroke` pueden dejar ver lo que hay detrás. Lee [Colores transparentes](#colores-transparentes).
- `z` es un número entero. Si dos piezas se tapan, la mayor queda delante. Por defecto es 0.

Funcionan en las piezas de flow, architecture y state, en las tablas de er y en las clases de class. En una tabla y en una clase, `fill` pinta solo la parte de arriba, la del nombre.

### Colores transparentes

Dos dígitos más al final de un color dicen cuánto tapa: `00` es nada y `ff` es todo. `#rrggbbaa` es la forma larga y `#rgba` es la corta: `"#2f6db580"` es un azul que tapa la mitad.

- Solo los llevan el interior y el borde: `fill`, `fillTo` y `stroke`. Los llevan en un elemento, en un [estilo](#tus-propios-colores-y-estilos), en un `set` y, sin `fillTo`, en los cuadros de [tus propias animaciones](scenes.md#tus-propias-animaciones).
- El texto, las conexiones, las formas libres, los paquetes y las sombras llevan solo colores sólidos. Con transparencia dan un [problema](limits.md#errores-comunes). El nombre de un color transparente se dibuja sólido ahí, con un aviso.
- El texto de una caja transparente es oscuro o blanco según el color que se ve: el de la caja sobre el papel del tema. Si la caja está sobre otra cosa, como una zona oscura, escribe `textColor`.
- `opacity` es otra cosa: vuelve pálida toda la pieza, con su texto. Los dos pueden ir juntos.

## Colores para claro y oscuro

Un mismo texto se puede dibujar en una página clara y en una oscura. Aquí está el mismo diagrama en las dos:

```oak
architecture right format 2
web "Web" [tech: react]
edge "Solo el borde" [stroke: "#1f8a80", stereotype: "bien: sigue a la página"]
both "Interior y borde" [fill: "#e4f1ef", stroke: "#1f8a80", stereotype: "bien: elige su texto"]
text "Solo el texto" [textColor: "#1c4a29", stereotype: "mal: se pierde en lo oscuro"]
web -> edge
edge -> both : tono medio [color: "#c65a1e", weight: 2.4]
edge -> text : tono oscuro [color: "#16324f", weight: 2.4]
```

![En una página clara se leen las cuatro cajas y las tres flechas](../images/es/styles-on-light.svg)

```oak theme=dark
architecture right format 2
web "Web" [tech: react]
edge "Solo el borde" [stroke: "#1f8a80", stereotype: "bien: sigue a la página"]
both "Interior y borde" [fill: "#e4f1ef", stroke: "#1f8a80", stereotype: "bien: elige su texto"]
text "Solo el texto" [textColor: "#1c4a29", stereotype: "mal: se pierde en lo oscuro"]
web -> edge
edge -> both : tono medio [color: "#c65a1e", weight: 2.4]
edge -> text : tono oscuro [color: "#16324f", weight: 2.4]
```

![En una página oscura casi se pierden la caja que solo tiene un texto verde oscuro y la flecha azul oscura](../images/es/styles-on-dark.svg)

Bastan cuatro reglas:

1. **Lo que no escribes sigue a la página.** Una caja sin `fill` es blanca en una página clara y oscura en una oscura, y su texto cambia con ella.
2. **Escribe `fill` y `stroke` juntos**, y ningún `textColor`. Así la caja es igual en las dos páginas, y elige un texto que se lee.
3. **Escribe `textColor` solo con un `fill`.** Sin él, la caja cambia con la página y tu texto no.
4. **Para bordes y flechas, usa un tono medio.** Uno oscuro se pierde en una página oscura, y uno pálido se pierde en una blanca.

Estos tonos medios se ven en las dos. El número es el contraste con la página: 3 alcanza para una línea, y 4.5 para un texto pequeño.

| Color | En una página clara | En una página oscura |
|---|---|---|
| `#3b78c9` azul | 4.5 | 4.2 |
| `#1f8a80` verde azulado | 4.2 | 4.4 |
| `#3f8f3a` verde | 4.0 | 4.6 |
| `#a87200` ámbar | 4.1 | 4.5 |
| `#c65a1e` naranja | 4.3 | 4.3 |
| `#c9485a` rojo | 4.6 | 4.1 |
| `#8a63c9` morado | 4.5 | 4.2 |
| `#6b7785` gris | 4.6 | 4.1 |

Y estos son los seis nombres de la paleta. En una pieza y en una conexión son iguales en las dos páginas:

| Nombre | Color | En una página clara | En una página oscura |
|---|---|---|---|
| `teal` | `#0b4f59` | 9.2 | 2.0, cuesta verlo como línea |
| `green` | `#3e8a2c` | 4.3 | 4.3 |
| `amber` | `#b07d00` | 3.6 | 5.1 |
| `red` | `#b23a48` | 5.8 | 3.2 |
| `gray` | `#576b6e` | 5.6 | 3.3 |
| `blue` | `#2f6db5` | 5.3 | 3.5 |

- En una [forma libre](shapes-and-comments.md#formas-libres) los seis nombres sí cambian con la página, y un `"#rrggbb"` no.
- Para una caja que sea pálida en una página clara y oscura en una oscura, haz [una paleta con dos tonos](#una-paleta-con-dos-tonos).
- No digas algo solo con un color. Mucha gente no distingue el rojo del verde, y una impresión en papel no tiene colores. Agrega una palabra, una línea de guiones o un borde más grueso, como en [estado por color](looks.md#estado-por-color).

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
flow right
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
flow right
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

```oak
architecture right
web "Web" [tech: react]
partner "Socio" [icon: sync, stereotype: "afuera"]
manual "Manual" [icon: file, stereotype: "un documento"]
api "Pedidos" [tech: nestjs]
db "Datos" [tech: postgres]
mail "Correo" [icon: mail, stereotype: "servicio"]
bank "Banco" [icon: payment, stereotype: "afuera"]
ai "Consejos" [tech: ai]
log "Informe" [icon: analytics, stereotype: "de noche"]
web -> api : sync [sync]
partner <-> api : both
manual -> api : plain [plain]
api -> db : flow
api -> mail : async [async]
api -> bank : risk [risk]
api -> ai : prop [prop]
api -> log : ret [ret]
```

![Un servicio con flechas alrededor, una de cada tipo: continua, con dos puntas, sin punta, roja, ámbar de guiones y gris de guiones](../images/es/styles-kinds.svg)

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
| `message` | de guiones, con un círculo y una punta abierta | un mensaje entre dos carriles de [BPMN](types/flow.md) |
| `association` | de puntos, sin punta | una nota o un documento de BPMN |

Después cambia solo lo que necesitas:

| Campo | Valores |
|---|---|
| `route` | `ortho` (por defecto), `curved`, `straight` |
| `line` | `solid`, `dashed`, `dotted` |
| `weight` | `thin`, `normal`, `thick` |
| `color` | `teal`, `green`, `amber`, `red`, `gray`, `blue` o `"#rrggbb"` |
| `start`, `end` | [los dos extremos de la línea](#los-extremos-de-una-línea) |
| `motion`, `speed` | la flecha [se mueve](animation.md#una-flecha-que-se-mueve) |

Puedes escribir las palabras solas: `a -> b [curved, dashed, red]`.

Estos campos funcionan en flow, architecture y state. `route`, `motion` y `speed` funcionan también en las relaciones de er y class. Para un grosor con número, tus propios guiones o una punta más grande, mira [líneas gruesas, guiones y puntas](#líneas-gruesas-guiones-y-puntas).

### Los extremos de una línea

`start` es el extremo de donde sale la línea, y `end` es adonde llega.

```oak
flow right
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

Una zona es el lugar donde están las piezas. No tiene colores propios para escribir: eliges su `kind`, y los colores vienen con él.

```oak
architecture right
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

- `fill`, `stroke`, `class` y los demás campos de esta página son un error en una zona, en un carril y en un namespace. Para dar a un área un color tuyo, pon detrás una [forma libre](shapes-and-comments.md#formas-libres) o [una caja con `z: -1`](looks.md#vidrio).
- Los colores de una zona cambian con el tema, así que su título siempre se lee.
- Una zona de architecture acepta `kind` y `note`, un texto pequeño debajo de su título. Todos los tipos están en [Architecture](types/architecture.md#zonas).
- En una escena, una zona acepta `opacity` con [`set`](scenes.md#las-acciones-de-un-paso), para dejar pálida una parte del diagrama.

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
- `fill`, `fillTo`, `stroke`, `color`, `textColor` y `shadowColor` aceptan tus nombres y la paleta: `teal`, `green`, `amber`, `red`, `gray`, `blue`. Solo un [paquete](#una-paleta-con-dos-tonos) cambia la paleta.
- Un elemento puede tener varios estilos: `[class: [critico, viejo]]`. Más en [la sección siguiente](#varios-estilos-y-estilos-basados-en-otros).
- Estas líneas van sin indentar, antes o después de las piezas que las usan.

**Quién gana**, de menos a más: el tema, el `kind` y el `status`; después `style node`, `style edge` o `style shape`; después los estilos de `class`, en el orden de sus líneas en el archivo; después los campos de su [plantilla](format4.md#plantillas); y al final lo que dice el propio elemento. En el ejemplo, `payments` es blanca aunque su estilo no lo es.

**Qué va en un estilo.** Todos los campos de la tabla [quién acepta qué](#quién-acepta-qué). Cada elemento toma solo lo que conoce, así que un estilo puede vestir una caja y una flecha. `rotate`, `z`, las posiciones, los tamaños, los íconos y los textos no van en un estilo.

- Sin `format 2` nada cambia: una caja todavía puede llamarse `color` o `style`.
- En gantt, sequence, mindmap, gitgraph, chart y wireframe, los estilos funcionan solo en las formas libres.
- Un nombre que no existe no detiene el dibujo. `render` te avisa en [`warnings`](api.md#render), y `validate` lo da como un [problema](limits.md#errores-comunes) con su línea.
- Varias [páginas](pages.md#estilos-para-todas-las-páginas) pueden compartir sus estilos.

`format 2` también abre los aspectos de las tres secciones que siguen. Escríbelos en un estilo o en un solo elemento.

## Varios estilos, y estilos basados en otros

Hay dos formas de armar un aspecto con otros más pequeños.

**Varios en una pieza** (`format 2`). Cada estilo dice una cosa, y una pieza junta los que necesita:

```oak
architecture right format 2

style .equipo-a [fill: "#e8f1fc", stroke: "#3b78c9"]
style .equipo-b [fill: "#efe7fb", stroke: "#8a63c9"]
style .grande [weight: 4, radius: 16]
style .tarde [stroke: "#c9485a", line: dashed]

web "Web" [tech: react, class: equipo-a]
api "Pedidos" [tech: nestjs, class: [equipo-a, grande]]
mail "Correo" [icon: mail, stereotype: "equipo B, tarde", class: [equipo-b, tarde]]
bank "Pagos" [tech: go, class: [tarde, grande, equipo-b]]

web -> api
api -> mail
api -> bank
```

![Una caja azul, una azul con borde grueso, una morada con borde rojo de guiones, y una con los tres aspectos juntos](../images/es/styles-several.svg)

Si dos de ellos dan el mismo campo, gana el que está **más abajo en el archivo**. El orden dentro de `class` no cuenta: `[tarde, grande, equipo-b]` y `[equipo-b, grande, tarde]` son lo mismo. Por eso, pon primero los estilos generales y al final los especiales.

**Uno basado en otro** (`format 4`). Un estilo toma todo lo que dice el otro, y cambia solo lo que escribe:

```oak
architecture right format 4

style .tarjeta [radius: 12, weight: 1.6, shadow: soft]
style .servicio [class: tarjeta, fill: "#e8f1fc", stroke: "#3b78c9"]
style .principal [class: servicio, weight: 3]
style .alerta [class: principal, fill: "#fbe0e3", stroke: "#c9485a"]

catalog "Catálogo" [tech: go, class: servicio]
orders "Pedidos" [tech: nestjs, class: principal]
bank "Pagos" [tech: java, class: alerta]

catalog -> orders -> bank
```

![Tres cajas con las mismas esquinas redondas y la misma sombra: una azul, una azul con borde grueso y una roja con el mismo borde grueso](../images/es/styles-based.svg)

Cambia `radius` en `.tarjeta` y cambian las tres cajas. El límite son cuatro niveles, como los de aquí. Uno más es un error, y un círculo también:

```oak invalid
architecture right format 4
style .tarjeta [radius: 12]
style .servicio [class: tarjeta]
style .principal [class: servicio]
style .alerta [class: principal]
style .peor [class: alerta]
style .dia [class: noche]
style .noche [class: dia]
api "API" [class: peor]
db "Datos" [class: dia]
api -> db
```

```text
6:21 un estilo admite hasta 4 niveles: .peor -> .alerta -> .principal -> .servicio -> .tarjeta
7:20 los estilos forman un ciclo: .dia -> .noche -> .dia
```

- Un estilo puede basarse en varios: `[class: [tarjeta, azul]]`.
- `style node`, `style edge` y `style shape` no pueden basarse en otro, y nada puede basarse en ellos.
- `[class: critco]`, con una letra de menos, no detiene el dibujo. El [aviso](api.md#render) dice qué nombre querías.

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
flow right format 2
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
flow right format 2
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

## Desenfoque y brillo

`blur` desenfoca una pieza y `glow` le pone luz alrededor, del color de su borde. Son solo para lo que se mueve: se escriben en un `set`, en un [`motion`](scenes.md#tus-propias-animaciones) o en una [`transition`](transitions.md), y piden `format 4`.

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

Dentro de un [paquete](packages.md) puedes decir qué es cada nombre de la paleta en una página clara y en una oscura. Pide `format 4`. Así `fill: teal` es pálido de día y oscuro de noche, y el texto también cambia:

```oak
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

![Una caja gris, una verde azulada pálida y una ámbar pálida, con texto oscuro](../images/es/styles-palette-light.svg)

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

![Las mismas tres cajas en una página oscura: gris oscuro, verde azulado oscuro y ámbar oscuro, con texto blanco](../images/es/styles-palette-dark.svg)

`palette nombre "#claro" "#oscuro"`. El nombre es uno de los seis: `teal`, `green`, `amber`, `red`, `gray`, `blue`. Los dos colores son sólidos.

- El nombre cambia en todo el archivo, también en las líneas. Un tono pálido sirve para el interior de una caja y no para una flecha, así que da a las líneas un `color` con un tono medio, como aquí.
- Si el texto sobre un tono tiene un contraste menor que 4.5, hay un aviso con el número.
- `palette` va solo dentro de un `package`. Afuera, esa línea se lee como una caja con el nombre `palette`.
- Un `color` tiene un solo tono. Es igual en las dos páginas.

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
- `status`, `z`, `rotate`, los tamaños y los íconos se escriben en cada pieza. Una [plantilla](format4.md#plantillas) los puede llevar, y un estilo no.
- Las zonas, los carriles y los namespaces no aceptan [ninguno de estos campos](#zonas).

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

| `theme` | Qué cambia |
|---|---|
| `light` | papel blanco y texto oscuro; es el normal |
| `dark` | papel oscuro. Lo que no tiene un color propio cambia; [tus colores](#colores-para-claro-y-oscuro) se quedan |
| `print` | solo grises, líneas finas y ninguna sombra, para una impresora en blanco y negro |

`background` es `solid` o `transparent`.

Un diagrama en tu página es sólido, así que se lee sobre cualquier color. Un SVG o un canvas con el tema light es transparente: en una página oscura sus letras oscuras no se leen, así que escribe `theme: 'dark'` o `background: 'solid'`. Mira la [API](api.md#opciones).
