# Todo lo que puedes hacer

El mapa de Oak, ordenado por lo que quieres. Cada fila tiene un trozo corto de código y un enlace al lugar que lo explica.

- [Los trece tipos](#los-trece-tipos)
- [Escribe las piezas](#escribe-las-piezas)
- [Conecta las piezas](#conecta-las-piezas)
- [Estilo y lugar de las piezas](#estilo-y-lugar-de-las-piezas)
- [Anima el dibujo](#anima-el-dibujo)
- [Datos y toques](#datos-y-toques)
- [Reutiliza nombres, páginas y paquetes](#reutiliza-nombres-páginas-y-paquetes)
- [Úsalo en tu código](#úsalo-en-tu-código)

El código de una fila es una parte de un archivo, no uno completo. En un archivo nuevo, escribe [`format 4`](README.md#qué-formato-escribo) al final de la primera línea, y todas las filas funcionan.

Los formatos de las tablas son solo para archivos viejos: un `2` quiere decir que el archivo necesita `format 2` o uno superior, y una raya quiere decir que sirve cualquiera.

¿Falta algo aquí? [Lo que Oak no hace](what-oak-does-not-do.md) dice si Oak lo puede hacer, y da otra forma.

## Los trece tipos

La primera línea del archivo dice qué tipo de diagrama es.

| Quiero mostrar | Escribo | Lee |
|---|---|---|
| pasos y decisiones | `flow right` | [Flujo](types/flow.md) |
| un diagrama de actividad (UML) | `send-signal aviso "Pedido pagado"` | [Actividad](types/flow.md#diagramas-de-actividad-uml) |
| un diagrama de flujo (ISO) | `document boleta "Boleta"` | [Diagramas de flujo](types/flow.md#diagramas-de-flujo-iso) |
| un diagrama de flujo de datos | `dfd-store pedidos "Pedidos"` | [DFD](types/flow.md#flujo-de-datos-dfd) |
| un proceso BPMN | `bpmn-gateway ok [marker: exclusive]` | [BPMN](types/flow.md#bpmn) |
| sistemas y dónde corren | `architecture right` | [Arquitectura](types/architecture.md) |
| un diagrama C4 | `tienda "Tienda" [kind: system]` | [C4](types/architecture.md#diagramas-c4) |
| un diagrama de despliegue | `zone vm "Servidor" [kind: deployment-node]` | [Despliegue](types/architecture.md#despliegue) |
| quién habla con quién, en orden | `sequence` | [Secuencia](types/sequence.md) |
| tablas y claves | `er` | [Tablas](types/er.md) |
| notación de Chen | `entity compra "compra" [kind: relationship]` | [Chen](types/er.md#notación-de-chen) |
| clases y objetos | `class` | [Clases](types/class.md) |
| casos de uso | `class pagar "Pagar" [kind: usecase]` | [Casos de uso](types/class.md#diagramas-de-casos-de-uso) |
| componentes | `class carro "Carro" [kind: component]` | [Componentes](types/class.md#diagramas-de-componentes) |
| los estados de una cosa | `state` | [Estados](types/state.md) |
| tareas y fechas | `gantt` | [Carta Gantt](types/gantt.md) |
| una idea y sus ramas | `mindmap` | [Mapa mental](types/mindmap.md) |
| ramas y uniones | `gitgraph` | [Grafo de Git](types/gitgraph.md) |
| barras, líneas y áreas | `chart bar` | [Gráfico](types/chart.md#elige-un-tipo) |
| partes de un total | `chart donut` | [Partes de un total](types/chart.md#partes-de-un-total) |
| combo, dispersión, radar, embudo, mapa de calor (`format 3`) | `chart funnel format 4` | [Gráficos de format 3](types/chart.md#los-tipos-de-format-3) |
| un boceto de pantalla | `wireframe` | [Boceto de pantalla](types/wireframe.md) |
| cómo se reparte una cantidad (`format 3`) | `sankey right format 4` | [Sankey](types/sankey.md) |
| una cola de eventos y quién la lee (`format 3`) | `topic pedidos "Pedidos" format 4` | [Tema](types/topic.md) |
| varios diagramas en un archivo | `pages "Tienda"` | [Páginas](pages.md) |

Los tipos de gráfico son `bar`, `hbar`, `stacked`, `line`, `area`, `pie`, `donut`, `combo`, `scatter`, `radar`, `funnel` y `heatmap`.

## Escribe las piezas

| Quiero | Escribo | Lee |
|---|---|---|
| una pieza con un texto | `api "API de pedidos"` | [Piezas](language.md#piezas) |
| una tecnología con su logo | `db "Pedidos" [tech: postgres]` | [Tecnologías](icons.md#tecnologías) |
| un ícono | `correo "Correo" [icon: mail]` | [Íconos](icons.md#los-íconos-incluidos) |
| un ícono mío (`format 2`) | `icon caja "<svg viewBox='0 0 24 24'>…</svg>"` | [Tus propios íconos](icons.md#tus-propios-íconos) |
| los logos con sus colores | `iconColor brand` | [Color de los íconos](icons.md#color-de-los-íconos) |
| áreas dentro de áreas | `zone nube "Nube"` | [Zonas](types/architecture.md#zonas) |
| carriles | `lane tienda "Tienda"` | [Un flujo](types/flow.md#cómo-se-escribe) |
| un título y un texto arriba | `title "Pedidos"`, `kicker "04"`, `lead "Cómo avanza."` | [Todo el diagrama](language.md#líneas-sobre-todo-el-diagrama) |
| sin leyenda, o en otro idioma | `legend off`, `lang en` | [Todo el diagrama](language.md#líneas-sobre-todo-el-diagrama) |
| algo planeado o en riesgo | `[status: prop]`, `[status: risk]` | [Estado](styles.md#estado) |
| una nota que se dibuja | `note n1 "Revisar esto"` | [Notas](shapes-and-comments.md#notas-que-son-parte-del-diagrama) |
| una forma en cualquier parte: flecha, llave, globo… | `shape s1 callout "Aquí" @ 40,0` | [Todas las formas](shapes-and-comments.md#todas-las-formas) |
| una tabla o una lista hecha a mano | `shape t table [rows: [[A, B], [1, 2]], header] @ 0,0` | [Tablas y listas](shapes-and-comments.md#tablas-listas-contenedores-y-gráficos) |
| un comentario que no se dibuja | `comment c1 "Preguntar a Ana" [on: pago] @ 0,0` | [Comentarios de revisión](shapes-and-comments.md#comentarios-de-revisión) |
| una nota solo para mí | `# texto` | [Comentarios](language.md#comentarios) |

## Conecta las piezas

| Quiero | Escribo | Lee |
|---|---|---|
| un sentido, o los dos | `a -> b`, `a <-> b` | [Conexiones](language.md#conexiones) |
| un texto en la línea | `a -> b : paga` | [Conexiones](language.md#conexiones) |
| varias en una línea (`format 4`) | `a -> b -> c` | [Cadenas](format4.md#cadenas) |
| qué quiere decir la línea | `[kind: async]` | [Tipos de conexión](types/flow.md#conexiones) |
| con guiones, puntos, gruesa, de color | `[dashed]`, `[line: dotted]`, `[thick]`, `[color: blue]` | [Líneas](styles.md#conexiones) |
| otras puntas | `[start: circle, end: diamond]` | [Extremos de una línea](style-fields.md#los-extremos-de-una-línea) |
| patas de gallo | `users \|\|..o{ orders` | [Relaciones](types/er.md#relaciones) |
| relaciones de clases | `Auto --\|> Vehiculo` | [Relaciones](types/class.md#relaciones) |
| un texto corto en cada punta | `[fromCard: "1", toCard: "*"]` | [Conexiones](types/flow.md#conexiones) |
| bloques en una secuencia | `alt "pagado"` … `else "no"` … `end` | [Bloques](types/sequence.md#bloques) |

## Estilo y lugar de las piezas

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
| el fondo, las zonas y las siluetas, en cualquier tipo | `style page [fill: "#05080f", pattern: grid]` | 5 | [El aspecto completo](full-look.md) |
| una caja con sus propios lugares para textos, íconos y puertos | `part version [at: top-right]`, `port sql [side: right]` | 6 | [Elementos](elements.md) |
| oscuro o para imprimir | `render(text, { theme: 'dark' })` | — | [Tema](styles.md#tema-y-fondo) |
| un color para claro y para oscuro | `palette teal "#d7eef2" "#0e3b45"`, en un paquete | 4 | [Dos tonos](style-fields.md#una-paleta-con-dos-tonos) |

### Lugares y rutas

El motor ubica todo. Usa esto solo cuando quieras otro resultado.

| Quiero | Escribo | Lee |
|---|---|---|
| la dirección | `flow down` | [Dirección](layout.md#dirección-y-proporción) |
| un dibujo más ancho o más alto | `aspect 2` | [Proporción](layout.md#dirección-y-proporción) |
| otro orden | escribir `ok -> empacar` antes de `ok -> aviso` | [Orden de las líneas](layout.md#el-orden-de-las-líneas) |
| un lugar fijo | `api "API" @ 280,0` | [Posiciones fijas](layout.md#posiciones-fijas) |
| una línea en ángulo, curva o recta | `[route: curved]` | [Forma de una línea](layout.md#la-forma-de-una-línea) |
| los lados y los puntos de una línea | `[exit: right, enter: top, via: [200 40]]` | [Rutas a mano](layout.md#rutas-a-mano) |

## Anima el dibujo

### Movimientos ya hechos y escenas

| Quiero | Escribo | Formato | Lee |
|---|---|---|---|
| todas las piezas, una tras otra | `animate build` | — | [`build`](animation.md#build-una-pieza-tras-otra) |
| una visita guiada | `animate walkthrough` | — | [`walkthrough`](animation.md#walkthrough-una-visita-guiada) |
| conexiones que se mueven | `animate pulse` | — | [`pulse`](animation.md#pulse-está-vivo) |
| una historia con acciones | `animate scene` | 2 | [`scene`](animation.md#scene-algo-pasa) |
| un tiempo total, una vez o sin fin | `animate build 8s once`, `loop` | — | [El bloque animate](animation.md#el-bloque-animate) |
| pasos con un texto | `step a -> b : "Pagar" hold 2s` | — | [Pasos](animation.md#pasos-de-una-animación) |
| una flecha que se mueve | `[motion: dot, speed: fast]`; también `dashes`, `glow`, `none` | — | [Una flecha](animation.md#una-flecha-que-se-mueve) |
| hacia dónde se mueve | `[travel: both]`; también `forward`, `back` | 2 | [Una flecha](animation.md#una-flecha-que-se-mueve) |
| paquetes que pasan sin parar | `a -> b [carry: pedido, every: 900ms]` | 2 | [Paquetes](scenes.md#paquetes) |
| el aspecto de un paquete | `[icon: mail, color: teal, size: 20, shape: diamond, trail]` | 2 | [Paquetes](scenes.md#paquetes) |
| una pieza que se mueve todo el tiempo | `[motion: latido]` | 2 | [Tus propias animaciones](scenes.md#tus-propias-animaciones) |
| los puntos de una animación | `at 50% [scale: 1.1, ease: out]` | 2 | [Tus propias animaciones](scenes.md#tus-propias-animaciones) |
| chispas | `motion gana 1s [burst: 12]` | 3 | [Chispas](effects.md#chispas) |
| el color y la figura de las chispas | `[burstColor: amber, burstFigure: star]` | 4 | [Chispas](effects.md#chispas) |
| anillos y una banda de luz | `motion w 1s [ripple: 2, shine]` | 4 | [Anillos y luz](effects.md#anillos-y-luz) |
| una cascada | la misma indentación, con `[delay: 200ms]` | 2 | [Una detrás de otra](transitions.md#una-pieza-detrás-de-otra) |
| una pieza en el lugar de otra | `hide vieja [with: slide-up]`, `show nueva [with: slide-up]` | 2 | [Cambio de versión](transitions.md#cambia-una-pieza-por-otra) |
| un cambio suave de página | `transition pages slide`; también `fade`, `zoom` o la mía | 4 | [Entre páginas](transitions.md#transiciones-entre-páginas) |

Los campos que puede cambiar un punto de una animación son `scale`, `scaleX`, `scaleY`, `rotate`, `x`, `y`, `opacity`, `fill`, `stroke`, `textColor`, `color`, `weight`, `radius`, `shadowColor`, `shadowX`, `shadowY`, `shadowBlur`, `shadowOpacity`, `blur`, `glow` y `ease`. `scaleX` y `scaleY` necesitan `format 3` o superior, y `blur` y `glow` necesitan `format 4`.

Las formas listas de mostrar y ocultar son `fade`, `grow`, `draw`, `slide-left`, `slide-right`, `slide-up` y `slide-down`. Las curvas son `linear`, `in`, `out`, `smooth`, `back` o cuatro números.

### Las acciones de un paso

Estas son todas las acciones. Cada una es una línea debajo de un `step`.

| Quiero | Escribo | Formato | Lee |
|---|---|---|---|
| que viaje un paquete | `send pedido a -> b -> c [count: 3]` | 2 | [Caminos largos](scenes.md#caminos-largos-y-muchos-paquetes) |
| reproducir una animación | `play latido on api [times: 2]` | 2 | [Acciones](scenes.md#las-acciones-de-un-paso) |
| cambiar el aspecto | `set api [stroke: red, line: dashed]` | 2 | [Acciones](scenes.md#las-acciones-de-un-paso) |
| que aparezca una pieza, suave o rápido | `show api [with: grow, over: 600ms, ease: back]` | 2 | [Duración y suavidad](transitions.md#duración-y-suavidad) |
| que una pieza desaparezca | `hide api [with: fade]` | 2 | [Mostrar y ocultar](scenes.md#mostrar-y-ocultar) |
| contar un número | `count ventas 0 -> 900 [with: wheel]` | 3 | [Contar](scenes.md#cuenta-un-número) |
| escribir un texto | `write api "Pagado" [with: type]` | 3 | [Escribir](scenes.md#escribe-un-texto) |
| mover la vista | `camera api [zoom: 1.8]`, `camera follow pedido`, `camera all` | 3 | [Cámara](scenes.md#mueve-la-vista) |
| agregar una fila | `insert pedidos 1003, Bolso, 30, pagado` | 3 | [Acciones de datos](data.md#acciones-que-cambian-los-datos) |
| cambiar una fila | `update pedidos 1002 [estado: pagado]` | 3 | [Acciones de datos](data.md#acciones-que-cambian-los-datos) |
| quitar una fila | `delete pedidos 1002` | 3 | [Acciones de datos](data.md#acciones-que-cambian-los-datos) |
| marcar filas | `select pedidos [estado: pagado]` | 3 | [Acciones de datos](data.md#acciones-que-cambian-los-datos) |
| cambiar un paquete | `data pedido "POST /cobros" [id: 7]` | 3 | [Paquetes con campos](interaction.md#paquetes-con-campos) |
| cambiar un dato de un caso | `value stock 2` | 3 | [Datos vivos](interaction.md#datos-que-viven-en-el-dibujo) |
| correr un efecto | `run falla on api` | 4 | [Efectos](effects.md#dónde-correr-un-efecto) |

## Datos y toques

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

Todo esto necesita `format 3` o superior y funciona en un visor.

| Quiero | Escribo | Formato | Lee |
|---|---|---|---|
| algo que corre al tocar | `on tap api`, con acciones debajo | 3 | [Toca una pieza](interaction.md#toca-una-pieza) |
| botones con casos | `scenario caida "La base cayó" [expect: 503]` | 3 | [Escenarios](interaction.md#escenarios-varias-historias) |
| un valor en una etiqueta | `data stock: 3 [on: db]` | 3 | [Datos vivos](interaction.md#datos-que-viven-en-el-dibujo) |
| un valor sobre los paquetes | `data total: 46 [travels: true]` | 3 | [Datos vivos](interaction.md#datos-que-viven-en-el-dibujo) |
| abrir lo que lleva un mensaje | `a -> b [body: pedido]` | 3 | [Cuerpos](interaction.md#cuerpos-lo-que-lleva-un-mensaje) |
| campos que se abren en un paquete | `total: 46`, debajo de un `packet` | 3 | [Paquetes con campos](interaction.md#paquetes-con-campos) |
| un valor que nadie ve | `token: "abc" [private]` | 3 | [Valores privados](interaction.md#valores-privados) |

## Reutiliza nombres, páginas y paquetes

### Pon nombres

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
| un caso con su final | `scenario ok "Funciona" [expect: 201]` | 3 | [Escenarios](interaction.md#escenarios-varias-historias) |
| un texto que se repite | `value version "2.1"` y luego `{{version}}` | 4 | [Constantes](format4.md#constantes) |
| campos que se repiten | `template svc [tech: nestjs]` y luego `[as: svc]` | 4 | [Plantillas](format4.md#plantillas) |
| cómo aparece una pieza | `transition caida 700ms` y luego `[with: caida]` | 4 | [Tu propia transición](transitions.md#tu-propia-transición) |
| algunas acciones | `effect falla target` y luego `run falla on api` | 4 | [Efectos](effects.md) |
| todo lo anterior, para muchos archivos | `package acme/marca 1` | 4 | [Paquetes](packages.md) |

### Varias páginas

| Quiero | Escribo | Lee |
|---|---|---|
| un archivo con páginas | `page mapa "Mapa"`, con un diagrama indentado | [Primer archivo](pages.md#el-primer-archivo-con-páginas) |
| dibujar una página | `render(text, { page: 'plan' })` | [Elige la página](pages.md#elige-la-página) |
| pasar de una a otra | `viewer.showPage('plan')` | [Ir a una página](pages.md#pasa-de-una-página-a-otra) |
| los mismos estilos en todas (`format 2`) | escribirlos antes de la primera `page` | [Estilos compartidos](pages.md#estilos-para-todas-las-páginas) |

### Paquetes

| Quiero | Escribo | Lee |
|---|---|---|
| el mismo aspecto en muchos archivos | `package acme/marca 2 [license: "MIT"]` | [Haz tu propio paquete](packages.md#haz-tu-propio-paquete) |
| un archivo que tiene solo un paquete | `marca.oakpack` | [El archivo .oakpack](packages.md#el-archivo-oakpack) |
| una versión nueva | `package acme/marca 3` | [Versiones](packages.md#versiones) |
| publicarlo para otros | la comunidad del editor | [Comunidad](packages.md#compártelo-con-la-comunidad) |

## Úsalo en tu código

### En tu página web

| Quiero | Escribo | Lee |
|---|---|---|
| diagramas en una página, sin código | `<pre class="oak">` | [Una página web](getting-started.md#una-página-web-sin-herramientas) |
| un elemento de HTML | `<oak-diagram src="pedido.oak">` | [El elemento oak-diagram](getting-started.md#el-elemento-oak-diagram) |
| un diagrama que mi código cambia | `mount(place, text)` | [mount](api.md#mount) |
| todos los bloques de la página | `run()` | [run](api.md#run) |
| un componente de React | `<OakDiagram text={text} />` | [React](getting-started.md#react) |
| archivos y revisiones en Node | `validate(text, { lang: 'es' })` | [Revisar en CI](recipes.md#revisar-tus-archivos-oak-en-ci) |
| un solo archivo con todo | `oak-format/embedded` | [Plugins](recipes.md#poner-oak-dentro-de-un-plugin-de-un-solo-archivo) |
| ayuda mientras alguien escribe `.oak` | `oak-format/editor` | [Editores](recipes.md#ayudar-a-escribir-oak-en-tu-editor) |
| una IA que escriba diagramas | la hoja de referencia, como contexto | [Agentes de IA](recipes.md#dejar-que-un-agente-de-ia-escriba-oak) |

### Textos y archivos

| Quiero | Escribo | Lee |
|---|---|---|
| hacer el texto desde mis datos | `stringify(diagrama)` | [Tus propios datos](recipes.md#hacer-un-diagrama-con-tus-propios-datos) |
| el texto como objeto | `parse(text).data` | [API](api.md#parse) |
| los errores de un texto | `validate(text)` | [Errores](limits.md#leer-un-error) |
| un archivo SVG | `render(text)` | [Guardar un SVG](recipes.md#guardar-un-svg) |
| un SVG que se mueve | `render(text, { animated: true })` | [Reprodúcela](animation.md#reproduce-y-detén-una-animación) |
| un dibujo en un canvas | `paint(canvas, text)` | [API](api.md#paint) |

La biblioteca lee solo `.oak`.
