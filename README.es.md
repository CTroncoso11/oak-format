# oak-format

[English](https://openarchkit.dev/docs/)

`.oak` es un lenguaje pequeño para diagramas. Escribes unas líneas de texto y obtienes un dibujo. `oak-format` es el motor: lee el texto, lo revisa y lo dibuja en cualquier página web o en Node.

![Suben las visitas de una tienda, su base de datos se cae, la persona de guardia recibe la alarma y pasa el tráfico a la réplica](https://raw.githubusercontent.com/CTroncoso11/oak-format/main/gallery/black-friday.svg)

Esa imagen es [un archivo de texto](https://github.com/CTroncoso11/oak-format/blob/main/gallery/black-friday.oak): los medidores, la alarma y los paquetes son parte del lenguaje. Empieza con algo más pequeño.

Escribes esto, y obtienes la imagen de abajo:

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

![Una tienda en línea con una web y un servicio de pedidos, su base de datos, y un banco fuera](https://openarchkit.dev/docs/images/es/readme.svg)

Nunca dices dónde va cada cosa. El motor las coloca.

Y un diagrama puede mostrar lo que pasa. Aquí un pedido viaja al banco, y la respuesta vuelve:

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

![Una etiqueta que dice Pedido viaja de la tienda al banco, el banco se pone verde, y una etiqueta que dice Pagado vuelve](https://openarchkit.dev/docs/images/es/readme-packet.svg)

En tu página espera su botón de reproducir. Para que empiece de inmediato, escribe `<pre class="oak" data-animated>`. En código es `render(texto, { animated: true })`. Más en [Reprodúcela](https://openarchkit.dev/es/docs/animation/#reproduce-y-detén-una-animación).

## Galería

Todos son texto, y casi todos se mueven. Copia uno y cámbialo. Están en inglés.

**Datos que cambian.** El mensaje se abre, la tabla recibe una fila, y los gráficos y el contador la siguen. [Texto](https://github.com/CTroncoso11/oak-format/blob/main/gallery/live-order.oak)

![Un pedido entra a la API y se guarda, y cambian la tabla, dos gráficos y un contador](https://raw.githubusercontent.com/CTroncoso11/oak-format/main/gallery/live-order.svg)

**Del clic a tu puerta.** Paquetes con sus propios íconos y colores, y tu propio SVG dentro de una caja. [Texto](https://github.com/CTroncoso11/oak-format/blob/main/gallery/parcel.oak)

![Un pedido se paga y se prepara, y tres cajas viajan en camión a una casa](https://raw.githubusercontent.com/CTroncoso11/oak-format/main/gallery/parcel.svg)

**Una versión nueva, sin cortes.** Las piezas aparecen, toman el tráfico y desaparecen. [Texto](https://github.com/CTroncoso11/oak-format/blob/main/gallery/deploy.oak)

![La versión 2 aparece junto a la 1, toma su tráfico, y la versión 1 desaparece](https://raw.githubusercontent.com/CTroncoso11/oak-format/main/gallery/deploy.svg)

**Lo que lleva cada mensaje.** Una persona abre un mensaje y lee su JSON, su SQL o su XML. [Texto](https://github.com/CTroncoso11/oak-format/blob/main/gallery/payment.oak)

![Un pedido, un cobro y un recibo viajan entre un cliente, una API, una base de datos y un banco](https://raw.githubusercontent.com/CTroncoso11/oak-format/main/gallery/payment.svg)

**Eventos y quién los lee.** Un grupo se detiene, se atrasa y se pone al día. [Texto](https://github.com/CTroncoso11/oak-format/blob/main/gallery/events.oak)

![Entran eventos a tres particiones mientras dos grupos los leen](https://raw.githubusercontent.com/CTroncoso11/oak-format/main/gallery/events.svg)

**Cuatro compras, cuatro respuestas.** Cada escenario tiene su botón. Aquí está en Obsidian: [Texto](https://github.com/CTroncoso11/oak-format/blob/main/gallery/checkout.oak)

![Una nota de Obsidian con los botones de cuatro escenarios, mientras uno se reproduce](https://raw.githubusercontent.com/CTroncoso11/oak-obsidian/main/screenshots/desktop-3.png)

**Por dónde va el dinero, y dónde se siente lento.** Un [diagrama Sankey](https://github.com/CTroncoso11/oak-format/blob/main/gallery/money.oak) y un [mapa de calor](https://github.com/CTroncoso11/oak-format/blob/main/gallery/slow.oak) sobre una arquitectura.

![El dinero va de anuncios, búsquedas y correo a pagado, pendiente y rechazado](https://raw.githubusercontent.com/CTroncoso11/oak-format/main/gallery/money.svg)

![Una arquitectura donde los servicios más lentos tienen el color más fuerte](https://raw.githubusercontent.com/CTroncoso11/oak-format/main/gallery/slow.svg)

## Integraciones

oak-format es el motor de todas: el mismo texto dibuja la misma imagen en todas partes.

| Dónde | Estado |
|---|---|
| [Obsidian](https://community.obsidian.md/plugins/oak-diagrams) | **Listo**: el plugin [Oak Diagrams](https://github.com/CTroncoso11/oak-obsidian) dibuja bloques `oak` y archivos `.oak`, en escritorio y móvil |
| Páginas web, React y Node | **Listo**: en este paquete, mira [Primeros pasos](https://openarchkit.dev/es/docs/getting-started/) |
| Sitios Markdown y CI | **Listo**: mira [Recetas](https://openarchkit.dev/es/docs/recipes/) |
| [VS Code](https://marketplace.visualstudio.com/items?itemName=ctroncoso.oak-diagrams) | **Listo**: la extensión [Oak Diagrams](https://github.com/CTroncoso11/oak-vscode) muestra el dibujo al lado del texto |
| Notion | **Listo** desde el [editor](https://editor.openarchkit.dev): pegas el link del diagrama con `/embed` |
| Confluence y Jira | Planeado. Necesitan una compilación sin las piezas que vienen de draw.io, porque su licencia no las permite ahí |

Cómo se instala cada una: [Integraciones](https://openarchkit.dev/es/docs/integrations/). ¿Necesitas otra? [Abre un issue](https://github.com/CTroncoso11/oak-format/issues). Para hacer la tuya, empieza con [un plugin de un solo archivo](https://openarchkit.dev/es/docs/recipes/#poner-oak-dentro-de-un-plugin-de-un-solo-archivo). Para errores, sugerencias y colores mientras alguien escribe, usa [`oak-format/editor`](https://openarchkit.dev/es/docs/recipes/#ayudar-a-escribir-oak-en-tu-editor).

## Inicio rápido

```sh
npm install oak-format
```

Para una página sin herramientas, copia la carpeta `node_modules/oak-format/dist` a tu sitio con el nombre `oak` y escribe una página:

```html
<!doctype html>
<html lang="es">
  <meta charset="utf-8">
  <pre class="oak">
flow right format 4
order "Tomar el pedido"
pay "Cobrar la tarjeta"
order -> pay
  </pre>
  <script src="oak/oak-format.js"></script>
</html>
```

Abre la página desde un servidor web, no como archivo. Para probar en tu computador basta `npx serve` en la carpeta de la página.

En código:

```ts
import { render } from 'oak-format';

const { svg } = await render(`flow right format 4
order "Tomar el pedido"
pay "Cobrar la tarjeta"
order -> pay`);
```

npm, React, el elemento `<oak-diagram>` y Node: mira [Primeros pasos](https://openarchkit.dev/es/docs/getting-started/).

## Qué puede dibujar

| Flujo | Git | Mapa mental |
|:---:|:---:|:---:|
| [![Flujo](https://openarchkit.dev/docs/images/es/type-flow.svg)](https://openarchkit.dev/es/docs/types/flow/) | [![Git](https://openarchkit.dev/docs/images/es/type-gitgraph.svg)](https://openarchkit.dev/es/docs/types/gitgraph/) | [![Mapa mental](https://openarchkit.dev/docs/images/es/type-mindmap.svg)](https://openarchkit.dev/es/docs/types/mindmap/) |

| Wireframe | Gráfico | Gantt |
|:---:|:---:|:---:|
| [![Wireframe](https://openarchkit.dev/docs/images/es/type-wireframe.svg)](https://openarchkit.dev/es/docs/types/wireframe/) | [![Gráfico](https://openarchkit.dev/docs/images/es/type-chart-donut.svg)](https://openarchkit.dev/es/docs/types/chart/) | [![Gantt](https://openarchkit.dev/docs/images/es/type-gantt.svg)](https://openarchkit.dev/es/docs/types/gantt/) |

[Flujo](https://openarchkit.dev/es/docs/types/flow/) · [arquitectura](https://openarchkit.dev/es/docs/types/architecture/) · [secuencia](https://openarchkit.dev/es/docs/types/sequence/) · [ER](https://openarchkit.dev/es/docs/types/er/) · [clases](https://openarchkit.dev/es/docs/types/class/) · [estados](https://openarchkit.dev/es/docs/types/state/) · [Gantt](https://openarchkit.dev/es/docs/types/gantt/) · [mapa mental](https://openarchkit.dev/es/docs/types/mindmap/) · [git](https://openarchkit.dev/es/docs/types/gitgraph/) · [gráfico](https://openarchkit.dev/es/docs/types/chart/) · [wireframe](https://openarchkit.dev/es/docs/types/wireframe/) · [sankey](https://openarchkit.dev/es/docs/types/sankey/) · [topic](https://openarchkit.dev/es/docs/types/topic/)

Todos pueden aparecer [paso a paso](https://openarchkit.dev/es/docs/animation/), con un texto para cada paso. Y una [escena](https://openarchkit.dev/es/docs/scenes/) dice qué viaja y qué cambia, como en el ejemplo de arriba.

## Qué puede hacer una persona en él

| En el archivo | En tu página |
|---|---|
| [`on tap api`](https://openarchkit.dev/es/docs/interaction/#toca-una-pieza) | un toque, un clic o Enter sobre la pieza muestra lo que hace |
| [`scenario`](https://openarchkit.dev/es/docs/interaction/#escenarios-varias-historias) | una persona elige un caso y ve si termina como se esperaba |
| [`body`](https://openarchkit.dev/es/docs/interaction/#cuerpos-lo-que-lleva-un-mensaje) | un toque en la flecha abre el JSON, el SQL o el CSV como texto, árbol o tabla; los valores privados son `•••` |
| [`heat … time`](https://openarchkit.dev/es/docs/data/#un-mapa-de-calor) | un deslizador va de un momento a otro |
| [`dataset`](https://openarchkit.dev/es/docs/data/) | tablas vivas, gráficos y medidores cambian mientras corre la escena |

Necesitan `format 3` o superior en la primera línea. Su código se carga solo con el primer diagrama que los usa.

## Compilar y probar

Este repositorio es la casa del código que lee y dibuja `.oak`. Desde un clon:

```sh
npm ci
npm run build
npm run check
```

`npm run engine:watch -- <carpeta>` vigila el motor y escribe su compilación en `node_modules/oak-format` de esa carpeta.

`oak-format/engine/*` es para el editor de Oak. No promete seguir igual entre versiones.

## Documentación

- [Primeros pasos](https://openarchkit.dev/es/docs/getting-started/)
- [El lenguaje .oak](https://openarchkit.dev/es/docs/language/), paso a paso
- [Formato 4](https://openarchkit.dev/es/docs/format4/): valores, plantillas, cadenas y paquetes
- [Efectos, transiciones y estallidos](https://openarchkit.dev/es/docs/effects/)
- [Paquetes](https://openarchkit.dev/es/docs/packages/)
- [Datos](https://openarchkit.dev/es/docs/data/), y [toques, escenarios y cuerpos](https://openarchkit.dev/es/docs/interaction/)
- [Hoja de referencia](https://openarchkit.dev/es/docs/cheat-sheet/): el lenguaje en una página
- [Recetas](https://openarchkit.dev/es/docs/recipes/): sitios Markdown, CI, tus propios datos, archivos SVG, un camino paso a paso, agentes de IA
- [Referencia de la API](https://openarchkit.dev/es/docs/api/)
- [Límites y errores](https://openarchkit.dev/es/docs/limits/)
- [Todo lo demás](https://openarchkit.dev/es/docs/)

## Licencia

oak-format es de código abierto, con la licencia [Apache-2.0](https://www.apache.org/licenses/LICENSE-2.0): úsalo, cámbialo y ponlo en tus productos, también en los que vendes. Si le das una copia a otras personas, deja los archivos `LICENSE` y `NOTICE`, y di qué cambiaste. Tus diagramas son tuyos y no necesitan atribución.

El editor de [Oak](https://openarchkit.dev) es otro programa, open-arch-kit, con la licencia PolyForm Shield 1.0.0. Vive en otro repositorio.

El trabajo de otras personas que va adentro, con sus licencias, está en `dist/THIRD_PARTY.md`. Los íconos de marcas y productos son de sus dueños. Las formas que vienen de draw.io no pueden ir en productos de Atlassian (Jira, Confluence).
