# Recetas

Código listo para tareas comunes: un sitio Markdown, tu CI, tus propios datos, un editor en vivo, archivos SVG y agentes de IA.

- [Mostrar cada bloque .oak de un sitio Markdown](#mostrar-cada-bloque-oak-de-un-sitio-markdown)
- [Revisar tus archivos .oak en CI](#revisar-tus-archivos-oak-en-ci)
- [Hacer un diagrama con tus propios datos](#hacer-un-diagrama-con-tus-propios-datos)
- [Dibujar mientras una persona escribe](#dibujar-mientras-una-persona-escribe)
- [Guardar un SVG](#guardar-un-svg)
- [Mostrar el camino de un pedido, paso a paso](#mostrar-el-camino-de-un-pedido-paso-a-paso)
- [Enviar un pedido como paquete](#enviar-un-pedido-como-paquete)
- [Mostrar una alarma que late](#mostrar-una-alarma-que-late)
- [Poner Oak dentro de un plugin de un solo archivo](#poner-oak-dentro-de-un-plugin-de-un-solo-archivo)
- [Dejar que un agente de IA escriba .oak](#dejar-que-un-agente-de-ia-escriba-oak)

## Mostrar cada bloque .oak de un sitio Markdown

Escribe el diagrama en un bloque marcado `oak`:

````markdown
```oak
flow right
draft "Borrador"
post "Publicado"
draft -> post
```
````

Casi todas las herramientas de Markdown lo convierten en `<pre><code class="language-oak">`. La biblioteca busca exactamente eso. Así que copias la carpeta `dist` a tu sitio como `oak`, y necesitas una línea en la plantilla de la página:

```html
<script src="/oak/oak-format.js"></script>
```

Si tu sitio cambia la página sin volver a cargarla, o si usas un empaquetador, llama a `run()` después de cada cambio:

```ts
import { run } from 'oak-format';

export async function drawPage(): Promise<void> {
  await run();
}
```

Solo encuentra los bloques que todavía no son diagramas, así que puedes llamarla muchas veces.

Para dibujar los diagramas **al construir el sitio**, de modo que la página no necesite ningún script, cambia antes los bloques por SVG:

```ts
import { render } from 'oak-format';

const BLOCK = /^```oak\r?\n([\s\S]*?)^```\r?$/gm;

export async function withDiagrams(markdown: string): Promise<string> {
  let page = markdown;
  for (const [block, text = ''] of markdown.matchAll(BLOCK)) {
    const { svg } = await render(text);
    page = page.replace(block, () => svg.replaceAll('\n', ' '));
  }
  return page;
}
```

Si tu sitio es oscuro, agrega `theme: 'dark'` o `background: 'solid'`.

## Revisar tus archivos .oak en CI

`check-oak.mjs` termina con error si un archivo está mal. Escribe el archivo, la línea y la columna.

```js
import { readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { validate } from 'oak-format';

const folder = process.argv[2] ?? '.';
const paths = await readdir(folder, { recursive: true });
let failed = false;

for (const path of paths.filter((name) => name.endsWith('.oak') && !name.includes('node_modules'))) {
  for (const { line, column, message } of await validate(await readFile(join(folder, path), 'utf8'))) {
    console.error(`${path}:${line}:${column} ${message}`);
    failed = true;
  }
}

process.exitCode = failed ? 1 : 0;
```

```yaml
- run: node check-oak.mjs docs
```

## Hacer un diagrama con tus propios datos

No unas textos a mano. Arma un objeto y deja que `stringify` escriba el texto. Él pone las comillas por ti.

```ts
import { stringify } from 'oak-format';

interface Service {
  id: string;
  name: string;
  uses: string[];
}

const services: Service[] = [
  { id: 'web', name: 'Tienda web', uses: ['api'] },
  { id: 'api', name: 'Pedidos "v2"', uses: [] },
];

export const text = stringify({
  type: 'architecture',
  direction: 'right',
  nodes: services.map(({ id, name }) => ({ id, title: name })),
  edges: services.flatMap(({ id, uses }) => uses.map((to) => ({ from: id, to }))),
});
```

El resultado es este texto:

```oak
architecture right

web "Tienda web"
api "Pedidos \"v2\""

web -> api
```

![Dos servicios de la lista](../images/es/recipes-data.svg)

Para conocer la forma del objeto de cualquier diagrama, escribe un ejemplo pequeño y míralo: `parse(text).data`.

## Dibujar mientras una persona escribe

```html
<textarea id="text" rows="8">flow right
a "Pedido"
b "Pagado"
a -> b</textarea>
<div id="diagram" style="height: 320px"></div>
<p id="problem" role="status"></p>
```

```ts
import { mount, OakError } from 'oak-format';

const area = document.querySelector<HTMLTextAreaElement>('#text');
const place = document.querySelector<HTMLElement>('#diagram');
const problem = document.querySelector<HTMLElement>('#problem');

if (area && place && problem) {
  const viewer = mount(place, area.value);
  area.addEventListener('input', () => {
    viewer.update(area.value).then(
      () => {
        problem.textContent = '';
      },
      (error: unknown) => {
        const first = error instanceof OakError ? error.errors[0] : undefined;
        problem.textContent = first ? `Línea ${first.line}: ${first.message}` : String(error);
      },
    );
  });
}
```

## Guardar un SVG

En Node, a un archivo:

```js
import { readFile, writeFile } from 'node:fs/promises';
import { render } from 'oak-format';

const { svg } = await render(await readFile('pedido.oak', 'utf8'), { background: 'solid' });
await writeFile('pedido.svg', svg);
```

En el navegador, como descarga:

```ts
import { render } from 'oak-format';

export async function download(text: string): Promise<void> {
  const { svg } = await render(text);
  const link = document.createElement('a');
  link.href = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' }));
  link.download = 'diagrama.svg';
  link.click();
  URL.revokeObjectURL(link.href);
}
```

El SVG lleva sus estilos dentro, así que funciona en un `<img>` y en un README. Para un archivo que se mueve, agrega `animated: true`.

## Mostrar el camino de un pedido, paso a paso

Dale un texto a cada paso y un punto a cada flecha:

```oak animated
architecture right
web "Web" [tech: react]
api "Pedidos" [tech: nestjs]
db "Datos" [tech: postgres]
queue "Cola" [icon: queue]
store "Bodega" [icon: warehouse]
web -> api : pedido nuevo [motion: dot]
api -> db : guarda [motion: dot]
api -> queue : pedido pagado [motion: dot]
queue -> store : retira [motion: dot]

animate walkthrough
  step web -> api : "1. Una persona envía el pedido"
  step api -> db : "2. Lo guardamos antes que nada"
  step api -> queue, queue -> store : "3. La bodega lo recibe" hold 4s
```

![La cámara va de un paso al siguiente, con un punto en las flechas y el texto del paso debajo](../images/es/recipes-path.svg)

`walkthrough` se acerca a cada paso y atenúa el resto. Cámbialo por `build` para empezar con la página vacía. Para un archivo que se mueve, usa `animated: true` como en la receta de arriba. Más en [Animación](animation.md).

## Enviar un pedido como paquete

En la receta de arriba se mueven las flechas. Aquí viaja algo: el pedido va, el recibo vuelve, y luego salen tres cajas.

```oak animated
architecture right format 2

packet pedido "Pedido" [shape: pill, color: amber, size: 20]
packet recibo "Pagado" [shape: pill, color: green, size: 20]
packet caja [icon: container, shape: square, color: teal, size: 26]

motion latido 500ms
  at 40% [scale: 1.08]

shop "Tienda" [tech: react]
orders "Pedidos" [tech: nestjs]
bank "Banco" [icon: lock]
store "Bodega" [icon: warehouse]
shop -> orders
orders -> bank
orders -> store

animate scene
  step : "1. Una persona compra"
    send pedido shop -> orders [over: 1200ms]
      play latido on orders
  step : "2. El banco dice que sí"
    send pedido orders -> bank
      send recibo bank -> orders [delay: 300ms]
        set orders [stroke: green, weight: 3]
  step : "3. Salen tres cajas" hold 4s
    send caja orders -> store [count: 3, every: 400ms]
      play latido on store
```

![Un pedido viaja de la tienda al servicio de pedidos y al banco; vuelve un recibo, un borde se pone verde y tres paquetes van a la bodega](../images/es/recipes-packets.svg)

Para hacerlo tuyo, cambia primero las cajas y luego los nombres de cada `send`. Entre dos piezas tiene que haber una conexión, o no viaja nada. Más en [Escenas](scenes.md).

## Mostrar una alarma que late

Una sombra que crece y se va parece una alarma. Late cuatro veces, un aviso va a la persona de turno, y luego todo queda en calma:

```oak animated
architecture right format 2

motion alarma 800ms
  at 0% [shadowColor: red, shadowX: 0, shadowY: 0, shadowBlur: 0, shadowOpacity: 0.9]
  at 100% [shadowColor: red, shadowX: 0, shadowY: 0, shadowBlur: 40, shadowOpacity: 0, ease: out]

packet aviso [icon: bell, color: red, size: 26]

api "API" [tech: nestjs]
db "Pedidos" [tech: postgres]
person "Ana" [icon: user, stereotype: "de turno"]
api -> db : SQL
db -> person : avisa

animate scene
  step : "La base de datos no responde"
    set db [stroke: red, weight: 3]
    play alarma on db [times: 4]
  step : "Ana recibe el aviso"
    play alarma on db [times: 3]
    send aviso db -> person [over: 1200ms]
      play alarma on person
  step : "Ella la vuelve a encender" hold 3s
    set db [stroke: green, over: 500ms]
```

![Una caja con una sombra roja que crece una y otra vez; una campana viaja hasta Ana, y al final el borde de la caja se pone verde](../images/es/recipes-alarm.svg)

Para una alarma que nunca para, escríbela en la pieza: `db "Pedidos" [tech: postgres, motion: alarma]`. Entonces no necesitas pasos, solo la línea `animate scene`.

Una persona que pide menos movimiento no ve la alarma. Si el peligro es parte del diagrama y no solo de la historia, escribe también `[status: risk]` en la caja.

## Poner Oak dentro de un plugin de un solo archivo

Algunas aplicaciones reciben un plugin como un único script: Obsidian, por ejemplo. `oak-format/embedded` lleva dentro las partes y el motor de orden. Solo los íconos van aparte:

```ts
import { close, mount, type OakViewer } from 'oak-format/embedded';

export const show = (place: HTMLElement, text: string): OakViewer => mount(place, text);

export const switchOff = (): void => close();
```

- Tiene `parse`, `validate`, `stringify`, `render`, `mount` y `paint`. No tiene `run` ni `<oak-diagram>`.
- `close()` detiene los workers. Llámala cuando la aplicación apague tu plugin.
- Pesa 3 MB, así que no la uses en una página web: `oak-format` solo descarga lo que cada diagrama necesita.
- Los íconos llegan desde jsDelivr cuando un diagrama los necesita. Cada archivo se revisa con su SHA-256 y se lee como datos. Si uno no llega, el dibujo tiene un ícono genérico y lo dice en `warnings`.
- `loadIconsWith` cambia de dónde vienen los íconos, e `iconFiles` los lista todos. Con las dos, tu aplicación puede guardarlos y funcionar sin conexión.

## Dejar que un agente de IA escriba .oak

Dale tres cosas:

1. La [hoja de referencia](cheat-sheet.md), completa. Es corta.
2. La página del tipo que quieres, por ejemplo [sequence](types/sequence.md).
3. Estas reglas:

```text
Responde con un solo diagrama .oak y nada más.
La primera línea es el tipo.
Una conexión por línea, con espacios alrededor de la flecha.
Pon cada texto entre comillas. Pon los colores como "#2f6db5" entre comillas.
Usa solo los campos de la hoja de referencia. No escribas posiciones.
Usa 12 piezas como máximo. Si necesitas más, haz varias páginas.
```

Después revisa lo que escribió. Si hay errores, devuélveselos. Los mensajes dicen cómo corregir cada línea, así que una vuelta más suele bastar.

```ts
import { validate } from 'oak-format';

type Ask = (prompt: string) => Promise<string>;

export async function diagramFrom(ask: Ask, prompt: string, turns = 3): Promise<string> {
  let text = await ask(prompt);
  for (let turn = 1; turn < turns; turn += 1) {
    const problems = await validate(text);
    if (problems.length === 0) return text;
    const list = problems.map(({ line, column, message }) => `${line}:${column} ${message}`).join('\n');
    text = await ask(`${prompt}\n\nEscribiste:\n${text}\n\nCorrige estos errores:\n${list}`);
  }
  return text;
}
```

`ask` es una función tuya: envía un texto al modelo que usas y devuelve la respuesta.
