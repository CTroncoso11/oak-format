# Páginas

Un archivo puede tener muchos diagramas, uno en cada página: el mapa, después el detalle de cada parte, después el plan. Comparten su aspecto, y un visor pasa de una a otra.

- [El primer archivo con páginas](#el-primer-archivo-con-páginas)
- [Elige la página](#elige-la-página)
- [Pasa de una página a otra](#pasa-de-una-página-a-otra)
- [Transición entre páginas](#transición-entre-páginas)
- [Estilos para todas las páginas](#estilos-para-todas-las-páginas)
- [Páginas en otros archivos](#páginas-en-otros-archivos)
- [Límites y trampas](#límites-y-trampas)

## El primer archivo con páginas

```oak
pages "Tienda en línea" [format: 4]

page map "Mapa"
  architecture right
  web "Web" [tech: react]
  api "API" [tech: nestjs]
  db "Pedidos" [tech: postgres]
  web -> api
  api -> db

page plan "Plan"
  chart hbar
  unit "%"
  categories Web, API, Pedidos
  series Hecho 80, 55, 30
```

![La primera página: el mapa de la tienda, con una app web, una API y una base de datos](../images/es/pages-first.svg)

1. La primera línea es `pages "Título"`. El título es opcional. El formato de todas las páginas va ahí también: `[format: 4]`.
2. Cada `page id "Nombre"` tiene un diagrama completo indentado debajo, con su propia línea de tipo. Ahí va cualquier [tipo](README.md), y cada página puede ser de uno distinto.
3. El `id` es lo que usas para pedir una página. El nombre es para las personas, por ejemplo en las pestañas del [editor de Oak](https://editor.openarchkit.dev/).

Los ids de las cajas son de cada página. Dos páginas pueden tener una caja `api`, y son dos cajas distintas.

## Elige la página

Se dibuja una página a la vez. Si no dices cuál, se muestra la primera.

| Dónde | Cómo lo dices |
|---|---|
| `render`, `paint` | `render(text, { page: 'plan' })` |
| `mount` | `{ page: 'plan' }`, y después `viewer.showPage('plan')` |
| `run`, en un bloque de una página web | el atributo `data-page="plan"` en el bloque |
| `<oak-diagram>` | el atributo `page="plan"` |
| `OakDiagram` de React | la propiedad `page="plan"` |

Esto guarda una página como imagen:

```ts
import { render } from 'oak-format';

export async function drawPlan(text: string): Promise<string> {
  const { svg } = await render(text, { page: 'plan' });
  return svg;
}
```

Un id que no existe da la primera página, sin error. Si ves el mapa cuando pediste el plan, revisa el id.

## Pasa de una página a otra

El visor no tiene pestañas: tú pones los botones que tu página necesita, y ellos llaman a `showPage`. Esto escribe un botón para cada página:

```ts
import { mount } from 'oak-format';

const PAGES = [
  { id: 'map', name: 'Mapa' },
  { id: 'plan', name: 'Plan' },
];

export function withTabs(place: HTMLElement, tabs: HTMLElement, text: string): void {
  const viewer = mount(place, text);
  for (const { id, name } of PAGES) {
    const button = document.createElement('button');
    button.textContent = name;
    button.addEventListener('click', () => void viewer.showPage(id));
    tabs.append(button);
  }
}
```

Una caja también puede ser una puerta. Un diagrama no tiene una palabra para un enlace a una página, pero sí tiene [piezas que una persona puede tocar](interaction.md#toca-una-pieza), y tu programa sabe cuál se tocó. Dale a la caja el mismo id que a la página:

```oak
pages "Tienda en línea" [format: 4]

style .puerta [fill: "#fff1e8", stroke: "#c65a1e", weight: 3]
transition pages slide

page map "Mapa"
  architecture right
  web "Web" [tech: react]
  order "Pedidos" [tech: nestjs, stereotype: "toca para entrar", class: puerta]
  db "Datos" [tech: postgres]
  web -> order -> db
  on tap order
    set order [scale: 1.05]

page order "Dentro de Pedidos"
  flow right
  map "Volver al mapa" [class: puerta]
  pay "Pagar"
  pack "Empacar"
  send "Enviar"
  map -> pay [line: dotted]
  pay -> pack -> send
  on tap map
    set map [scale: 1.05]
```

![Una app web, un servicio de pedidos con un borde naranja grueso que dice toca para entrar, y una base de datos](../images/es/pages-doors.svg)

```ts
import { mount } from 'oak-format';

const PAGES = new Set(['map', 'order']);

export function withDoors(place: HTMLElement, text: string): void {
  const viewer = mount(place, text, {
    onTap: (id) => {
      if (PAGES.has(id)) void viewer.showPage(id);
    },
  });
}
```

- `on tap` pide al menos una acción debajo. Aquí la caja crece un poco.
- Funciona con el mouse, con un dedo y con el teclado.
- Dibuja siempre una puerta para volver. El visor no recuerda la página anterior.

## Transición entre páginas

Si no dices nada, la página nueva aparece de una vez. Con `[format: 4]`, una línea dice que se deslice, que aparezca de a poco o que se acerque:

```text
transition pages slide
```

Va antes de la primera `page`. Todas las formas, y cómo hacer la tuya, están en [Transiciones](transitions.md). Se ve solo en un visor, cuando cambia la página, y nunca si la persona pidió menos movimiento en su computador.

## Estilos para todas las páginas

Lo que escribes antes de la primera `page` vale para todas. Así un color se cambia en un solo lugar:

```oak
pages "Tienda en línea" [format: 4]

color marca "#c33c00"
style .critico [stroke: marca, weight: 2.4]

page map "Mapa"
  architecture right
  web "Web" [tech: react]
  api "API" [tech: nestjs, class: critico]
  web -> api

page order "Pedido"
  flow right
  style .critico [fill: marca]
  pay "Pagar" [class: critico]
  send "Enviar"
  pay -> send
```

![La primera página: la API tiene el borde naranja, del estilo que comparten las dos páginas](../images/es/pages-styles.svg)

| Formato | Puedes compartir |
|---|---|
| `[format: 2]` o superior | [`color` y `style`](styles.md#tus-propios-colores-y-estilos), [`motion`](scenes.md#tus-propias-animaciones), [`packet`](scenes.md#paquetes), [`icon`](icons.md#tus-propios-íconos) |
| `[format: 3]` o superior | también [`dataset`](data.md) y [`body`](interaction.md#cuerpos-lo-que-lleva-un-mensaje) |
| `[format: 4]` | también [`value`, `template`](format4.md), [`transition`](transitions.md), [`effect`](effects.md) y [`package`](packages.md) |

Una página puede agregar los suyos. Si repite un nombre, el de la página ocupa **todo** el lugar del común: aquí `pay` es naranja por dentro, y no tiene el borde grueso.

## Páginas en otros archivos

El lenguaje también acepta `page id "Nombre" [file: "otro.oak"]`. La biblioteca no abre archivos, así que no puede dibujar una página así. Pon el diagrama dentro de la página.

## Límites y trampas

- `format` va solo en la línea `pages`, y vale para todas las páginas. En la línea de una página es un error.
- Una línea común después de la primera `page` es un error: `Las definiciones comunes van antes de la primera página.`
- Dos páginas con el mismo id son un error, y también una página sin diagrama.
- `title`, `kicker` y `lead` son de cada diagrama, así que van dentro de su página.
- Las cajas no se comparten. Para tener la misma caja en dos páginas con el mismo aspecto, comparte una [plantilla](format4.md#plantillas).
- Un SVG tiene una página. Para guardarlas todas, llama a `render` una vez por cada id.
