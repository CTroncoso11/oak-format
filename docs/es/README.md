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

## Empieza

1. [Primeros pasos](getting-started.md): pon un diagrama en una página.
2. [El lenguaje .oak](language.md): paso a paso, desde tres líneas.
3. [Hoja de referencia](cheat-sheet.md): todo en una página.

## Los trece tipos

| Tipo | Muestra |
|---|---|
| [flow](types/flow.md) | pasos y decisiones |
| [architecture](types/architecture.md) | sistemas y dónde viven |
| [sequence](types/sequence.md) | quién habla con quién, en orden |
| [er](types/er.md) | tablas y claves |
| [class](types/class.md) | clases y sus miembros |
| [state](types/state.md) | los estados de una cosa |
| [gantt](types/gantt.md) | tareas y fechas |
| [mindmap](types/mindmap.md) | una idea y sus ramas |
| [gitgraph](types/gitgraph.md) | ramas y uniones |
| [chart](types/chart.md) | números |
| [wireframe](types/wireframe.md) | bocetos de pantallas |
| [sankey](types/sankey.md) | cómo se reparte una cantidad |
| [topic](types/topic.md) | una cola de eventos y quién la lee |

## Sigue

- [Formato 4](format4.md): valores, plantillas, cadenas y estilos basados en estilos y paquetes
- [Efectos, transiciones y estallidos](effects.md)
- [Paquetes, `.oakpack` y quién gana](packages.md)
- [Estilos y colores](styles.md)
- [Íconos y tecnologías](icons.md)
- [Disposición: posiciones y rutas a mano](layout.md)
- [Formas libres, notas y comentarios](shapes-and-comments.md)
- [Varias páginas](pages.md)
- [Animación](animation.md)
- [Escenas: paquetes, animaciones propias y acciones](scenes.md)
- [Datos: tablas vivas, gráficos, medidores, mapas de calor y tiempos](data.md)
- [Toques, escenarios y cuerpos](interaction.md)

## Úsalo en tu código

- [Recetas](recipes.md): sitios Markdown, CI, tus propios datos, texto en vivo, archivos SVG, un camino paso a paso, agentes de IA.
- [Referencia de la API](api.md)
- [Límites y errores comunes](limits.md)
