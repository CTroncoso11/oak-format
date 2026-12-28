# Todo lo que puedes hacer

El mapa de Oak, ordenado por lo que quieres. Cada fila tiene un trozo corto de código y un enlace al lugar que lo explica.

- [Los trece tipos](#los-trece-tipos)
- [Escribe las piezas](#escribe-las-piezas)
- [Conecta](#conecta)
- [Que se vea bien](#que-se-vea-bien)
- [Que se mueva](#que-se-mueva)
- [Datos y personas](#datos-y-personas)
- [Escribe menos y comparte](#escribe-menos-y-comparte)
- [Úsalo en tu código](#úsalo-en-tu-código)
- [Lo que Oak no hace](#lo-que-oak-no-hace)

El código de una fila es un trozo, no un archivo entero. La columna «Formato» dice qué número va al final de la primera línea, como en `flow right format 3`. Una raya quiere decir que no hace falta ningún número. En un archivo nuevo puedes escribir siempre [`format 4`](README.md#qué-formato-escribo).

## Los trece tipos

La primera línea del archivo dice qué tipo de diagrama es.

| Quiero mostrar | Escribo | Formato | Lee |
|---|---|---|---|
| pasos y decisiones | `flow right` | — | [Flujo](types/flow.md) |
| un diagrama de actividad (UML) | `send-signal aviso "Pedido pagado"` | — | [Actividad](types/flow.md#diagramas-de-actividad-uml) |
| un diagrama de flujo (ISO) | `document boleta "Boleta"` | — | [Diagramas de flujo](types/flow.md#diagramas-de-flujo-iso) |
| un diagrama de flujo de datos | `dfd-store pedidos "Pedidos"` | — | [DFD](types/flow.md#flujo-de-datos-dfd) |
| un proceso BPMN | `bpmn-gateway ok [marker: exclusive]` | — | [BPMN](types/flow.md#bpmn) |
| sistemas y dónde corren | `architecture right` | — | [Arquitectura](types/architecture.md) |
| un diagrama C4 | `tienda "Tienda" [kind: system]` | — | [C4](types/architecture.md#diagramas-c4) |
| un diagrama de despliegue | `zone vm "Servidor" [kind: deployment-node]` | — | [Despliegue](types/architecture.md#despliegue) |
| quién habla con quién, en orden | `sequence` | — | [Secuencia](types/sequence.md) |
| tablas y claves | `er` | — | [Entidad–relación](types/er.md) |
| notación de Chen | `entity compra "compra" [kind: relationship]` | — | [Chen](types/er.md#notación-de-chen) |
| clases y objetos | `class` | — | [Clases](types/class.md) |
| casos de uso | `class pagar "Pagar" [kind: usecase]` | — | [Casos de uso](types/class.md#diagramas-de-casos-de-uso) |
| componentes | `class carro "Carro" [kind: component]` | — | [Componentes](types/class.md#diagramas-de-componentes) |
| los estados de una cosa | `state` | — | [Estados](types/state.md) |
| tareas y fechas | `gantt` | — | [Carta Gantt](types/gantt.md) |
| una idea y sus ramas | `mindmap` | — | [Mapa mental](types/mindmap.md) |
| ramas y uniones | `gitgraph` | — | [Grafo de Git](types/gitgraph.md) |
| barras, líneas y áreas | `chart bar` | — | [Gráfico](types/chart.md#elige-un-tipo) |
| partes de un total | `chart donut` | — | [Partes de un total](types/chart.md#partes-de-un-total) |
| combo, dispersión, radar, embudo, mapa de calor | `chart funnel format 3` | 3 | [Gráficos de format 3](types/chart.md#los-tipos-de-format-3) |
| un boceto de pantalla | `wireframe` | — | [Boceto de pantalla](types/wireframe.md) |
| cómo se reparte una cantidad | `sankey right format 3` | 3 | [Sankey](types/sankey.md) |
| una cola de eventos y quién la lee | `topic pedidos "Pedidos" format 3` | 3 | [Tema](types/topic.md) |
| varios diagramas en un archivo | `pages "Tienda"` | — | [Páginas](pages.md) |

Los tipos de gráfico son `bar`, `hbar`, `stacked`, `line`, `area`, `pie`, `donut`, `combo`, `scatter`, `radar`, `funnel` y `heatmap`.

## Escribe las piezas

| Quiero | Escribo | Formato | Lee |
|---|---|---|---|
| una pieza con un texto | `api "API de pedidos"` | — | [Piezas](language.md#piezas) |
| una tecnología con su logo | `db "Pedidos" [tech: postgres]` | — | [Tecnologías](icons.md#tecnologías) |
| un ícono | `correo "Correo" [icon: mail]` | — | [Íconos](icons.md#los-íconos-incluidos) |
| un ícono mío | `icon caja "<svg viewBox='0 0 24 24'>…</svg>"` | 2 | [Tus propios íconos](icons.md#tus-propios-íconos) |
| los logos con sus colores | `iconColor brand` | — | [Color de los íconos](icons.md#color-de-los-íconos) |
| áreas dentro de áreas | `zone nube "Nube"` | — | [Zonas](types/architecture.md#zonas) |
| carriles | `lane tienda "Tienda"` | — | [Un flujo](types/flow.md#cómo-se-escribe) |
| un título y un texto arriba | `title "Pedidos"`, `kicker "04"`, `lead "Cómo avanza."` | — | [Todo el diagrama](language.md#líneas-sobre-todo-el-diagrama) |
| sin leyenda, o en otro idioma | `legend off`, `lang en` | — | [Todo el diagrama](language.md#líneas-sobre-todo-el-diagrama) |
| algo planeado o en riesgo | `[status: prop]`, `[status: risk]` | — | [Estado](styles.md#estado) |
| una nota que se dibuja | `note n1 "Revisar esto"` | — | [Notas](shapes-and-comments.md#notas-que-son-parte-del-diagrama) |
| una forma en cualquier parte: flecha, llave, globo… | `shape s1 callout "Aquí" @ 40,0` | — | [Todas las formas](shapes-and-comments.md#todas-las-formas) |
| una tabla o una lista hecha a mano | `shape t table [rows: [[A, B], [1, 2]], header] @ 0,0` | — | [Tablas y listas](shapes-and-comments.md#tablas-listas-contenedores-y-gráficos) |
| un comentario que no se dibuja | `comment c1 "Preguntar a Ana" [on: pago] @ 0,0` | — | [Comentarios de revisión](shapes-and-comments.md#comentarios-de-revisión) |
| una nota solo para mí | `# texto` | — | [Comentarios](language.md#comentarios) |

## Conecta

| Quiero | Escribo | Formato | Lee |
|---|---|---|---|
| un sentido, o los dos | `a -> b`, `a <-> b` | — | [Conexiones](language.md#conexiones) |
| un texto en la línea | `a -> b : paga` | — | [Conexiones](language.md#conexiones) |
| varias en una línea | `a -> b -> c` | 4 | [Cadenas](format4.md#cadenas) |
| qué quiere decir la línea | `[kind: async]` | — | [Tipos de conexión](types/flow.md#conexiones) |
| con guiones, puntos, gruesa, de color | `[dashed]`, `[line: dotted]`, `[thick]`, `[color: blue]` | — | [Líneas](styles.md#conexiones) |
| otras puntas | `[start: circle, end: diamond]` | — | [Extremos de una línea](style-fields.md#los-extremos-de-una-línea) |
| patas de gallo | `users \|\|..o{ orders` | — | [Relaciones](types/er.md#relaciones) |
| relaciones de clases | `Auto --\|> Vehiculo` | — | [Relaciones](types/class.md#relaciones) |
| un texto corto en cada punta | `[fromCard: "1", toCard: "*"]` | — | [Conexiones](types/flow.md#conexiones) |
| bloques en una secuencia | `alt "pagado"` … `else "no"` … `end` | — | [Bloques](types/sequence.md#bloques) |

## Que se vea bien

### Colores y líneas

| Quiero | Escribo | Formato | Lee |
|---|---|---|---|
| mis colores en una pieza | `[fill: "#e0f2fe", stroke: "#2f6db5"]` | — | [Colores](styles.md#colores-de-una-pieza) |
| un color que deja ver atrás | `[fill: "#2f6db540"]` | — | [Transparentes](style-fields.md#colores-transparentes) |
| el texto | `[textColor: "#1e1a16", font: mono, fontSize: 16, align: left, valign: top]` | — | [Texto](styles.md#texto-de-una-pieza) |
| una sombra, o un giro | `[shadow: deep, rotate: -6]` | — | [Sombra y giro](styles.md#sombra-y-giro) |
| esquinas, bordes, degradados, transparencia | `[radius: 14, weight: 3, fillTo: "#ffb787", fillAngle: 0, opacity: 0.6]` | 2 | [Bordes y degradados](styles.md#esquinas-bordes-y-degradados) |
| una sombra mía | `[shadowColor: red, shadowX: 0, shadowY: 6, shadowBlur: 18, shadowOpacity: 0.3]` | 2 | [Tu propia sombra](style-fields.md#tu-propia-sombra) |
| guiones y puntas de flecha | `[dash: [8, 4], headSize: 1.6]` | 2 | [Líneas y puntas](style-fields.md#líneas-gruesas-guiones-y-puntas) |
| desenfocada, o con luz | `set api [blur: 6]`, `[glow: 12]` | 4 | [Desenfoque y brillo](style-fields.md#desenfoque-y-brillo) |
| un aspecto completo, listo | `style .tarjeta [radius: 14, shadow: soft]` | 2 | [Aspectos para copiar](looks.md) |
| oscuro o para imprimir | `render(text, { theme: 'dark' })` | — | [Tema](styles.md#tema-y-fondo) |
| un color para claro y para oscuro | `palette teal "#d7eef2" "#0e3b45"`, en un paquete | 4 | [Dos tonos](style-fields.md#una-paleta-con-dos-tonos) |

### Lugares

El motor ubica todo. Usa esto solo cuando quieras otro resultado.

| Quiero | Escribo | Formato | Lee |
|---|---|---|---|
| la dirección | `flow down` | — | [Dirección](layout.md#dirección-y-proporción) |
| un dibujo más ancho o más alto | `aspect 2` | — | [Proporción](layout.md#dirección-y-proporción) |
| otro orden | escribir `ok -> empacar` antes de `ok -> aviso` | — | [Orden de las líneas](layout.md#el-orden-de-las-líneas) |
| un lugar fijo | `api "API" @ 280,0` | — | [Posiciones fijas](layout.md#posiciones-fijas) |
| una línea en ángulo, curva o recta | `[route: curved]` | — | [Forma de una línea](layout.md#la-forma-de-una-línea) |
| los lados y los puntos de una línea | `[exit: right, enter: top, via: [200 40]]` | — | [Rutas a mano](layout.md#rutas-a-mano) |

## Que se mueva

### Movimientos ya hechos y escenas

| Quiero | Escribo | Formato | Lee |
|---|---|---|---|
| todas las piezas, una tras otra | `animate build` | — | [`build`](animation.md#build-una-pieza-tras-otra) |
| una visita guiada | `animate walkthrough` | — | [`walkthrough`](animation.md#walkthrough-una-visita-guiada) |
| conexiones que se mueven | `animate pulse` | — | [`pulse`](animation.md#pulse-está-vivo) |
| una historia con acciones | `animate scene` | 2 | [`scene`](animation.md#scene-algo-pasa) |
| un tiempo total, una vez o sin fin | `animate build 8s once`, `loop` | — | [El bloque animate](animation.md#el-bloque-animate) |
| pasos con un texto | `step a -> b : "Pagar" hold 2s` | — | [Pasos](animation.md#pasos) |
| una flecha que se mueve | `[motion: dot, speed: fast]`; también `dashes`, `glow`, `none` | — | [Una flecha](animation.md#una-flecha-que-se-mueve) |
| hacia dónde se mueve | `[travel: both]`; también `forward`, `back` | 2 | [Una flecha](animation.md#una-flecha-que-se-mueve) |
| paquetes que pasan sin parar | `a -> b [carry: pedido, every: 900ms]` | 2 | [Paquetes](scenes.md#paquetes) |
| el aspecto de un paquete | `[icon: mail, color: teal, size: 20, shape: diamond, trail]` | 2 | [Paquetes](scenes.md#paquetes) |
| una pieza que se mueve todo el tiempo | `[motion: latido]` | 2 | [Tus propias animaciones](scenes.md#tus-propias-animaciones) |
| los puntos de una animación | `at 50% [scale: 1.1, ease: out]` | 2 | [Tus propias animaciones](scenes.md#tus-propias-animaciones) |
| chispas | `motion gana 1s [burst: 12]` | 3 | [Chispas](effects.md#chispas) |
| el color y la figura de las chispas | `[burstColor: amber, burstFigure: star]` | 4 | [Chispas](effects.md#chispas) |
| anillos y una banda de luz | `motion w 1s [ripple: 2, shine]` | 4 | [Anillos y luz](effects.md#anillos-y-luz) |
| una cascada | la misma indentación, con `[delay: 200ms]` | 2 | [Una detrás de otra](transitions.md#una-detrás-de-otra) |
| una pieza en el lugar de otra | `hide vieja [with: slide-up]`, `show nueva [with: slide-up]` | 2 | [Cambio de versión](transitions.md#una-sale-y-otra-entra) |
| un cambio suave de página | `transition pages slide`; también `fade`, `zoom` o la mía | 4 | [Entre páginas](transitions.md#de-una-página-a-otra) |

Los campos que puede cambiar un punto de una animación son `scale`, `scaleX`, `scaleY`, `rotate`, `x`, `y`, `opacity`, `fill`, `stroke`, `textColor`, `color`, `weight`, `radius`, `shadowColor`, `shadowX`, `shadowY`, `shadowBlur`, `shadowOpacity`, `blur`, `glow` y `ease`. `scaleX` y `scaleY` piden `format 3`, y `blur` y `glow` piden `format 4`.

Las formas listas de mostrar y ocultar son `fade`, `grow`, `draw`, `slide-left`, `slide-right`, `slide-up` y `slide-down`. Las curvas son `linear`, `in`, `out`, `smooth`, `back` o cuatro números.

### Las acciones de un paso

Estas son todas las acciones. Cada una es una línea debajo de un `step`.

| Quiero | Escribo | Formato | Lee |
|---|---|---|---|
| que viaje un paquete | `send pedido a -> b -> c [count: 3]` | 2 | [Caminos largos](scenes.md#caminos-largos-y-muchos-paquetes) |
| reproducir una animación | `play latido on api [times: 2]` | 2 | [Acciones](scenes.md#las-acciones-de-un-paso) |
| cambiar el aspecto | `set api [stroke: red, line: dashed]` | 2 | [Acciones](scenes.md#las-acciones-de-un-paso) |
| que aparezca una pieza, suave o rápido | `show api [with: grow, over: 600ms, ease: back]` | 2 | [Cuánto tarda](transitions.md#cuánto-tarda-y-qué-tan-suave) |
| que una pieza se vaya | `hide api [with: fade]` | 2 | [Mostrar y ocultar](scenes.md#mostrar-y-ocultar) |
| contar un número | `count ventas 0 -> 900 [with: wheel]` | 3 | [Contar](scenes.md#cuenta-un-número) |
| escribir un texto | `write api "Pagado" [with: type]` | 3 | [Escribir](scenes.md#escribe-un-texto) |
| mover la vista | `camera api [zoom: 1.8]`, `camera follow pedido`, `camera all` | 3 | [Cámara](scenes.md#mueve-la-vista) |
| agregar una fila | `insert pedidos 1003, Bolso, 30, pagado` | 3 | [Acciones de datos](data.md#acciones-que-cambian-los-datos) |
| cambiar una fila | `update pedidos 1002 [estado: pagado]` | 3 | [Acciones de datos](data.md#acciones-que-cambian-los-datos) |
| quitar una fila | `delete pedidos 1002` | 3 | [Acciones de datos](data.md#acciones-que-cambian-los-datos) |
| marcar filas | `select pedidos [estado: pagado]` | 3 | [Acciones de datos](data.md#acciones-que-cambian-los-datos) |
| cambiar un paquete | `data pedido "POST /cobros" [id: 7]` | 3 | [Paquetes con campos](interaction.md#paquetes-con-campos) |
| cambiar un dato de un caso | `value stock 2` | 3 | [Datos vivos](interaction.md#datos-que-viven-en-el-dibujo) |
| correr un efecto | `run falla on api` | 4 | [Efectos](effects.md#córrelo-donde-quieras) |

## Datos y personas

### Datos

| Quiero | Escribo | Formato | Lee |
|---|---|---|---|
| una tabla de datos | `dataset pedidos`, `columns id number, estado text`, `row 1, pagado` | 3 | [Tabla](data.md#una-tabla-de-datos) |
| una caja que muestra sus filas | `[table: pedidos, rows: 5]` | 3 | [Tabla viva](data.md#una-tabla-viva-en-una-caja) |
| un gráfico desde los datos | `data pedidos [by: producto, sum: total]` | 3 | [Gráfico desde datos](types/chart.md#un-gráfico-desde-datos) |
| un gráfico junto a las cajas | `shape s chart [chart: bar, data: pedidos, by: estado] @ 0,200` | 3 | [Gráfico al lado](data.md#un-gráfico-junto-al-diagrama) |
| un medidor | `[meter: cpu, meterAs: dial, value: 40, warn: 70, crit: 85]` | 3 | [Medidores](data.md#medidores) |
| cajas pintadas por un número | `heat latencia [data: dia, on: servicio]` | 3 | [Mapa de calor](data.md#un-mapa-de-calor) |
| las filas de una API | `endpoint nuevo POST /pedidos [status: 201]` | 3 | [Endpoints](data.md#endpoints) |
| el tiempo de cada llamada | `a -> b [latency: 40ms]` | 3 | [Tiempos](data.md#tiempos-y-trazas) |
| cuánto tarda todo | `trace "GET /inicio" [limit: 250ms]` | 3 | [Trazas](data.md#tiempos-y-trazas) |
| un sankey desde datos | `data pedidos [steps: [ciudad, estado], sum: total]` | 3 | [Sankey](types/sankey.md#desde-datos) |
| planes con fechas | `api "API" [start: 2027-01-04, duration: 2w]` | — | [Tareas de Gantt](types/gantt.md#tareas) |

### Toques

Todo esto pide `format 3` y funciona en un visor.

| Quiero | Escribo | Formato | Lee |
|---|---|---|---|
| algo que corre al tocar | `on tap api`, con acciones debajo | 3 | [Toca una pieza](interaction.md#toca-una-pieza) |
| botones con casos | `scenario caida "La base cayó" [expect: 503]` | 3 | [Escenarios](interaction.md#escenarios) |
| un valor en una etiqueta | `data stock: 3 [on: db]` | 3 | [Datos vivos](interaction.md#datos-que-viven-en-el-dibujo) |
| un valor sobre los paquetes | `data total: 46 [travels: true]` | 3 | [Datos vivos](interaction.md#datos-que-viven-en-el-dibujo) |
| abrir lo que lleva un mensaje | `a -> b [body: pedido]` | 3 | [Cuerpos](interaction.md#cuerpos-lo-que-lleva-un-mensaje) |
| campos que se abren en un paquete | `total: 46`, debajo de un `packet` | 3 | [Paquetes con campos](interaction.md#paquetes-con-campos) |
| un valor que nadie ve | `token: "abc" [private]` | 3 | [Valores privados](interaction.md#valores-privados) |

## Escribe menos y comparte

### Nombres

Estas líneas van sin indentación, antes de usar el nombre.

| Quiero nombrar | Escribo | Formato | Lee |
|---|---|---|---|
| un color | `color marca "#c33c00"` | 2 | [Colores y estilos](styles.md#tus-propios-colores-y-estilos) |
| un aspecto | `style .urgente [stroke: marca]` y luego `[class: urgente]` | 2 | [Colores y estilos](styles.md#tus-propios-colores-y-estilos) |
| un aspecto basado en otro | `style .urgente [class: tarjeta, stroke: red]` | 4 | [Basados en otros](styles.md#varios-estilos-y-estilos-basados-en-otros) |
| una animación | `motion latido 500ms` | 2 | [Tus propias animaciones](scenes.md#tus-propias-animaciones) |
| algo que viaja | `packet pedido "Pedido" [shape: pill]` | 2 | [Paquetes](scenes.md#paquetes) |
| un ícono | `icon caja "<svg …>"` y luego `[icon: own:caja]` | 2 | [Tus propios íconos](icons.md#tus-propios-íconos) |
| una tabla de datos | `dataset pedidos` | 3 | [Datos](data.md#una-tabla-de-datos) |
| lo que lleva un mensaje | `body pedido json """` | 3 | [Cuerpos](interaction.md#cuerpos-lo-que-lleva-un-mensaje) |
| un caso con su final | `scenario ok "Funciona" [expect: 201]` | 3 | [Escenarios](interaction.md#escenarios) |
| un texto que se repite | `value version "2.1"` y luego `{{version}}` | 4 | [Constantes](format4.md#constantes) |
| campos que se repiten | `template svc [tech: nestjs]` y luego `[as: svc]` | 4 | [Plantillas](format4.md#plantillas) |
| cómo entra una pieza | `transition caida 700ms` y luego `[with: caida]` | 4 | [Tu propia transición](transitions.md#tu-propia-transición) |
| algunas acciones | `effect falla target` y luego `run falla on api` | 4 | [Efectos](effects.md) |
| todo lo anterior, para muchos archivos | `package acme/marca 1` | 4 | [Paquetes](packages.md) |

### Varias páginas

| Quiero | Escribo | Formato | Lee |
|---|---|---|---|
| un archivo con páginas | `page mapa "Mapa"`, con un diagrama indentado | — | [Primer archivo](pages.md#el-primer-archivo-con-páginas) |
| dibujar una página | `render(text, { page: 'plan' })` | — | [Elige la página](pages.md#elige-la-página) |
| pasar de una a otra | `viewer.showPage('plan')` | — | [Ir a una página](pages.md#pasa-de-una-página-a-otra) |
| los mismos estilos en todas | escribirlos antes de la primera `page` | 2 | [Estilos compartidos](pages.md#estilos-para-todas-las-páginas) |

### Paquetes

| Quiero | Escribo | Lee |
|---|---|---|
| el mismo aspecto en muchos archivos | `package acme/marca 2 [license: "MIT"]` | [Haz el tuyo](packages.md#haz-el-tuyo) |
| un archivo que tiene solo un paquete | `marca.oakpack` | [El archivo .oakpack](packages.md#el-archivo-oakpack) |
| una versión nueva | `package acme/marca 3` | [Versiones](packages.md#versiones) |
| publicarlo para otros | la comunidad del editor | [Comunidad](packages.md#compártelo-con-la-comunidad) |

## Úsalo en tu código

### En tu página

| Quiero | Escribo | Lee |
|---|---|---|
| diagramas en una página, sin código | `<pre class="oak">` | [Una página web](getting-started.md#una-página-web-sin-herramientas) |
| un elemento de HTML | `<oak-diagram src="pedido.oak">` | [El elemento](getting-started.md#el-elemento-propio) |
| un diagrama que mi código cambia | `mount(place, text)` | [mount](api.md#mount) |
| todos los bloques de la página | `run()` | [run](api.md#run) |
| un componente de React | `<OakDiagram text={text} />` | [React](getting-started.md#react) |
| archivos y revisiones en Node | `validate(text, { lang: 'es' })` | [Revisar en CI](recipes.md#revisar-tus-archivos-oak-en-ci) |
| un solo archivo con todo | `oak-format/embedded` | [Plugins](recipes.md#poner-oak-dentro-de-un-plugin-de-un-solo-archivo) |
| una IA que escriba diagramas | la hoja de referencia, como contexto | [Agentes de IA](recipes.md#dejar-que-un-agente-de-ia-escriba-oak) |

### Textos y archivos

| Quiero | Escribo | Lee |
|---|---|---|
| hacer el texto desde mis datos | `stringify(diagrama)` | [Tus propios datos](recipes.md#hacer-un-diagrama-con-tus-propios-datos) |
| el texto como objeto | `parse(text).data` | [API](api.md#parse) |
| los errores de un texto | `validate(text)` | [Errores](limits.md#leer-un-error) |
| un archivo SVG | `render(text)` | [Guardar un SVG](recipes.md#guardar-un-svg) |
| un SVG que se mueve | `render(text, { animated: true })` | [Reprodúcela](animation.md#reprodúcela) |
| un dibujo en un canvas | `paint(canvas, text)` | [API](api.md#paint) |

La biblioteca lee solo `.oak`.

## Lo que Oak no hace

Al lado de cada una está el camino para llegar a lo mismo.

| Lo que no hace | Qué hacer |
|---|---|
| hacer un GIF, un video, un PNG o un PDF | el [editor](https://editor.openarchkit.dev) los exporta. Para un PNG en tu página, [`paint`](api.md#paint) dibuja en un canvas, y el canvas hace el archivo |
| editar en tu página: el visor solo muestra | el [editor](https://editor.openarchkit.dev), o un texto que cambia con [`update`](api.md#mount) |
| correr JavaScript que esté en el archivo | [`on tap`](interaction.md#toca-una-pieza) para un toque, y `onTap` en [tu programa](api.md#mount) |
| aceptar CSS en el archivo | los [campos de estilo](style-fields.md) |
| usar la letra de tu marca | [cuatro letras](style-fields.md#texto): `sans`, `serif`, `mono` y `hand` |
| mostrar una foto o una imagen de otro sitio | un [ícono tuyo](icons.md#tus-propios-íconos), como texto de un SVG |
| poner un enlace en una caja, a una página o a un sitio | [`on tap` y `showPage`](pages.md#pasa-de-una-página-a-otra) |
| leer otro archivo, como una `page` en su propio archivo | escribe la página ahí mismo, y comparte el aspecto con un [paquete](packages.md) |
| pedir datos a un servidor | tu programa escribe el [`dataset`](data.md#una-tabla-de-datos) con las filas nuevas |
| pintar una zona como quieras | el [`kind` de una zona](style-fields.md#zonas), que trae sus colores |
| ubicar a mano en una secuencia, un gantt, un gráfico o un mapa mental | el [orden de las líneas](layout.md#el-orden-de-las-líneas); en los tipos con cajas, [`@ x,y`](layout.md#posiciones-fijas) |
| leer Mermaid, PlantUML o draw.io | haz el diagrama como objeto y escríbelo con [`stringify`](recipes.md#hacer-un-diagrama-con-tus-propios-datos) |

Los números del motor, como cuántos paquetes o cuántas filas, están en los [límites](limits.md#límites).
