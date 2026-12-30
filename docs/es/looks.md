# Aspectos para copiar

Once aspectos terminados. Toma uno, cambia las cajas y deja las líneas de arriba.

- [Qué aspecto elegir](#qué-aspecto-elegir)
- [Corporativo](#corporativo)
- [Plano técnico](#plano-técnico)
- [Pastel suave](#pastel-suave)
- [Noche oscura](#noche-oscura)
- [Boceto a mano](#boceto-a-mano)
- [Mínimo, para papel](#mínimo-para-papel)
- [Estado por color](#estado-por-color)
- [El camino crítico](#el-camino-crítico)
- [Hoy y mañana](#hoy-y-mañana)
- [Vidrio](#vidrio)
- [Tablas por tema](#tablas-por-tema)
- [Pon un aspecto en un paquete](#pon-un-aspecto-en-un-paquete)

Todos están hechos igual. Primero van las líneas `color` y `style`, y después el diagrama, donde las cajas solo dicen un `class`. Así puedes llevar la primera parte a otro diagrama sin cambiarla, o [ponerla en un paquete](#pon-un-aspecto-en-un-paquete). Lo que hace cada campo está en [Estilos y colores](styles.md).

Todos dicen `format 4`, por las [cadenas, plantillas y estilos basados en otros](format4.md) que usan algunos. `iconColor brand` da a cada logo sus propios colores, y no es parte del aspecto: quítalo si quieres todos los íconos de un solo color.

## Qué aspecto elegir

Las mismas tres cajas en cada aspecto, así comparas solo el aspecto. Toca un dibujo para ir a su código.

| Se ve así | Su nombre | Úsalo para… |
|---|---|---|
| [![Aspecto corporativo: una caja azul marino, cajas blancas y una flecha azul gruesa](../images/es/thumb-look-corporate.svg)](#corporativo) | [Corporativo](#corporativo) | mostrar un sistema a gente de afuera: un informe, la página de un producto |
| [![Aspecto de plano técnico: esquinas rectas, letras de un solo ancho y guiones para lo que no está construido](../images/es/thumb-look-blueprint.svg)](#plano-técnico) | [Plano técnico](#plano-técnico) | mostrar lo que está hecho y lo que no |
| [![Aspecto pastel: cajas muy redondas en lila, verde y miel](../images/es/thumb-look-pastel.svg)](#pastel-suave) | [Pastel suave](#pastel-suave) | explicar algo a gente sin un trabajo técnico |
| [![Aspecto nocturno: cajas oscuras con luz turquesa y coral en una página negra](../images/es/thumb-look-night.svg)](#noche-oscura) | [Noche oscura](#noche-oscura) | ponerlo en una página oscura o en una pantalla de pared |
| [![Aspecto a mano: tarjetas de papel un poco giradas, con letras a mano](../images/es/thumb-look-sketch.svg)](#boceto-a-mano) | [Boceto a mano](#boceto-a-mano) | pedir opiniones sobre una idea |
| [![Aspecto mínimo: líneas negras sobre blanco, gruesas en el camino principal](../images/es/thumb-look-minimal.svg)](#mínimo-para-papel) | [Mínimo](#mínimo-para-papel) | imprimirlo |
| [![Aspecto de estado: una caja verde, una ámbar y una roja, cada una con su palabra](../images/es/thumb-look-status.svg)](#estado-por-color) | [Estado por color](#estado-por-color) | decir cómo están las cosas ahora |
| [![Aspecto de camino crítico: dos cajas naranjas unidas por una línea naranja gruesa, y el resto en gris](../images/es/thumb-look-path.svg)](#el-camino-crítico) | [El camino crítico](#el-camino-crítico) | que la gente mire una sola cosa |
| [![Aspecto de hoy y mañana: la caja vieja en guiones grises y la nueva en verde](../images/es/thumb-look-before-after.svg)](#hoy-y-mañana) | [Hoy y mañana](#hoy-y-mañana) | pedir un cambio |
| [![Aspecto de vidrio: cajas transparentes sobre un degradado de violeta a verde azulado](../images/es/thumb-look-glass.svg)](#vidrio) | [Vidrio](#vidrio) | hacer una portada, o el primer dibujo de una página |
| [![Aspecto de tablas: cada tabla tiene el encabezado del color de su tema](../images/es/thumb-look-tables.svg)](#tablas-por-tema) | [Tablas por tema](#tablas-por-tema) | mostrar una base de datos con muchas tablas |

Estos aspectos tienen colores propios, así que se dibujan igual en una página clara y en una oscura. Solo cambian el papel, las zonas, las filas de una tabla y los nombres de las flechas. El que está hecho para papel oscuro es Noche oscura. Cualquier otro puede tener [dos tonos, en un paquete](#pon-un-aspecto-en-un-paquete).

## Corporativo

Úsalo en un informe o en la página de un producto: cajas blancas, un color fuerte para lo que importa, y flechas gruesas solo en el camino principal.

```oak
architecture right format 4
iconColor brand

color oscuro "#1f3a5f"
color fuerte "#2f7ac9"
color palido "#e8f1fc"
color linea "#7b8794"
color quieto "#f3f4f6"
color papel "#ffffff"

style node [fill: papel, stroke: linea, radius: 8, shadow: soft, textColor: oscuro]
style .principal [fill: oscuro, stroke: oscuro, textColor: papel]
style .datos [fill: palido, stroke: fuerte]
style .externo [fill: quieto, line: dashed, shadow: none]
style edge [color: linea, weight: 1.6]
style .clave [color: fuerte, weight: 2.8]

shop "Tienda web" [tech: react]
orders "Pedidos" [tech: nestjs, class: principal]
bank "Banco" [icon: payment, stereotype: "afuera", class: externo]
zone data "Datos" [kind: boundary]
  db "Base de pedidos" [tech: postgres, class: datos]
  cache "Precios" [tech: redis, class: datos]

shop -> orders : pedido [class: clave]
orders -> bank : cobro [class: clave]
orders -> db : guarda
orders -> cache : lee
```

![Una tienda web blanca unida por flechas azules gruesas a un servicio de pedidos azul marino y al banco, con dos bases celestes dentro de una línea gris de guiones](../images/es/looks-corporate.svg)

**Para usarlo con tu marca**, cambia las seis líneas `color`. Ninguna otra línea tiene un color. `oscuro` es el texto y la caja principal, `fuerte` es el camino principal, `palido` es un `fuerte` muy claro, y `linea` y `quieto` son grises.

Tres partes conservan los colores de Oak, porque ningún campo los cambia:

- **El texto de una flecha** tiene el color del tema. Si no queda bien junto a tu marca, quita el texto, o escríbelo con una [forma libre](shapes-and-comments.md#formas-libres) `text`.
- **El encabezado de una zona** es color arena. Con `[kind: boundary]`, como aquí, la zona es solo una línea gris de guiones.
- **El fondo de un ícono de Oak**, como `payment`, es color durazno. [Un ícono tuyo](icons.md#tus-propios-íconos) no tiene fondo y conserva sus colores.

## Plano técnico

Úsalo para algo que se está construyendo: redes, instalaciones, un sistema por etapas. Esquinas rectas, letras de un solo ancho, y guiones para lo que todavía no está.

```oak
architecture right format 4
iconColor brand

color linea "#3b74e0"
color cian "#0e8f97"
style node [fill: "#eef4ff", stroke: linea, radius: 0, font: mono, shadow: none, weight: 1.4]
style .listo [fill: "#d2f1f0", stroke: cian, weight: 2.4]
style .borrador [fill: "#ffffff", line: dashed]
style edge [color: linea, weight: 1.6]
style .despues [line: dashed]

lb "LB-01" [tech: aws.alb, class: listo]
zone za "Zona A" [note: "construida"]
  web1 "WEB-A" [tech: aws.ecs, class: listo]
  db1 "DB-A" [tech: aws.rds, class: listo]
zone zb "Zona B" [note: "etapa 2"]
  web2 "WEB-B" [tech: aws.ecs, class: borrador]
  db2 "DB-B" [tech: aws.rds, class: borrador]

lb -> web1 : 8080
lb -> web2 : 8080 [class: despues]
web1 -> db1 : 5432
web2 -> db2 : 5432 [class: despues]
```

![Un balanceador y dos zonas; las cajas de la primera son verde azulado con borde grueso, y las de la segunda son blancas con guiones azules](../images/es/looks-blueprint.svg)

Los guiones de `.borrador` y `.despues` dicen lo mismo en blanco y negro, así que el plano se puede imprimir.

## Pastel suave

Úsalo para gente que no trabaja con sistemas: una página de ayuda, un registro, una clase. Esquinas muy redondas, sin sombras, y un color suave para cada tipo de paso.

```oak
flow right format 4

color tinta "#4a4458"
color lila "#a78bda"
color rosa "#d9718c"
color menta "#4fa67c"
color miel "#c98f2b"
style node [fill: "#f4effc", stroke: lila, radius: 24, textColor: tinta, shadow: none, weight: 1.8]
style .pregunta [fill: "#fdeef2", stroke: rosa]
style .listo [fill: "#e6f6ee", stroke: menta]
style .espera [fill: "#fdf3dd", stroke: miel]
style edge [color: "#9a93a8", weight: 2]

form "Llenar el formulario" [sub: "nombre y correo"]
mail "Enviar el código" [class: espera, sub: "vale 10 minutos"]
decision ok "¿El código es correcto?" [class: pregunta]
ready "Abrir la cuenta" [class: listo, sub: "con un mes gratis"]
help "Hablar con alguien" [class: espera, sub: "después de 3 intentos"]

form -> mail -> ok
ok -> ready : sí [exit: top, enter: left]
ok -> help : no [exit: bottom, enter: left]
```

![Cinco pasos con esquinas muy redondas: lila para el formulario, miel para lo que espera, una pregunta rosada y un final verde](../images/es/looks-pastel.svg)

`exit: top` y `exit: bottom` hacen que las dos respuestas salgan de las puntas de la pregunta. Un rombo sirve para dos o tres flechas.

## Noche oscura

Úsalo en una página oscura, en una pantalla en la pared o en una charla con la sala a oscuras. La luz alrededor de cada caja es una sombra con color y sin moverse: `shadowX` y `shadowY` son 0.

**Necesita el tema oscuro, y el tema no va en el texto.** Lo pones donde dibujas:

- en código, `render(texto, { theme: 'dark' })`, y lo mismo en `mount`;
- en una página, `<oak-diagram theme="dark">` o `<pre class="oak" data-theme="dark">`;
- en el editor, elige `Oscuro` en `Tema` cuando exportas. El lienzo del editor siempre tiene papel claro.

```oak theme=dark
architecture right format 4
iconColor brand

color noche "#171a2b"
color neon "#38d6d0"
color violeta "#a58bff"
color coral "#ff7a90"
style node [fill: noche, stroke: neon, radius: 12, textColor: "#e8ecff", shadowColor: neon, shadowX: 0, shadowY: 0, shadowBlur: 16, shadowOpacity: 0.55]
style .cola [stroke: violeta, shadowColor: violeta]
style .alerta [fill: "#2d1522", stroke: coral, shadowColor: coral]
style edge [color: "#7f8bb3", weight: 1.8]
style .vivo [color: neon, weight: 2.6]

cams "Cámaras" [icon: monitor, stereotype: "son 24"]
queue "Imágenes" [tech: kafka, class: cola]
detect "Detector" [tech: python]
store "Video" [tech: aws.s3, class: cola]
alarm "Alarma" [icon: bell, stereotype: "al guardia", class: alerta]
screen "Pantalla" [icon: dashboard, stereotype: "en la entrada"]

cams -> queue [class: vivo]
queue -> detect [class: vivo]
queue -> store
detect -> alarm [class: vivo]
detect -> screen
```

![Cajas azul oscuro con luz turquesa, violeta y coral alrededor, y una línea brillante desde las cámaras hasta la alarma](../images/es/looks-night.svg)

Los nombres de las conexiones toman el color del tema y no uno tuyo, así que aquí el camino lo cuenta la línea gruesa.

## Boceto a mano

Úsalo para una idea que todavía puede cambiar. La gente opina con más libertad de algo que parece papel. Bastan un pequeño giro en cada caja, letras a mano y una sombra dura.

```oak
architecture right format 4

color lapiz "#4b4b52"
style node [fill: "#fffdf5", stroke: lapiz, font: hand, fontSize: 17, radius: 14, shadow: hard, shadowColor: "#d8d2c2", weight: 1.8, textColor: "#33333a"]
style .estrella [fill: "#fff0a8"]
style .quizas [fill: "#ffffff", line: dashed, shadow: none]
style edge [color: lapiz, weight: 1.8, route: curved]
style .despues [line: dashed]
template tarjeta [w: 190]

idea "Pedir mesa" [as: tarjeta, icon: user, stereotype: "hoy, 4 personas", class: estrella, rotate: -3]
app "Una app corta" [as: tarjeta, icon: mobile, stereotype: "sin cuenta", rotate: 2]
rest "El restaurante" [as: tarjeta, icon: store, stereotype: "dice sí o no", rotate: -2]
pay "¿Pagar antes?" [as: tarjeta, icon: payment, stereotype: "hay que preguntar", class: quizas, rotate: 3]

idea -> app : un toque
app -> rest : pregunta
app -> pay : quizás [class: despues]
```

![Cuatro tarjetas de papel, un poco giradas y con letras a mano; la primera es amarilla y la última tiene borde de guiones](../images/es/looks-sketch.svg)

`rotate` se escribe en cada caja: un estilo lo acepta solo con [`format 5`](full-look.md), y todas las cajas con el mismo giro se verían mal.

## Mínimo, para papel

Úsalo en un libro, un contrato o lo que salga de una impresora en blanco y negro. No hay colores: las líneas gruesas son el camino principal, y los puntos son la excepción.

```oak
flow right format 4

color negro "#111111"
style node [fill: "#ffffff", stroke: negro, textColor: negro, radius: 0, shadow: none, weight: 1, font: serif]
style .principal [weight: 2.8]
style .opcion [dash: [2, 3]]
style edge [color: negro, weight: 1]
style .camino [weight: 2.8]

ask "Pedir los días" [class: principal]
decision boss "¿Está de acuerdo la jefatura?" [class: principal]
hr "Anotarlo en el calendario" [class: principal]
change "Elegir otros días" [class: opcion]

ask -> boss [class: camino]
boss -> hr : sí [class: camino, exit: top, enter: left]
boss -> change : no [exit: bottom, enter: left]
```

![Líneas negras sobre blanco: gruesas en el camino del sí, finas y con una caja de puntos en el camino del no](../images/es/looks-minimal.svg)

Con `theme: 'print'` cualquier diagrama sale en grises, pero sus líneas quedan finas. Este aspecto usa los dos grosores que eliges, también en una página normal.

## Estado por color

Úsalo en una página de servicios, o en un mensaje durante un incidente. Primero va la palabra y el color ayuda: cada caja dice su estado también con letras.

```oak
architecture right format 4
iconColor brand

style .estado [radius: 10, weight: 2, shadow: none]
style .bien [class: estado, fill: "#e4f3e9", stroke: "#2f7d46"]
style .lento [class: estado, fill: "#fdf0cf", stroke: "#a87200"]
style .caido [class: estado, fill: "#fbe0e3", stroke: "#b23a48", weight: 4]
style .apagado [class: estado, fill: "#f1f2f3", stroke: "#8a9096", line: dashed]
style edge [color: "#6b7785", weight: 1.6]
style .corte [color: "#b23a48", line: dashed, weight: 2.8]

web "Web" [tech: react, class: bien, stereotype: "BIEN, 120 ms"]
api "Pedidos" [tech: nestjs, class: lento, stereotype: "LENTO, 2.4 s"]
db "Datos" [tech: postgres, class: bien, stereotype: "BIEN, 8 ms"]
bank "Banco" [icon: payment, class: caido, stereotype: "CAÍDO desde 10:42"]
mail "Correo" [icon: mail, class: apagado, stereotype: "APAGADO a mano"]

web -> api
api -> db
api -> bank : no responde [class: corte]
api -> mail
```

![Cinco servicios: dos verdes, uno ámbar que va lento, uno rojo de borde grueso que está caído, y uno gris de guiones que está apagado](../images/es/looks-status.svg)

Los cuatro estados se basan en `.estado`: la forma se escribe una vez, y cada estado solo dice sus colores. En una escena, [`set`](scenes.md#las-acciones-de-un-paso) cambia los colores de una caja cuando cambia su estado.

## El camino crítico

Úsalo cuando un camino del diagrama es el importante: lo que atrasa la fecha, lo que hace un cliente, por dónde va el dinero. El truco es bajar el resto, no gritar más.

```oak
flow right format 4

color fuego "#c65a1e"
style node [fill: "#ffffff", stroke: "#b8bec6", radius: 8, shadow: none, textColor: "#5f6773"]
style edge [color: "#b8bec6", weight: 1.4]
style .critico [fill: "#fff1e8", stroke: fuego, weight: 2.6, textColor: "#431407", shadow: soft]
style .camino [color: fuego, weight: 3.4]

plan "Planos" [class: critico, sub: "4 días"]
walls "Muros" [class: critico, sub: "12 días"]
roof "Techo" [class: critico, sub: "6 días"]
paint "Pintura" [class: critico, sub: "5 días"]
keys "Entregar las llaves" [class: critico, sub: "día 27"]
permits "Permisos" [sub: "2 días"]
garden "Jardín" [sub: "3 días"]

plan -> walls -> roof -> paint -> keys [class: camino]
plan -> permits -> roof
plan -> garden -> keys
```

![El plan de una casa: cinco pasos naranjas unidos por una línea naranja gruesa, y dos pasos grises que quedan atrás](../images/es/looks-path.svg)

Todo el camino es una sola línea del texto, porque una [cadena](format4.md#cadenas) da su `class` a todas sus flechas. Para tareas con fechas, usa [gantt](types/gantt.md).

## Hoy y mañana

Úsalo para pedir un cambio: lo que desaparece y lo que aparece, en un solo dibujo, con el mismo comienzo y el mismo final. Guiones grises para lo viejo y verde para lo nuevo.

```oak
architecture right format 4
iconColor brand

style node [radius: 10, shadow: none, weight: 1.6]
style .igual [fill: "#ffffff", stroke: "#475569"]
style .viejo [fill: "#f3f4f6", stroke: "#8b93a0", line: dashed, textColor: "#5b6470"]
style .nuevo [fill: "#e6f6ee", stroke: "#2f8a55", shadow: soft, weight: 2.4]
style .sale [color: "#8b93a0", line: dashed]
style .entra [color: "#2f8a55", weight: 2.8]

shop "Tiendas" [icon: store, stereotype: "son 40", class: igual]
zone before "Hoy"
  ftp "Archivo diario" [tech: sftp, class: viejo]
  job "Proceso nocturno" [tech: java, class: viejo]
zone after "Desde marzo"
  topic "Ventas" [tech: kafka, class: nuevo]
  svc "Servicio de stock" [tech: go, class: nuevo]
db "Stock" [tech: postgres, class: igual]

shop -> ftp -> job [class: sale]
job -> db : 8 horas [class: sale]
shop -> topic -> svc [class: entra]
svc -> db : 2 segundos [class: entra]
```

![Las tiendas y el stock unidos por dos caminos: arriba, uno gris de guiones que tarda 8 horas; abajo, uno verde y grueso que tarda 2 segundos](../images/es/looks-before-after.svg)

Escribe en los dos caminos el número que cambia, aquí el tiempo. Para que desaparezca el camino viejo y aparezca el nuevo, mira [Transiciones](transitions.md).

## Vidrio

Úsalo para una portada o para el primer dibujo de una página. Las cajas son blancas con transparencia y con dos tonos, sobre una caja grande con un degradado fuerte.

```oak
architecture right format 4
iconColor brand

color vidrio "#ffffff66"
color fino "#ffffff26"
color canto "#ffffffd9"
style node [fill: vidrio, fillTo: fino, stroke: canto, radius: 16, shadow: deep, textColor: "#ffffff"]
style .escena [fill: "#5b3df0", fillTo: "#0f7f90", fillAngle: 25, stroke: "#5b3df000", radius: 28, shadow: none]
style .estrella [fill: "#ffffffe6", fillTo: "#ffffffb3", textColor: "#2a1c73"]
style shape [color: "#ffffff", weight: 2, headSize: 0.9]

stage "Notas de voz" [w: 680, h: 250, z: -1, class: escena] @ 0,0
phone "Teléfono" [icon: mobile, stereotype: "tú hablas", w: 150] @ 40,105
voice "Asistente" [tech: ai, class: estrella, w: 160] @ 260,105
notes "Notas" [icon: file, stereotype: "el texto", w: 150] @ 490,55
tasks "Tareas" [icon: check, stereotype: "con fecha", w: 150] @ 490,155

shape a1 arrow [from: phone, to: voice] @ 190,130 -> 260,130
shape a2 arrow [from: voice, to: notes, route: curved] @ 420,130 -> 490,80
shape a3 arrow [from: voice, to: tasks, route: curved] @ 420,130 -> 490,180
```

![Cuatro cajas de vidrio con flechas blancas sobre una caja grande que va del violeta al verde azulado](../images/es/looks-glass.svg)

- Las conexiones van debajo de todas las cajas, así que la caja grande las taparía. Por eso aquí las flechas son [flechas libres](shapes-and-comments.md#formas-libres), que van encima.
- Las cajas tienen el lugar escrito a mano, porque la grande debe quedar detrás.
- `textColor` es necesario: una caja con transparencia elige su texto para una página blanca, y aquí está sobre violeta.

## Tablas por tema

Úsalo cuando una base de datos tiene muchas tablas y la gente pregunta «¿de qué parte es esta?». Cada tema tiene un color, y solo lo lleva la parte de arriba de la tabla.

```oak
er right format 4

color gente "#7a4fb0"
color ventas "#2563a8"
color bodega "#23805a"
style node [radius: 8, shadow: soft]
style .gente [fill: gente, stroke: gente]
style .ventas [fill: ventas, stroke: ventas]
style .bodega [fill: bodega, stroke: bodega]
style edge [color: "#6b7785", weight: 1.6]

entity cliente "Cliente" [class: gente]
  id int [pk]
  correo text [uk]
entity pedido "Pedido" [class: ventas]
  id int [pk]
  cliente_id int [fk]
  pagado date
entity detalle "Detalle" [class: ventas]
  pedido_id int [fk]
  producto_id int [fk]
  unidades int
entity producto "Producto" [class: bodega]
  id int [pk]
  nombre text

cliente ||--o{ pedido : hace
pedido ||--|{ detalle : tiene
producto ||--o{ detalle : está en
```

![Cuatro tablas: el encabezado del cliente es morado, los del pedido y el detalle son azules, y el del producto es verde](../images/es/looks-tables.svg)

Los mismos estilos sirven en [class](types/class.md), donde `fill` pinta el nombre de la clase.

## Pon un aspecto en un paquete

Cuando un aspecto está en tres archivos, un cambio se hace tres veces. Un [paquete](packages.md) lo guarda en un solo bloque, con un nombre y una versión. Son tres pasos:

1. Escribe `package dueño/nombre 1` y pon debajo las líneas `color` y `style`, con dos espacios más.
2. Para los interiores, cambia los colores hex por nombres de la paleta, y di con `palette` el tono de cada uno en una página clara y en una oscura.
3. Copia ese bloque a los otros archivos, o guárdalo como un [`.oakpack`](packages.md#el-archivo-oakpack).

Este es Corporativo después de los tres pasos, en un diagrama más pequeño. Las líneas de las cajas y sus clases no cambiaron:

```oak
architecture right format 4
iconColor brand

package acme/sobrio 1 [title: "Aspecto sobrio", author: "Acme", license: "CC0-1.0"]
  palette gray "#ffffff" "#1b2531"
  palette blue "#e8f1fc" "#17335f"
  palette amber "#f3f4f6" "#2a2d33"
  color linea "#6b7785"
  color cielo "#3b78c9"
  style node [fill: gray, stroke: linea, radius: 8, shadow: soft]
  style .principal [fill: cielo, stroke: cielo]
  style .datos [fill: blue, stroke: cielo]
  style .externo [fill: amber, line: dashed, shadow: none]
  style edge [color: linea, weight: 1.6]
  style .clave [color: cielo, weight: 2.8]

shop "Tienda web" [tech: react]
orders "Pedidos" [tech: nestjs, class: principal]
bank "Banco" [icon: payment, stereotype: "afuera", class: externo]
db "Datos" [tech: postgres, class: datos]

shop -> orders -> bank [class: clave]
orders -> db
```

![El aspecto corporativo en una página clara: cajas blancas y celestes con texto oscuro](../images/es/looks-package-light.svg)

```oak theme=dark
architecture right format 4
iconColor brand

package acme/sobrio 1 [title: "Aspecto sobrio", author: "Acme", license: "CC0-1.0"]
  palette gray "#ffffff" "#1b2531"
  palette blue "#e8f1fc" "#17335f"
  palette amber "#f3f4f6" "#2a2d33"
  color linea "#6b7785"
  color cielo "#3b78c9"
  style node [fill: gray, stroke: linea, radius: 8, shadow: soft]
  style .principal [fill: cielo, stroke: cielo]
  style .datos [fill: blue, stroke: cielo]
  style .externo [fill: amber, line: dashed, shadow: none]
  style edge [color: linea, weight: 1.6]
  style .clave [color: cielo, weight: 2.8]

shop "Tienda web" [tech: react]
orders "Pedidos" [tech: nestjs, class: principal]
bank "Banco" [icon: payment, stereotype: "afuera", class: externo]
db "Datos" [tech: postgres, class: datos]

shop -> orders -> bank [class: clave]
orders -> db
```

![El mismo aspecto en una página oscura: cajas azul oscuro con texto blanco](../images/es/looks-package-dark.svg)

- Los seis nombres de la paleta son solo nombres: aquí `gray` es el papel de una caja y `amber` es lo de afuera. Elige los que no uses para otra cosa.
- `textColor` se fue. Cada caja elige su texto, porque su interior ahora es de un color de día y de otro de noche.
- Las flechas y los bordes tienen un `color` con [un tono medio](styles.md#colores-para-claro-y-oscuro), que se ve en las dos.
