# oak-format

[English](https://openarchkit.dev/docs/)

`.oak` es un lenguaje pequeño para diagramas. Escribes unas líneas de texto y obtienes un dibujo. `oak-format` es el motor: lee el texto, lo revisa y lo dibuja en cualquier página web o en Node.

Escribes esto, y obtienes la imagen de abajo:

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

![Una tienda en línea con una web y un servicio de pedidos, su base de datos, y un banco fuera](https://openarchkit.dev/docs/images/es/readme.svg)

Nunca dices dónde va cada cosa. El motor las coloca.

Y un diagrama puede mostrar lo que pasa. Aquí un pedido viaja al banco, y la respuesta vuelve:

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

![Una etiqueta que dice Pedido viaja de la tienda al banco, el banco se pone verde, y una etiqueta que dice Pagado vuelve](https://openarchkit.dev/docs/images/es/readme-packet.svg)

En tu página espera su botón de reproducir. Para que empiece de inmediato, escribe `<pre class="oak" data-animated>`. En código es `render(texto, { animated: true })`. Más en [Reprodúcela](https://openarchkit.dev/es/docs/animation/#reprodúcela).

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
flow right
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

const { svg } = await render(`flow right
order "Tomar el pedido"
pay "Cobrar la tarjeta"
order -> pay`);
```

npm, React, el elemento `<oak-diagram>` y Node: mira [Primeros pasos](https://openarchkit.dev/es/docs/getting-started/).

## Qué puede dibujar

[Flujo](https://openarchkit.dev/es/docs/types/flow/) · [arquitectura](https://openarchkit.dev/es/docs/types/architecture/) · [secuencia](https://openarchkit.dev/es/docs/types/sequence/) · [ER](https://openarchkit.dev/es/docs/types/er/) · [clases](https://openarchkit.dev/es/docs/types/class/) · [estados](https://openarchkit.dev/es/docs/types/state/) · [Gantt](https://openarchkit.dev/es/docs/types/gantt/) · [mapa mental](https://openarchkit.dev/es/docs/types/mindmap/) · [git](https://openarchkit.dev/es/docs/types/gitgraph/) · [gráfico](https://openarchkit.dev/es/docs/types/chart/) · [wireframe](https://openarchkit.dev/es/docs/types/wireframe/) · [sankey](https://openarchkit.dev/es/docs/types/sankey/) · [topic](https://openarchkit.dev/es/docs/types/topic/)

Todos pueden aparecer [paso a paso](https://openarchkit.dev/es/docs/animation/), con un texto para cada paso. Y una [escena](https://openarchkit.dev/es/docs/scenes/) dice qué viaja y qué cambia, como en el ejemplo de arriba.

## Qué puede hacer una persona en él

| En el archivo | En tu página |
|---|---|
| [`on tap api`](https://openarchkit.dev/es/docs/interaction/#toca-una-pieza) | un toque, un clic o Enter sobre la pieza muestra lo que hace |
| [`scenario`](https://openarchkit.dev/es/docs/interaction/#escenarios) | una persona elige un caso y ve si termina como se esperaba |
| [`body`](https://openarchkit.dev/es/docs/interaction/#cuerpos-lo-que-lleva-un-mensaje) | un toque en la flecha abre el JSON, el SQL o el CSV como texto, árbol o tabla; los valores privados son `•••` |
| [`heat … time`](https://openarchkit.dev/es/docs/data/#un-mapa-de-calor) | un deslizador va de un momento a otro |
| [`dataset`](https://openarchkit.dev/es/docs/data/) | tablas vivas, gráficos y medidores cambian mientras corre la escena |

Necesitan `format 3` en la primera línea. Su código se carga solo con el primer diagrama que los usa.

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
- [Datos](https://openarchkit.dev/es/docs/data/), y [toques, escenarios y cuerpos](https://openarchkit.dev/es/docs/interaction/)
- [Hoja de referencia](https://openarchkit.dev/es/docs/cheat-sheet/): el lenguaje en una página
- [Recetas](https://openarchkit.dev/es/docs/recipes/): sitios Markdown, CI, tus propios datos, archivos SVG, un camino paso a paso, agentes de IA
- [Referencia de la API](https://openarchkit.dev/es/docs/api/)
- [Límites y errores comunes](https://openarchkit.dev/es/docs/limits/)
- [Todo lo demás](https://openarchkit.dev/es/docs/)

## Licencia

oak-format es de código abierto, con la licencia [Apache-2.0](https://www.apache.org/licenses/LICENSE-2.0): úsalo, cámbialo y ponlo en tus productos, también en los que vendes. Si le das una copia a otras personas, deja los archivos `LICENSE` y `NOTICE`, y di qué cambiaste. Tus diagramas son tuyos y no necesitan ningún aviso.

El editor de [Oak](https://openarchkit.dev) es otro programa, open-arch-kit, con la licencia PolyForm Shield 1.0.0. Vive en otro repositorio.

El trabajo de otras personas que va adentro, con sus licencias, está en `dist/THIRD_PARTY.md`. Los íconos de marcas y productos son de sus dueños. Los que vienen de draw.io no pueden ir en productos de Atlassian (Jira, Confluence).
