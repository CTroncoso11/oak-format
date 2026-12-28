# Paquetes

Un paquete es un grupo de colores, estilos, valores, plantillas, movimientos e íconos con un nombre y una versión. Es la forma de llevar el mismo aspecto a muchos diagramas, y a otras personas.

- [Usa un paquete](#usa-un-paquete)
- [Haz tu propio paquete](#haz-tu-propio-paquete)
- [El archivo `.oakpack`](#el-archivo-oakpack)
- [Versiones](#versiones)
- [Cambia una cosa en un archivo](#cambia-una-cosa-en-un-archivo)
- [Dos paquetes juntos](#dos-paquetes-juntos)
- [Compártelo con la comunidad](#compártelo-con-la-comunidad)
- [Quién gana](#quién-gana)
- [Límites y trampas](#límites-y-trampas)

## Usa un paquete

Pega su bloque debajo de la primera línea del diagrama. Necesita `format 4`. Después usa sus nombres como si fueran del archivo:

```oak
architecture right format 4

package acme/marca 1 [title: "Acme", author: "Acme", license: "MIT"]
  palette blue "#e8f1fc" "#17335f"
  color marca "#c65a1e"
  color linea "#6b7785"
  value version "2.1"
  style node [fill: blue, stroke: linea, radius: 10, shadow: soft]
  style .critico [stroke: marca, weight: 3]
  style edge [color: linea, weight: 1.8]
  template servicio [tech: nestjs, class: critico]

web "Web" [tech: react]
api "Pedidos {{version}}" [as: servicio]
bank "Pagos {{version}}" [as: servicio, tech: go]
db "Datos" [tech: postgres]

web -> api : llama
api -> bank : cobra
api -> db : guarda
```

![Una app web, dos servicios con borde naranja y la versión 2.1 en sus títulos, y una base de datos; todos celestes](../images/es/packages-use.svg)

Las cajas no dicen ningún color. `style node` y `style edge` visten todo, `[as: servicio]` da la tecnología y el borde naranja, y `{{version}}` escribe el número.

El archivo tiene **su propia copia** del paquete. Por eso se dibuja igual sin red, hoy y en cinco años, y nadie puede cambiar tu diagrama desde afuera.

## Haz tu propio paquete

1. Haz un diagrama que se vea como quieres. [Aspectos para copiar](looks.md) es un buen comienzo.
2. Pon sus líneas `color`, `style`, `value`, `template`… debajo de una línea `package`, con dos espacios más.
3. Revisa que las cajas digan solo nombres, como `[class: critico]` o `[as: servicio]`, y ningún color.
4. Míralo con el tema claro y con el oscuro.

La primera línea es `package dueño/nombre versión [campos]`:

| Parte | Qué es |
|---|---|
| `dueño/nombre` | quién lo hace, y qué es. Cada parte tiene de 2 a 40 minúsculas sin tilde, números o `-`, y empieza con una letra |
| `versión` | un número entero, de 1 a 9999 |
| `title`, `author` | textos para las personas |
| `license` | qué pueden hacer otros con él: [una de seis](#compártelo-con-la-comunidad) |
| `hash` | la huella del contenido. La escribe un programa, no tú |

Estas líneas pueden ir adentro, escritas igual que en un archivo:

| Línea | Qué da | Más en |
|---|---|---|
| `palette teal "#d7eef2" "#0e3b45"` | un nombre de la paleta con un tono claro y uno oscuro. Solo un paquete la tiene | [Una paleta con dos tonos](style-fields.md#una-paleta-con-dos-tonos) |
| `color`, `style` | colores y aspectos | [Estilos](styles.md#tus-propios-colores-y-estilos) |
| `value`, `template` | textos y cajas con nombre | [Formato 4](format4.md) |
| `icon` | tus propios dibujos | [Íconos](icons.md#tus-propios-íconos) |
| `motion`, `packet` | animaciones y lo que viaja | [Escenas](scenes.md) |
| `transition`, `effect` | cómo aparecen las cosas, y grupos de acciones | [Transiciones](transitions.md), [Efectos](effects.md) |

Un buen paquete es pequeño y trata de una sola cosa: un aspecto, un juego de íconos, los servicios de una empresa. Pon nombres que digan qué **es** algo, como `.critico` o `.externo`, y no cómo se ve, como `.naranja`. En la próxima versión el naranja puede ser azul.

## El archivo `.oakpack`

Un `.oakpack` es el texto de un paquete y nada más. Tiene las mismas líneas que pegas en un archivo:

```text
package acme/marca 1 [title: "Acme", author: "Acme", license: "MIT"]
  palette blue "#e8f1fc" "#17335f"
  color marca "#c65a1e"
  style .critico [stroke: marca, weight: 3]
  template servicio [tech: nestjs, class: critico]
```

Es un archivo de texto, así que puedes guardarlo con tu código, mandarlo por correo o comparar dos versiones. Pesa hasta 256 KB.

Para ponerlo en un diagrama, copia su texto debajo de la primera línea. En el [editor de Oak](https://editor.openarchkit.dev/), abre los estilos, después **Paquetes**, y elige **Desde un archivo .oakpack**. Ahí mismo, **Guardar como paquete** hace uno con los estilos de tu diagrama: marcas qué va adentro, y él agrega lo que esas cosas necesitan.

Un segundo paquete en el archivo, una línea que no es de un paquete, un mal nombre o una mala licencia se rechazan, con la línea del problema.

## Versiones

Una versión es un número que sube. Los nombres son la promesa: mientras sigan ahí, un diagrama toma la versión nueva sin cambiar sus cajas.

Este diagrama tiene la versión 1:

```oak
architecture right format 4

package acme/marca 1 [title: "Acme"]
  color marca "#3b78c9"
  style node [stroke: marca, radius: 0]
  style .critico [fill: "#e8f1fc", weight: 3]
  style edge [color: marca]

web "Web" [tech: react]
api "Pedidos" [tech: nestjs, class: critico]
db "Datos" [tech: postgres]
web -> api -> db
```

![Tres cajas con bordes azules y esquinas rectas](../images/es/packages-version-1.svg)

Y este es el mismo con el bloque de la versión 2. Las últimas cuatro líneas son iguales:

```oak
architecture right format 4

package acme/marca 2 [title: "Acme"]
  color marca "#c65a1e"
  style node [stroke: marca, radius: 14, shadow: soft]
  style .critico [fill: "#fff1e8", weight: 3]
  style .externo [line: dashed]
  style edge [color: marca, weight: 2]

web "Web" [tech: react]
api "Pedidos" [tech: nestjs, class: critico]
db "Datos" [tech: postgres]
web -> api -> db
```

![Las mismas tres cajas con bordes naranjas, esquinas redondas y una sombra](../images/es/packages-version-2.svg)

- **Nada cambia solo.** La copia de cada diagrama se queda en su versión hasta que pongas otro bloque en su lugar. El editor te avisa que hay una versión nueva, y muestra lo que trae, lo que quita y lo que cambia antes de que actualices.
- En una versión nueva puedes cambiar cómo se ve un nombre y agregar nombres. Si quitas un nombre, los diagramas que lo usan pierden ese aspecto, con un aviso.
- El `hash` dice si alguien cambió la copia a mano. En ese caso hay un aviso, y el dibujo sigue. Si quieres cambiar un paquete a mano, quita el `hash` y ponle un nombre tuyo.

## Cambia una cosa en un archivo

No toques el bloque. Lo que escribe el archivo gana sobre el paquete, así que escribe la diferencia debajo:

```oak
architecture right format 4

package acme/marca 1 [title: "Acme"]
  color marca "#3b78c9"
  style node [stroke: marca, radius: 10]
  style .critico [fill: "#e8f1fc", weight: 3]
  template servicio [tech: nestjs, class: critico]
  style edge [color: marca]

style .urgente [class: marca.critico, fill: "#fbe0e3", stroke: "#c9485a"]

web "Web" [tech: react]
api "Pedidos" [as: servicio]
bank "Pagos" [tech: go, class: urgente]
web -> api -> bank
```

![Una app web azul, un servicio azul con borde grueso, y un servicio rojo con el mismo borde grueso](../images/es/packages-change.svg)

`.urgente` es de este archivo y se basa en `.critico` del paquete. Si una versión nueva hace más grueso el borde crítico, el urgente también lo recibe.

`marca.critico` es el nombre completo: la última parte del nombre del paquete, un punto, y el nombre. Un simple `critico` alcanza cuando nadie más lo tiene.

## Dos paquetes juntos

Uno da el aspecto y otro da las piezas. Un archivo puede llevar hasta cinco:

```oak
architecture right format 4

package acme/aspecto 3 [title: "Aspecto de Acme"]
  color linea "#6b7785"
  color menta "#3f8f3a"
  style node [fill: "#ffffff", stroke: linea, radius: 14, shadow: soft]
  style .bien [fill: "#e4f3e9", stroke: menta, weight: 2.4]
  style edge [color: menta, weight: 2]

package acme/piezas 1 [title: "Piezas de Acme"]
  icon camion "<svg viewBox='0 0 24 24'><path d='M2 6h12v10H2zM14 10h4l4 3v3h-8z' fill='none' stroke='currentColor' stroke-width='2' stroke-linejoin='round'/><circle cx='7' cy='17.5' r='2' fill='currentColor'/><circle cx='17' cy='17.5' r='2' fill='currentColor'/></svg>"
  template furgon [icon: own:camion, stereotype: "despacho"]
  template tienda [tech: react, stereotype: "tienda web"]

shop "Flores" [as: tienda]
north "Norte" [as: furgon, class: bien]
south "Sur" [as: furgon]
shop -> north : en 20 minutos
shop -> south : mañana
```

![Una tienda web con dos flechas hacia dos furgones con el dibujo de un camión; el que está cerca es verde](../images/es/packages-two.svg)

- El orden de los bloques cuenta: si los dos visten todas las cajas con `style node`, ganan los campos del **último**.
- Si los dos tienen un `.bien`, escribe `aspecto.bien` o `piezas.bien` para elegir. Un simple `bien` es el del último paquete.
- El nombre completo sirve en `class`, `as`, `with`, `run`, `play`, los colores, los paquetes que viajan, los valores y los íconos: `[icon: own:piezas.camion]`.
- Dos paquetes con la misma última parte, `acme/aspecto` y `otro/aspecto`, comparten el nombre corto `aspecto`, y llega al último que tenga el nombre.

## Compártelo con la comunidad

El editor de Oak tiene una comunidad de paquetes en [editor.openarchkit.dev/#/p](https://editor.openarchkit.dev/#/p). Un invitado puede mirar, probar un paquete en un diagrama sin guardarlo, y descargarlo. Para publicar, para guardar favoritos y para usar los niveles hace falta una cuenta.

Al publicar, eliges quién lo ve. Lo puedes cambiar después:

| Nivel | Quién lo ve | Úsalo para |
|---|---|---|
| Privado | solo tú | un paquete que todavía estás haciendo |
| Mi equipo | la gente de un espacio | el aspecto de una empresa |
| Con enlace | quien tenga la dirección; no sale en la búsqueda | un cliente, una clase |
| Comunidad | todos, también en la búsqueda | lo que les sirve a otros |

Cada paquete tiene su página, `#/p/dueño/nombre`, y cada versión tiene la suya: `#/p/dueño/nombre/2`.

- **El nombre del dueño** se elige una vez y es la primera parte de todos tus paquetes.
- **El número de la versión** lo pone el editor: el que sigue. Una versión publicada no cambia nunca. Para corregir algo, publica otra.
- **Si borras un paquete**, se van su página y sus versiones, y su nombre no se puede volver a usar. Las copias que están en diagramas siguen ahí.
- La licencia dice qué pueden hacer otros:

| `license` | Otros pueden |
|---|---|
| `CC0-1.0` | hacer lo que quieran, sin nombrarte |
| `CC-BY-4.0` | hacer lo que quieran, si te nombran |
| `CC-BY-SA-4.0` | lo mismo, si comparten su versión también con esta licencia |
| `MIT`, `Apache-2.0` | hacer lo que quieran, si conservan el texto de la licencia |
| `all-rights-reserved` | usarlo tal como está; la comunidad no les deja hacer su propia versión |

Esta tabla es una guía corta y no un consejo legal. Un paquete tiene solo datos y nunca código, y sus íconos pasan por el mismo limpiador que [un ícono de un archivo](icons.md#tus-propios-íconos).

## Quién gana

Cuando dos cosas dan el mismo campo de la misma pieza, se ve la más fuerte. De débil a fuerte:

1. El tema, el `kind` y el `status`.
2. `style node`, `style edge` y `style shape`: primero los de los paquetes, en el orden del archivo, y después los del archivo.
3. Los estilos de `class`, en el mismo orden: primero los paquetes, y al final el archivo.
4. La plantilla de la caja.
5. Lo que la caja escribe por su cuenta.

```oak
architecture right format 4

value version "2.0"
style .critico [stroke: "#1f8a80", line: dashed]
template servicio [fill: "#e0f2fe"]

package acme/marca 1
  style .critico [stroke: "#c65a1e", weight: 4]
  value version "1.0"
  template servicio [tech: nestjs, fill: "#fff1e8"]

mine "Pedidos {{version}}" [as: servicio, icon: api, stereotype: "todo del archivo"]
theirs "Pagos {{marca.version}}" [as: marca.servicio, class: marca.critico, stereotype: "los nombres del paquete"]
db "Datos" [tech: postgres, class: critico, stroke: "#8a63c9"]
mine -> theirs
mine -> db
```

![Una caja celeste con la versión 2.0; una naranja pálida con borde grueso y la versión 1.0; y una base de datos con borde morado de guiones](../images/es/packages-who-wins.svg)

- `version`, `.critico` y `servicio` están en el archivo y en el paquete. El nombre simple es siempre el del archivo, y `marca.` llega al otro.
- Con el mismo nombre, uno toma **entero** el lugar del otro: la primera caja no tiene el ícono de NestJS, porque el `servicio` del archivo no lo dice. Para agregar algo al del paquete, basa el tuyo en él, como [más arriba](#cambia-una-cosa-en-un-archivo).
- La base de datos toma los guiones del estilo del archivo, y su propio `stroke` gana sobre el verde.
- El `class` de una plantilla se junta con el `class` de la caja. No lo reemplaza.
- Los nombres de adentro de un paquete se buscan igual. Si el `servicio` del paquete dijera `class: critico`, esa caja tomaría el `.critico` del archivo. Así un archivo puede cambiar un aspecto de un paquete, y todo lo que el paquete hace con él lo sigue.

## Límites y trampas

| Cosa | Límite |
|---|---|
| paquetes en un archivo | 5 |
| todos ellos juntos | 256 KB |
| un `.oakpack` | 256 KB |
| versiones de un paquete en la comunidad | 100 |

- Un paquete sin líneas da un aviso, y también un tono de la `palette` donde el texto tiene un contraste menor que 4.5. El dibujo sigue.
- Un `dataset`, un `body` y los pasos de un `animate` no van en un paquete: son del diagrama.
- En un archivo con [varias páginas](pages.md), escribe los paquetes antes de la primera `page`, y todas las páginas los tienen.
- Un programa también puede leer y escribir paquetes: el bloque es parte de lo que da [`parse`](api.md), en `packages`.
