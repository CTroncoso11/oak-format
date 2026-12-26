# Varias páginas

Un archivo puede tener muchos diagramas, uno en cada página.

```oak
pages "Tienda en línea"

page map "Mapa"
  architecture right
  web "Web" [tech: react]
  api "API" [tech: nestjs]
  web -> api

page plan "Plan"
  chart hbar
  unit "%"
  categories Web, API
  series Hecho 80, 55
```

![La primera página: el mapa de la tienda](../images/es/pages-first.svg)

1. La primera línea es `pages "Título"`. El título es opcional.
2. Cada `page id "Nombre"` tiene un diagrama completo indentado debajo, con su propia línea de tipo.

## Elige la página

Se dibuja una página a la vez. Si no dices cuál, sale la primera.

```ts
import { render } from 'oak-format';

export async function drawPlan(text: string): Promise<string> {
  const { svg } = await render(text, { page: 'plan' });
  return svg;
}
```

## Estilos para todas las páginas

Con `[format: 2]` en la primera línea, los [colores y estilos](styles.md#tus-propios-colores-y-estilos) que escribes antes de la primera `page` valen en todas las páginas. También tus [animaciones](scenes.md#tus-propias-animaciones), tus [paquetes](scenes.md#paquetes) y tus [íconos](icons.md#tus-propios-íconos).

```oak
pages "Tienda en línea" [format: 2]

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

Una página puede agregar los suyos. Si repite un nombre, el de la página ocupa el lugar del común: aquí `pay` es naranja por dentro y no tiene el borde grueso. `format` va solo en la línea `pages`.

## Páginas en otros archivos

El lenguaje también acepta `page id "Nombre" [file: "otro.oak"]`. La biblioteca no abre archivos, así que no puede dibujar una página así. Pon el diagrama dentro de la página.
