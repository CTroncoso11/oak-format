# Documentación de Oak

[English](../en/README.md)

`.oak` es un lenguaje pequeño: escribes unas pocas líneas y obtienes un diagrama. `oak-format` lo lee y lo dibuja.

```oak
architecture right format 4
iconColor brand

zone shop "Tienda en línea"
  web "Web" [tech: react]
  api "Pedidos" [tech: nestjs]
db "Datos" [tech: postgres]
bank "Banco" [variant: ext, icon: payment]

web -> api : pedido nuevo
api -> db : guarda
api -> bank : cobra [async]
```

![Una tienda en línea con una web y un servicio de pedidos, su base de datos, y un banco fuera](../images/es/readme.svg)

**Pruébalo en el editor.** Abre [el editor](https://editor.openarchkit.dev), pega el texto y mira cómo cambia el dibujo.

**Instálalo.** En tu proyecto, corre:

```sh
npm install oak-format
```

En [Primeros pasos](getting-started.md) está lo que sigue: una página con un solo script, React o Node.

**Busca una tarea.** [Todo lo que puedes hacer](everything.md) muestra cada cosa con una línea de código.

Un diagrama también puede mostrar [lo que pasa](scenes.md):

```oak animated
architecture right format 4

packet pedido "Pedido" [color: amber, shape: pill, size: 20]
packet pagado "Pagado" [color: green, shape: pill, size: 20]

shop "Tienda" [icon: store]
bank "Banco" [icon: lock]
shop -> bank : cobrar la tarjeta

animate
  step : "El pedido va al banco" hold 2s
    send pedido shop -> bank
      set bank [fill: "#e4f3e9", stroke: green]
  step : "El banco dice que sí" hold 3s
    send pagado bank -> shop
```

![Una etiqueta que dice Pedido viaja de la tienda al banco, el banco se pone verde, y una etiqueta que dice Pagado vuelve](../images/es/readme-packet.svg)

Y con un aspecto, una transición tuya y un efecto, puede contar [un cambio de versión](recipes.md#cambiar-de-versión-sin-corte).

## Empieza

1. [Primeros pasos](getting-started.md): pon tu primer diagrama en una página.
2. [Integraciones](integrations.md): Obsidian, VS Code, Notion, tu agente de IA y más.
3. [Todo lo que puedes hacer](everything.md): el mapa, con una línea de código para cada cosa.
4. [Lo que Oak no hace](what-oak-does-not-do.md): la respuesta a «¿Oak puede…?», y otra forma para cada cosa.
5. [El lenguaje .oak](language.md): paso a paso, desde tres líneas.
6. [Hoja de referencia](cheat-sheet.md): todo en una página.

## ¿Qué formato escribo?

El número al final de la primera línea dice qué versión del lenguaje necesita el archivo. En un archivo nuevo, escribe `format 4`, como en `flow right format 4`: tiene todo lo de los anteriores. Escribe `format 5` para [el aspecto completo](full-look.md), y `format 6` para los [elementos](elements.md). La tabla es para archivos viejos.

| Formato | Agrega | Necesita |
|---|---|---|
| nada, o `1` | los trece tipos menos dos, colores y movimientos ya hechos | `oak-format` 0.1.0 |
| `2` | nombres para colores y aspectos, paquetes que viajan y acciones | `oak-format` 0.1.0 |
| `3` | datos, toques, escenarios, `sankey` y `topic` | `oak-format` 0.2.0 |
| `4` | valores, plantillas, cadenas, efectos y paquetes | `oak-format` 0.8.0 |
| `5` | el aspecto de cada pieza en los trece tipos, las zonas y la página | `oak-format` 0.9.0 |
| `6` | elementos: cajas con partes y puertos | `oak-format` 0.10.0 |

El [editor](https://editor.openarchkit.dev) los lee todos. Un archivo viejo sigue igual: no tienes que cambiar su número. Si un programa dice que no entiende un formato, [actualízalo](limits.md#errores-comunes).

## Los trece tipos

| Tipo | Muestra | Se ve así |
|---|---|---|
| [Pasos y decisiones (flow)](types/flow.md) | pasos y decisiones, actividad, diagramas de flujo, DFD y BPMN | ![Un pedido y una pregunta por el stock: con sí se envía, con no espera](../images/es/thumb-type-flow.svg) |
| [Sistemas (architecture)](types/architecture.md) | sistemas y dónde viven, C4 y despliegue | ![Una web, y una nube con un servicio y su base de datos](../images/es/thumb-type-architecture.svg) |
| [Mensajes (sequence)](types/sequence.md) | quién habla con quién, en orden | ![Un comprador, una tienda y un banco que hablan en orden](../images/es/thumb-type-sequence.svg) |
| [Tablas (er)](types/er.md) | tablas y sus claves, y notación de Chen | ![Dos tablas con sus claves](../images/es/thumb-type-er.svg) |
| [Clases (class)](types/class.md) | clases y sus miembros, casos de uso y componentes | ![Dos clases: un pedido, y los artículos que tiene](../images/es/thumb-type-class.svg) |
| [Estados (state)](types/state.md) | los estados de una cosa | ![Un pedido abierto que pasa a pagado o a cancelado](../images/es/thumb-type-state.svg) |
| [Fechas (gantt)](types/gantt.md) | tareas y fechas | ![Tareas de tres etapas en un calendario](../images/es/thumb-type-gantt.svg) |
| [Ideas (mindmap)](types/mindmap.md) | una idea y sus ramas | ![Una tienda y sus cuatro ramas](../images/es/thumb-type-mindmap.svg) |
| [Ramas (gitgraph)](types/gitgraph.md) | ramas y uniones de un repositorio | ![Una rama que se separa y vuelve](../images/es/thumb-type-gitgraph.svg) |
| [Números (chart)](types/chart.md) | barras, líneas, áreas, partes de un total y más | ![Barras de pedidos por día, en dos colores](../images/es/thumb-type-chart.svg) |
| [Pantallas (wireframe)](types/wireframe.md) | el boceto de una pantalla | ![El boceto de una pantalla con un menú, un gráfico y tres tarjetas](../images/es/thumb-type-wireframe.svg) |
| [Cantidades repartidas (sankey)](types/sankey.md) | cómo se reparte una cantidad | ![Pedidos de una web y una app que se reparten por pago y por resultado](../images/es/thumb-type-sankey.svg) |
| [Cola de eventos (topic)](types/topic.md) | una cola de eventos y quién la lee | ![Una cola en dos partes, con sus eventos y su lector](../images/es/thumb-type-topic.svg) |

## Estilos, íconos y disposición

- [Estilos y colores](styles.md): estado, paleta, nombres para tus aspectos.
- [Campos de estilo](style-fields.md): la referencia, con cada campo y sus valores.
- [Aspectos para copiar](looks.md): once aspectos terminados.
- [El aspecto completo](full-look.md): el fondo, las zonas, las siluetas y cada pieza, en todos los tipos.
- [Elementos](elements.md): cajas que diseñas tú, con partes y puertos.
- [Íconos y tecnologías](icons.md): los logos, e íconos tuyos.
- [Disposición](layout.md): dirección, orden, y posiciones y rutas a mano.
- [Formas libres](shapes-and-comments.md): flechas, notas, tablas y comentarios, en cualquier lugar.

## Animación, transiciones y escenas

- [Animación](animation.md): un movimiento ya hecho para todo el dibujo.
- [Transiciones](transitions.md): cómo aparece y desaparece una pieza.
- [Efectos](effects.md): una pieza que dice éxito, error o alarma.
- [Escenas](scenes.md): paquetes, textos y cámara, paso a paso.

## Datos y toques

- [Datos](data.md): tablas vivas, gráficos, medidores, mapas de calor y tiempos.
- [Toques y escenarios](interaction.md): piezas que responden, botones con casos, y lo que lleva un mensaje.

## Format 4, paquetes y páginas

- [Formato 4](format4.md): valores, plantillas, cadenas y nombres para los movimientos.
- [Paquetes](packages.md): el mismo aspecto en muchos archivos, `.oakpack`, y quién gana.
- [Páginas](pages.md): varios diagramas en un archivo.

## Úsalo en tu código

- [Recetas](recipes.md): sitios Markdown, CI, tus propios datos, texto en vivo, archivos SVG, escenas terminadas, agentes de IA.
- [Referencia de la API](api.md): cada función y sus opciones.
- [Revisión visual](review.md): lo que se ve mal en un dibujo, y cómo arreglarlo.
- [Límites y errores](limits.md): qué quiere decir un mensaje, y qué tan grande puede ser un diagrama.
