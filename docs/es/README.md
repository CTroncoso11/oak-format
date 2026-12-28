# Documentación de oak-format

[English](../en/README.md)

`.oak` es un lenguaje pequeño: escribes unas pocas líneas y obtienes un diagrama. `oak-format` lo lee y lo dibuja.

```oak
architecture right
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

Un diagrama también puede mostrar [lo que pasa](scenes.md):

```oak animated
architecture right format 2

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

Y con un aspecto, una transición tuya y un efecto, cuenta [un cambio de versión](recipes.md#cambiar-de-versión-sin-corte):

```oak animated
architecture right format 4
iconColor brand

style .card [radius: 14, shadow: soft, weight: 1.8]
style .old [class: card, fill: "#f0eee9", stroke: "#8a8f94"]
style .new [class: card, fill: "#e4f3e9", stroke: "#2f7d46"]
style edge [weight: 2, color: teal]

transition rise 700ms
  at 0% [y: 44, scale: 0.9, opacity: 0, blur: 8]
motion cheer 1200ms [burst: 12, burstFigure: star, burstColor: amber, ripple: 2]
  at 35% [scale: 1.08, ease: out]
effect healthy target
  set target [glow: 14, weight: 3]
  play cheer on target

packet visit [color: amber, size: 14, trail]

users "Clientes" [icon: user, stereotype: "en la web", class: card]
lb "Entrada" [tech: nginx, class: card]
v1 "Tienda 1.8" [tech: docker, class: old]
v2 "Tienda 2.0" [tech: docker, class: new]
db "Pedidos" [tech: postgres, class: card]

users -> lb -> v1 -> db
lb -> v2 -> db

animate scene
  step : "Hoy todos usan la versión 1.8" hold 2500ms
    send visit users -> lb -> v1 -> db [count: 3, every: 300ms, over: 1600ms]
  step : "La versión 2.0 sube a su lado" hold 2200ms
    show v2 [with: rise]
      show lb -> v2 [with: draw]
      show v2 -> db [with: draw]
  step : "La primera visita sale bien" hold 2500ms
    send visit users -> lb -> v2 -> db [over: 1600ms]
      run healthy on v2
  step : "La versión 1.8 se va" hold 5s
    hide lb -> v1, v1 -> db [with: draw]
    hide v1 [with: rise, delay: 300ms]
      send visit users -> lb -> v2 -> db [count: 3, every: 300ms, over: 1600ms]
```

![Las visitas van a la versión 1.8 de una tienda; la versión 2.0 sube a su lado, lanza estrellas y anillos cuando llega la primera visita, y después la 1.8 se va](../images/es/recipes-release.svg)

## Empieza

1. [Todo lo que puedes hacer](everything.md): el mapa, con una línea de código para cada cosa.
2. [Primeros pasos](getting-started.md): pon un diagrama en una página.
3. [El lenguaje .oak](language.md): paso a paso, desde tres líneas.
4. [Hoja de referencia](cheat-sheet.md): todo en una página.

## Los trece tipos

| Tipo | Muestra |
|---|---|
| [flow](types/flow.md) | pasos y decisiones, actividad, diagramas de flujo, DFD y BPMN |
| [architecture](types/architecture.md) | sistemas y dónde viven, C4 y despliegue |
| [sequence](types/sequence.md) | quién habla con quién, en orden |
| [er](types/er.md) | tablas y claves, y notación de Chen |
| [class](types/class.md) | clases y sus miembros, casos de uso y componentes |
| [state](types/state.md) | los estados de una cosa |
| [gantt](types/gantt.md) | tareas y fechas |
| [mindmap](types/mindmap.md) | una idea y sus ramas |
| [gitgraph](types/gitgraph.md) | ramas y uniones |
| [chart](types/chart.md) | números |
| [wireframe](types/wireframe.md) | bocetos de pantallas |
| [sankey](types/sankey.md) | cómo se reparte una cantidad |
| [topic](types/topic.md) | una cola de eventos y quién la lee |

## Que se vea bien

- [Estilos y colores](styles.md)
- [Aspectos para copiar](looks.md)
- [Íconos y tecnologías](icons.md)
- [Disposición: posiciones y rutas a mano](layout.md)
- [Formas libres, notas y comentarios](shapes-and-comments.md)

## Que se mueva

- [Animación](animation.md)
- [Transiciones](transitions.md)
- [Efectos](effects.md)
- [Escenas: paquetes, animaciones propias y acciones](scenes.md)

## Datos y personas

- [Datos: tablas vivas, gráficos, medidores, mapas de calor y tiempos](data.md)
- [Toques, escenarios y cuerpos](interaction.md)

## Escribe menos y comparte

- [Formato 4: valores, plantillas, cadenas, estilos, paquetes, transiciones y efectos](format4.md)
- [Paquetes, `.oakpack` y quién gana](packages.md)
- [Varias páginas y enlaces entre ellas](pages.md)

## Úsalo en tu código

- [Recetas](recipes.md): sitios Markdown, CI, tus propios datos, texto en vivo, archivos SVG, escenas terminadas, agentes de IA.
- [Referencia de la API](api.md)
- [Límites y errores comunes](limits.md)
