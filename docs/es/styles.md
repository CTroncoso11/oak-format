# Estilos y colores

Un diagrama se ve bien sin ningún estilo. Usa los estilos para decir algo, no para adornar.

Esta página tiene lo que necesitas todos los días. Todos los campos, con sus valores y límites, están en [Campos de estilo](style-fields.md). Para cambiar el fondo, las zonas, las siluetas y las piezas de cualquier tipo, lee [El aspecto completo](full-look.md). Si quieres un aspecto terminado para copiar, ve a [Aspectos para copiar](looks.md).

- [Dónde escribir un aspecto](#dónde-escribir-un-aspecto)
- [Estado](#estado)
- [Colores de una pieza](#colores-de-una-pieza)
- [Colores para claro y oscuro](#colores-para-claro-y-oscuro)
- [Tus propios colores y estilos](#tus-propios-colores-y-estilos)
- [Varios estilos, y estilos basados en otros](#varios-estilos-y-estilos-basados-en-otros)
- [Texto de una pieza](#texto-de-una-pieza)
- [Esquinas, bordes y degradados](#esquinas-bordes-y-degradados)
- [Sombra y giro](#sombra-y-giro)
- [Conexiones](#conexiones)
- [Tema y fondo](#tema-y-fondo)
- [Reglas de color y estilo](#reglas-de-color-y-estilo)

## Dónde escribir un aspecto

El mismo borde naranja se puede escribir en cinco lugares. Usa el primero que alcance:

| Quiero | Escribo | Pide |
|---|---|---|
| decir en qué estado está algo | [`status`](#estado), o el `kind` de una [conexión](#conexiones) | nada |
| cambiar una sola pieza | el campo en la pieza: `[stroke: red]` | nada |
| el mismo aspecto en muchas piezas | [`style .critico […]`](#tus-propios-colores-y-estilos) y `[class: critico]` | `format 2` o superior |
| la misma tecnología, tamaño y aspecto en muchas cajas | una [`template`](format4.md#plantillas) y `[as: servicio]` | `format 4` |
| el mismo aspecto en muchos archivos | un [paquete](packages.md) | `format 4` |

## Estado

```oak
flow right format 4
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
flow right format 4
a "Claro" [fill: "#e0f2fe", stroke: "#2f6db5"]
b "Oscuro" [fill: "#0b4f59"]
c "Solo el borde" [stroke: "#b23a48"]
a -> b
b -> c
```

![Tres cajas con sus propios colores; el texto de la oscura es blanco](../images/es/styles-colours.svg)

- `fill` es el interior y `stroke` es el borde. Los dos aceptan `#rrggbb`, o `#rgb` en corto, con comillas o sin ellas. Con [`format 2`](#tus-propios-colores-y-estilos) o superior aceptan también nombres.
- El texto es oscuro o blanco por sí solo: el que se puede leer sobre ese `fill`.
- Con dos dígitos más, `#rrggbbaa`, un color deja ver lo que hay detrás. Lee [Colores transparentes](style-fields.md#colores-transparentes).
- `z` es un número entero. Si dos piezas se tapan, la mayor queda delante. Por defecto es 0.

Funcionan en las piezas de flow, architecture y state, en las tablas de er y en las clases de class. En una tabla y en una clase, `fill` pinta solo la parte de arriba, la del nombre.

## Colores para claro y oscuro

Un mismo texto se puede dibujar en una página clara y en una oscura. Aquí está el mismo diagrama en las dos:

```oak
architecture right format 4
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
architecture right format 4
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
- Para una caja que sea pálida en una página clara y oscura en una oscura, haz [una paleta con dos tonos](style-fields.md#una-paleta-con-dos-tonos).

## Tus propios colores y estilos

Con [`format 2`](language.md#format-2) o superior, puedes dar nombre a un color y a un aspecto, y usarlos en muchas piezas. El aspecto se cambia en un solo lugar.

```oak
architecture right format 4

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
| `color marca "#c33c00"` | da nombre a un color, `#rrggbb` o `#rgb`. Con [transparencia](style-fields.md#colores-transparentes), `#rrggbbaa` o `#rgba` |
| `style .critico […]` | un estilo con nombre; se usa con `[class: critico]`, sin el punto |
| `style node […]` | el aspecto de todas las piezas: también las tablas de er y las clases de class |
| `style edge […]` | el aspecto de todas las conexiones |
| `style shape […]` | el aspecto de todas las [formas libres](shapes-and-comments.md#formas-libres) |

- Un nombre empieza con una minúscula. Lleva solo minúsculas sin tilde, números y `-`, hasta 40 caracteres.
- `fill`, `fillTo`, `stroke`, `color`, `textColor` y `shadowColor` aceptan tus nombres y la paleta: `teal`, `green`, `amber`, `red`, `gray`, `blue`. Solo un [paquete](style-fields.md#una-paleta-con-dos-tonos) cambia la paleta.
- Estas líneas van sin indentar, antes o después de las piezas que las usan.
- Lo que dice la propia pieza gana sobre sus estilos: `payments` es blanca aunque su estilo no lo es. El orden completo está en [quién gana](style-fields.md#quién-gana-y-qué-va-en-un-estilo).

## Varios estilos, y estilos basados en otros

Hay dos formas de armar un aspecto con otros más pequeños.

**Varios en una pieza** (`format 2` o superior). Cada estilo dice una cosa, y una pieza junta los que necesita:

```oak
architecture right format 4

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

Cambia `radius` en `.tarjeta` y cambian las tres cajas. El límite son cuatro niveles, como los de aquí: uno más es un error, y [un círculo de estilos](limits.md#errores-comunes) también.

- Un estilo puede basarse en varios: `[class: [tarjeta, azul]]`.
- `style node`, `style edge` y `style shape` no pueden basarse en otro, y nada puede basarse en ellos.
- `[class: critco]`, con una letra de menos, no detiene el dibujo. El [aviso](api.md#render) dice qué nombre querías.

## Texto de una pieza

```oak
flow right format 4
a "Serif, grande" [font: serif, fontSize: 20]
b "Mono, a la izquierda" [font: mono, align: left, sub: "línea pequeña debajo"]
c "A mano, en rojo" [font: hand, textColor: red]
a -> b
b -> c
```

![Tres cajas con distintas fuentes, tamaños y colores de texto](../images/es/styles-text.svg)

`font` es `sans`, `serif`, `mono` o `hand`. La caja crece con `fontSize`. También eliges dónde va el texto: [los campos del texto](style-fields.md#texto).

## Esquinas, bordes y degradados

```oak
flow right format 4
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

Escríbelos en un estilo o en una sola pieza. Cada valor está en [esquinas y bordes](style-fields.md#esquinas-y-bordes).

## Sombra y giro

`shadow` levanta una pieza de la página, y `rotate` la gira con su texto:

```oak
flow right format 4
a "Sin el campo"
b "Ninguna" [shadow: none]
c "Suave" [shadow: soft]
d "Grande" [shadow: deep]
e "Dura" [shadow: hard]
f "Girada" [shadow: hard, rotate: -8]
a -> b
b -> c
c -> d
d -> e
e -> f
```

![Seis cajas: una sin el campo, una plana, una con sombra suave, una con sombra grande, una con sombra dura y una que se inclina a la izquierda](../images/es/styles-shadow.svg)

| `shadow` | Aspecto |
|---|---|
| `none` | plana; quita también la sombra muy pequeña que tienen casi todas las cajas |
| `soft` | pequeña |
| `deep` | grande |
| `hard` | corrida hacia un lado, con el borde nítido |

- Para elegir el color y el lugar de la sombra, haz [tu propia sombra](style-fields.md#tu-propia-sombra). Con `shadowX: 0` y `shadowY: 0` es una luz alrededor de la caja.
- `rotate` va en grados, de -360 a 360, y las flechas siguen llegando al borde. [Qué piezas los aceptan](style-fields.md#sombra-y-giro).

## Conexiones

Primero elige el `kind`. Da un aspecto completo:

```oak
architecture right format 4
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

Después cambia solo lo que necesitas: `a -> b [curved, dashed, red]`. Los campos son `route`, `line`, `weight` y `color`, y los dos [extremos de la línea](style-fields.md#los-extremos-de-una-línea). Míralos dibujados en [líneas](style-fields.md#líneas).

## Tema y fondo

El tema no está en el texto. Lo eliges al dibujar, así un mismo texto sirve en una página clara y en [una oscura](#colores-para-claro-y-oscuro):

```ts
import { render } from 'oak-format';

const text = `flow right format 4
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

`background` es `solid` o `transparent`. Para escribir el fondo en el texto, con sus colores y su dibujo, usa [`style page`](full-look.md#la-página).

Un diagrama en tu página es sólido, así que se lee sobre cualquier color. Un SVG o un canvas con el tema light es transparente: en una página oscura sus letras oscuras no se leen, así que escribe `theme: 'dark'` o `background: 'solid'`. Mira la [API](api.md#opciones).

## Reglas de color y estilo

- **Un solo color fuerte**, para lo que importa. El resto queda tranquilo: bordes grises y cajas blancas.
- **Un color tiene un solo significado** en todo el dibujo. El verde de «funciona» no es también el verde del «equipo B».
- **Nunca solo un color.** Mucha gente no distingue el rojo del verde, y una impresión en papel no tiene colores. Agrega una palabra, una línea de guiones o un borde más grueso, como en [estado por color](looks.md#estado-por-color).
- **Un estilo dice una cosa**: `.tarde`, `.equipo-a`. Junta dos en una caja, y no escribas `.equipo-a-tarde`.
- **Míralo en las dos páginas**, la clara y la oscura, antes de compartirlo.
