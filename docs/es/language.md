# El lenguaje .oak

El lenguaje `.oak` es texto plano. Una línea es una cosa. Esta página empieza con tres líneas y agrega una idea a la vez.

- [Tu primer diagrama](#tu-primer-diagrama)
- [Piezas](#piezas)
- [Conexiones](#conexiones)
- [Atributos](#atributos)
- [Indentación](#indentación)
- [Comentarios](#comentarios)
- [Comillas](#comillas)
- [Líneas sobre todo el diagrama](#líneas-sobre-todo-el-diagrama)
- [Format 2](#format-2)
- [Format 3](#format-3)
- [Format 4](#format-4)
- [Ids y palabras reservadas](#ids-y-palabras-reservadas)

## Tu primer diagrama

```oak
flow right format 4
cart "Carro"
pay "Pago"
cart -> pay
```

![Dos cajas, Carro y Pago, unidas por una flecha](../images/es/language-first.svg)

1. La **primera línea** es el tipo del diagrama. `flow` es uno de los [trece tipos](README.md#los-trece-tipos).
2. Cada línea siguiente crea una **pieza**: un id y un texto. Una pieza es cada cosa del dibujo, como una caja, una tabla o una persona.
3. `cart -> pay` une dos piezas.

Nunca dices dónde va cada cosa. El motor las ubica.

## Piezas

```oak
flow right format 4
start
check "Revisar el stock"
decision enough "¿Alcanza?"
end sold
end waiting

start -> check
check -> enough
enough -> sold : sí
enough -> waiting : no
```

![Un punto de inicio, una acción, una decisión con dos salidas y dos finales](../images/es/language-pieces.svg)

- Escribe una pieza como `id "Texto"`. El id se usa en las conexiones. La gente ve el texto.
- Una palabra antes del id da el tipo de la pieza: `decision enough "¿Alcanza?"`.
- `start` y `end` pueden ir solos. Entonces el id es la misma palabra.

Las palabras que van antes del id dependen del tipo. Cada [página de tipo](README.md#los-trece-tipos) las lista.

## Conexiones

```oak
architecture right format 4
web "Web"
api "API"
db "Base de datos"
bank "Banco"

web -> api : pedidos y pagos
api <-> db
api -> bank : cobros [risk]
```

![Cuatro cajas con una flecha con etiqueta, una flecha doble y una flecha roja](../images/es/language-connections.svg)

- `a -> b` va en un sentido. `a <-> b` va en los dos.
- El texto después de `:` es la etiqueta. No necesita comillas.
- Pon **espacios alrededor de la flecha**: `a -> b`, nunca `a->b`.
- Escribe **una conexión por línea**. Una cadena como `a -> b -> c` es un error, salvo que el archivo tenga [`format 4`](#format-4).

Los diagramas de secuencia, de clases y entidad–relación tienen más flechas. Mira sus páginas.

## Atributos

```oak
architecture right format 4
api "API de pedidos" [tech: nestjs, lines: ["3 copias", "puerto 8080"], status: exist]
db "Pedidos" [tech: postgres, box3d]
api -> db : SQL [line: dashed, color: blue]
```

![Una caja de API con ícono y dos líneas pequeñas, una caja 3D de base de datos y una flecha azul de guiones](../images/es/language-attributes.svg)

Los atributos van en `[…]` al final de la línea, separados por comas. Hay dos formas:

| Forma | Ejemplo | Significado |
|---|---|---|
| `clave: valor` | `tech: nestjs` | da un valor a un campo |
| una palabra sola | `box3d` | enciende un campo |
| una palabra sola | `[risk]`, `[dashed]`, `[pk]` | el valor del único campo que conoce esa palabra |

Si dos campos conocen la palabra, el motor te pide escribir la clave. Por ejemplo, `prop` en una pieza de arquitectura puede ser `status: prop` o `variant: prop`.

Un valor puede ser:

| Valor | Ejemplo |
|---|---|
| una palabra o un número | `right`, `2w`, `240`, `-12.5` |
| texto entre comillas | `"puerto 8080"` |
| sí o no | `true`, `false`, `on`, `off` |
| una lista | `[a, "b c"]` |
| un tiempo, en milisegundos o segundos | `800ms`, `2s` |

## Indentación

```oak
architecture right format 4
zone cloud "Nube" [kind: gcp]
  api "API"
  zone data "Datos"
    db "Base de datos" [tech: postgres]
api -> db
```

![Una zona de nube con una API y una zona interior con una base de datos](../images/es/language-indentation.svg)

Una línea con más espacios que la de arriba está **dentro** de ella. Zonas, carriles, columnas de una tabla, miembros de una clase, ramas de un mapa mental: todo funciona así.

Usa 2 o 4 espacios, pero siempre la misma cantidad. Un tabulador cuenta como 4 espacios.

## Comentarios

```oak
# Todo lo que sigue a un # es una nota para ti
flow right format 4
a "Escribir código C#"   # esta también
b "Publicarlo"
a -> b
```

![Dos cajas; las notas no se dibujan](../images/es/language-comments.svg)

Un `#` empieza un comentario solo al inicio de una palabra. Por eso `C#` no da problemas. Dentro de comillas, `#` siempre es texto, y `[fill: #e0f2fe]` es un color.

Estas notas quedan solo en el texto. Para fijar una nota en un diagrama para otras personas, mira los [comentarios de revisión](shapes-and-comments.md#comentarios-de-revisión).

## Comillas

```oak
flow right format 4
a "Di \"hola\" [hoy]"
b "Primera línea\nsegunda línea"
a -> b : "50 % #1"
```

![Textos con comillas, corchetes, un salto de línea y un signo numeral](../images/es/language-quotes.svg)

Usa comillas cuando el texto tiene uno de estos: `"`, `[`, `]`, `{`, `}`, `#`, `@`. También cuando empieza con una flecha, `-`, `*` o `:`. En un atributo, también cuando el valor tiene espacios o comas.

Dentro de las comillas, `\"` es una comilla, `\\` es una barra invertida y `\n` es una línea nueva.

Un color libre va con comillas o sin ellas: `[fill: "#e0f2fe"]` y `[fill: #e0f2fe]` son lo mismo. `#fc0` es la forma corta de `#ffcc00`.

Si no estás seguro, usa comillas. Nunca están mal alrededor de un texto.

## Líneas sobre todo el diagrama

Estas líneas van al principio, sin indentar. Todas son opcionales.

| Línea | Qué hace |
|---|---|
| `title "Pedidos"` | el título |
| `kicker "04 · Diseño"` | un texto pequeño sobre el título |
| `lead "Cómo avanza un pedido."` | una o dos frases bajo el título |
| `aspect 2.4` | el ancho dividido por el alto que quieres; corta las filas largas |
| `iconColor brand` | logos en sus propios colores; por defecto es `theme` |
| `legend off` | oculta la leyenda |
| `lang en` | el idioma de las palabras que escribe el motor, `en` o `es` |
| `set clave: valor` | cualquier campo que no tiene línea propia |

La dirección va en la primera línea: `flow right` o `flow down`. Por defecto es `right`.

El formato va también en la primera línea, después de la dirección: `flow right format 4`.

Una línea que se enciende o se apaga puede ir sola: `workdays` está encendida, `workdays off` está apagada.

Una página muestra `title`, `kicker`, `lead` y la leyenda alrededor del dibujo. **No** son parte del archivo SVG: mira los [límites](limits.md#lo-que-el-svg-no-tiene).

## Format 2

```oak animated
flow right format 4

color marca "#c33c00"
style .dinero [stroke: marca, weight: 3]
packet moneda "$" [color: marca, size: 22]

shop "Tienda"
bank "Banco" [class: dinero]
shop -> bank : paga cada día [carry: moneda]
```

![Una tienda y un banco con un borde naranja grueso; una moneda naranja viaja de la tienda al banco una y otra vez](../images/es/language-format.svg)

En tu página la moneda espera el botón de reproducir. Para que empiece de inmediato, escribe `<pre class="oak" data-animated>`. Más en [Reprodúcela](animation.md#reproduce-y-detén-una-animación).

Desde `format 2`, el lenguaje tiene una segunda parte: las cosas que defines tú. Primero les das un nombre, cada una en su línea y sin indentar. Después usas el nombre.

| Línea | Qué defines | Se usa con | Lee |
|---|---|---|---|
| `color marca "#c33c00"` | un color | `[fill: marca]` | [estilos](styles.md#tus-propios-colores-y-estilos) |
| `style .dinero [stroke: marca]` | un aspecto | `[class: dinero]` | [estilos](styles.md#tus-propios-colores-y-estilos) |
| `motion latido 500ms`, con líneas `at 50% [scale: 1.1]` debajo | una animación | `[motion: latido]`, `play latido on bank` | [escenas](scenes.md#tus-propias-animaciones) |
| `packet moneda "$"` | algo que viaja | `[carry: moneda]`, `send moneda shop -> bank` | [escenas](scenes.md#paquetes) |
| `icon caja "<svg …>"` | un ícono | `[icon: own:caja]` | [íconos](icons.md#tus-propios-íconos) |

Estas cinco líneas lo necesitan, y también:

- los [campos de estilo](style-fields.md) que van más allá de los básicos, como `radius`, `opacity` o un `weight` con número;
- los nombres de la paleta en el `fill` y el `stroke` de una pieza;
- el `color` y el `weight` de una relación de er o class;
- las [acciones](scenes.md#las-acciones-de-un-paso) dentro de un paso, como `send` y `play`, y `animate scene`.

Si lo olvidas, el error dice: «esto necesita el formato 2». Todo lo demás funciona sin él, y un archivo que no lo tiene sigue igual que siempre.

- Después de `2` viene [`3`](#format-3), que agrega datos y toques, después [`4`](#format-4), que agrega valores, plantillas, cadenas y paquetes, y después [`5`](#format-5), que agrega el aspecto de todo. [¿Qué formato escribo?](README.md#qué-formato-escribo) dice qué versión de `oak-format` pide cada uno.
- En un archivo con varias [páginas](pages.md), el formato va una sola vez, en la línea `pages`: `pages "Tienda" [format: 4]`.
- Un nombre lleva minúsculas sin tilde, números y `-`, y empieza con una letra. Un color y un paquete pueden llamarse igual.

## Format 3

```oak
architecture right format 4
cliente "Cliente"
api "API"
cliente -> api : POST /pedidos [latency: 40ms, body: pedido]
body pedido json "{ \"id\": 7 }"
on tap api
  camera api [zoom: 1.6]
```

`format 3` trae todo lo de format 2 y, además, datos y cosas que una persona puede tocar:

| Línea | Qué es | Lee |
|---|---|---|
| `dataset pedidos`, con `columns` y `row` debajo | una tabla de datos | [datos](data.md#una-tabla-de-datos) |
| `trace "GET /inicio"`, con llamadas debajo | cuánto tardan juntas las llamadas | [datos](data.md#tiempos-y-trazas) |
| `heat latencia [data: dia, on: servicio]` | cajas pintadas según un número | [datos](data.md#un-mapa-de-calor) |
| `on tap api`, con acciones debajo | qué hace un toque | [interacción](interaction.md#toca-una-pieza) |
| `scenario normal "Compra normal"`, con pasos debajo | un caso con su final esperado | [interacción](interaction.md#escenarios-varias-historias) |
| `data stock: 3 [on: base]`, dentro de un escenario | un dato del caso, en una etiqueta sobre esa caja; con `[travels: true]`, sobre los paquetes | [interacción](interaction.md#datos-que-viven-en-el-dibujo) |
| `body pedido json`, con un texto entre tres comillas | lo que lleva un mensaje | [interacción](interaction.md#cuerpos-lo-que-lleva-un-mensaje) |

También abre los tipos [sankey](types/sankey.md) y [topic](types/topic.md), y [cinco tipos de gráfico](types/chart.md#los-tipos-de-format-3).

## Format 4

```oak
architecture right format 4

value region "Chile"
template servicio [tech: nestjs, fill: "#e0f2fe", stroke: blue, radius: 12]

web "Web" [tech: react]
orders "Pedidos de {{region}}" [as: servicio]
prices "Precios de {{region}}" [as: servicio]
web -> orders -> prices
```

![Una web y dos servicios celestes de Chile, unidos por una sola cadena de flechas](../images/es/language-four.svg)

`format 4` tiene todo lo de `format 3`. Sirve para diagramas que repiten cosas, y para movimientos con nombre:

| Línea | Qué es | Lee |
|---|---|---|
| `value version "2.1"`, y luego `{{version}}` | un texto que escribes una vez | [constantes](format4.md#constantes) |
| `template servicio [tech: nestjs]`, y luego `[as: servicio]` | los campos de una caja, una vez | [plantillas](format4.md#plantillas) |
| `a -> b -> c` | varias conexiones en una línea | [cadenas](format4.md#cadenas) |
| `style .urgente [class: tarjeta]` | un estilo basado en otro | [estilos](styles.md#varios-estilos-y-estilos-basados-en-otros) |
| `transition caida 600ms`, y luego `[with: caida]` | cómo aparece y desaparece una pieza | [transiciones](transitions.md#tu-propia-transición) |
| `effect falla target`, y luego `run falla on api` | acciones con nombre | [efectos](effects.md) |
| `package acme/marca 1`, con líneas debajo | un aspecto y nombres para muchos archivos | [paquetes](packages.md) |

También agrega `blur`, `glow`, `ripple`, `shine` y el color y la figura de las chispas. Todo lo que abre cada formato está en [Todo lo que puedes hacer](everything.md).

## Format 5

`format 5` tiene todo lo de `format 4`, y viste cada pieza de los trece tipos:

| Línea | Qué es | Lee |
|---|---|---|
| `style page [fill: "#05080f", pattern: grid]` | el fondo y lo que todas las piezas toman de él | [la página](full-look.md#la-página) |
| `style zone [radius: 18]` | el aspecto de zonas, carriles, bloques y secciones | [zonas](full-look.md#zonas) |
| `[figure: hexagon, glow: 8]` | otra silueta, y luz | [la silueta y la luz](full-look.md#la-silueta-y-la-luz-de-una-pieza) |
| `[corner: 18, labelFill: "#ffffff"]` | las esquinas de una línea, y su etiqueta | [las líneas](full-look.md#las-líneas-y-sus-etiquetas) |

## Format 6

`format 6` tiene todo lo de `format 5`, y una plantilla puede decir qué hay dentro de sus cajas: `part version [at: top-right]` es un texto en su esquina, y `port sql [side: right]` es un punto donde termina una conexión, como en `pedidos.sql -> base`. Lee [Elementos](elements.md).

## Ids y palabras reservadas

- Un id lleva letras, números, `_`, `.` y `-`. Sin espacios ni tildes.
- Cada id es único en su diagrama.
- Para usar una palabra reservada como id, escribe `node` antes: `node title "Título"`.
- Con `format 2`, `color`, `style`, `motion`, `packet` e `icon` quedan reservadas al principio de una línea. En flow y architecture, escribe `node color "Color"`. Con `format 3`, también `dataset`, `body`, `scenario`, `on`, `trace` y `heat`. Con `format 4`, también `value`, `template`, `transition`, `effect` y `package`.

Ahora elige un [tipo de diagrama](README.md#los-trece-tipos), o ten abierta la [hoja de referencia](cheat-sheet.md). El mapa completo está en [Todo lo que puedes hacer](everything.md).
