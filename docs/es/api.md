# Referencia de la API

Todas las funciones de `oak-format`, con sus opciones, lo que devuelven y sus errores.

- [Opciones](#opciones)
- [parse](#parse)
- [validate](#validate)
- [stringify](#stringify)
- [render](#render)
- [mount](#mount)
- [run](#run)
- [paint](#paint)
- [El elemento oak-diagram](#el-elemento-oak-diagram)
- [React](#react)
- [Errores](#errores)
- [Tipos](#tipos)

| Función | De | A | Dónde |
|---|---|---|---|
| `parse` | texto | objeto y errores | navegador, Node |
| `validate` | texto | lista de problemas | navegador, Node |
| `stringify` | objeto | texto | navegador, Node |
| `render` | texto | SVG | navegador, Node |
| `mount` | texto | diagrama con zoom en tu página | navegador |
| `run` | los bloques de la página | lo mismo, en todos ellos | navegador |
| `paint` | texto | imagen en un canvas | navegador |

```ts
import { mount, OakError, paint, parse, render, run, stringify, validate } from 'oak-format';
import { OakDiagram } from 'oak-format/react';
```

Con la etiqueta script están en la variable `oak`: `oak.render(…)`.

## Opciones

| Opción | Valores | Sin ella | La usan |
|---|---|---|---|
| `lang` | `'es'`, `'en'` | el idioma de la página (`<html lang>`); si no, español | todas menos `stringify` |
| `theme` | `'light'`, `'dark'`, `'print'` | `'light'` | `render`, `paint`, `mount`, `run` |
| `background` | `'solid'`, `'transparent'` | `'solid'`, pero transparente en `render` y `paint` con el tema light | `render`, `paint`, `mount`, `run` |
| `page` | el id de una [página](pages.md) | la primera página | `render`, `paint`, `mount`, `run` |
| `animated` | `true`, `false` | `false` | `render`, `mount`, `run` |
| `controls` | `true`, `false` | `true` | `mount`, `run` |
| `interactive` | `true`, `false` | `true` | `mount`, `run` |
| `steady` | `true`, `false` | `true` | `mount`, `run` |
| `near` | los `places` de un dibujo anterior | nada | `render`, `paint`, `mount`, `run` |
| `onTap`, `onScenario`, `onBody` | una función | nada | `mount`, `run` |
| `selector` | un selector CSS | `pre.oak, pre > code.language-oak` | `run` |

- `lang` es el idioma de los errores, de los botones y de las palabras que un dibujo escribe solo. Si el diagrama tiene su propio `lang`, ese gana para sus palabras.
- `animated` reproduce el bloque [`animate`](animation.md) del diagrama. Si no hay, o si no tiene modo, las flechas corren; pero los pasos con [acciones](scenes.md) se reproducen como `scene`. Una flecha con su propio [`motion`](animation.md#una-flecha-que-se-mueve) o con su propio paquete lo conserva.
- `controls: false` oculta los botones, también los de los escenarios. `interactive: false` deja el diagrama quieto: sin zoom, sin arrastrar, sin botones y sin nada que tocar.
- `steady` deja las cajas cerca de donde estaban cuando cambia el texto. Con `steady: false`, cada texto se dibuja como si fuera el primero.
- `near` hace lo mismo en un dibujo que haces por tu cuenta. Mira [`render`](#render).
- `onTap`, `onScenario` y `onBody` te dicen [lo que hace una persona](interaction.md#sabe-lo-que-hace-una-persona-en-tu-código): el id de la pieza, cómo terminó el escenario, y el cuerpo con todo su texto.
- Una `page` que no existe da la primera página.
- El tema light tiene letras oscuras. Para un SVG o un canvas en una página oscura, escribe `theme: 'dark'` o `background: 'solid'`.

## parse

```ts
function parse(text: string, options?: TextOptions): ParseResult;
```

Lee el texto. Nunca lanza un error. Lo que está mal viene en `errors`.

```ts
import { parse } from 'oak-format';

const { data, errors } = parse(`flow format 4
a "Pedido"
b "Pagado"
a -> b`);
```

`data` es un objeto simple: `{ type: 'flow', nodes: […], edges: […] }`. Su tipo es `unknown`, así que revísalo antes de usarlo.

`parse` es rápida porque solo mira cómo está escrito el texto. No ve, por ejemplo, una conexión a un id que no existe. Para eso usa `validate`.

## validate

```ts
function validate(text: string, options?: TextOptions): Promise<OakProblem[]>;
```

Da todo lo que está mal, de una vez y en el orden del texto: la escritura, los campos y los nombres que no apuntan a nada. Una lista vacía significa que el diagrama se puede dibujar. En un archivo con varias páginas las mira todas.

```ts
import { validate } from 'oak-format';

export async function report(text: string): Promise<void> {
  const problems = await validate(text, { lang: 'es' });
  for (const { line, column, message } of problems) console.log(`${line}:${column} ${message}`);
}
```

Por ejemplo, `3:6 Conexión a → c: no existe el nodo "c".`

Cada problema está en la palabra exacta. `column` es donde empieza y `endColumn` es la columna después de su última letra, así que puedes subrayarla. Solo cuando nada está mal dibuja también el diagrama, por las pocas cosas que solo ve el dibujo.

## stringify

```ts
function stringify(data: unknown): string;
```

Escribe un objeto como texto `.oak`. Es lo contrario de `parse`. Lanza un `Error` si el objeto no es un diagrama.

```ts
import { parse, stringify } from 'oak-format';

const tidy = (text: string): string => stringify(parse(text).data);
```

Siempre escribe de la misma forma. Los comentarios con `#` se pierden.

En un objeto, los [colores y estilos](styles.md#tus-propios-colores-y-estilos) son los campos `format`, `colors` y `styles`: `{ type: 'flow', format: 4, colors: { marca: '#c33c00' }, styles: { '.critico': { order: 1, fill: 'marca' } }, … }`. `order` es el lugar del estilo: gana el mayor.

Lo que hace una [escena](scenes.md) está en los campos `packets`, `motions` e `icons`, y en `actions` de cada paso de `animate`. Una acción que espera a otra está en el `then` de esa otra. Los tiempos son milisegundos enteros:

```ts
import { parse } from 'oak-format';

const { data } = parse(`flow format 4
packet pedido "Pedido"
a "Tienda"
b "API"
a -> b
animate scene
  step : "Llega"
    send pedido a -> b [over: 1s]
      set b [fill: green]`);
```

Aquí `actions` es `[{ do: 'send', packet: 'pedido', path: ['a', 'b'], overMs: 1000, then: [{ do: 'set', on: 'b', look: { fill: 'green' } }] }]`.

Con `format 3` o superior están también los campos `datasets`, `bodies`, `taps`, `scenarios`, `traces` y `heat`. `parse` te muestra cómo es cada uno.

## render

```ts
function render(text: string, options?: RenderOptions): Promise<RenderResult>;
```

Da un SVG completo, con sus estilos dentro. Puedes poner varios en una página: no se tocan entre ellos. Si el texto está mal, rechaza con un [`OakError`](#errores).

En Node, el mismo texto da siempre el mismo SVG. Si pones ese SVG dos veces en una página, no ocultes el primero con `display: none`: el segundo pierde las puntas de sus flechas y sus sombras. En un navegador esto no pasa, porque cada llamada da otros nombres a sus partes.

```ts
import { render } from 'oak-format';

const { svg, width, height, warnings } = await render(`flow format 4
a "Pedido"
b "Pagado"
a -> b`, { theme: 'dark' });
```

`width` y `height` están en píxeles. Con `animated` y textos en los pasos, `height` cuenta también la franja de los textos. `warnings` tiene avisos sobre un dibujo que se hizo, pero que puede no ser como esperas. Casi siempre está vacía. Un [estilo o un color](styles.md#tus-propios-colores-y-estilos) que no existe da un aviso, con su línea, y el diagrama se dibuja sin él. Un paquete, una animación o una [acción](scenes.md) con un nombre malo también.

`places` dice dónde están las cajas, por id. Dáselos como `near` al siguiente dibujo del mismo diagrama, y las cajas que ya estaban se quedan cerca de su lugar. Una caja se mueve cuando deja espacio a una nueva, o cuando quedarse cruzaría muchas líneas.

```ts
import { render } from 'oak-format';

const before = await render(`flow format 4
a "Pedido"
b "Pagado"
a -> b`);

const after = await render(`flow format 4
a "Pedido"
b "Pagado"
c "Enviado"
a -> b -> c`, { near: before.places });
```

Funciona en los diagramas que Oak ordena: flow, architecture, er, class y state. En los demás, `places` está vacío.

## mount

```ts
function mount(element: Element, text: string, options?: MountOptions): OakViewer;
```

Muestra el diagrama dentro de `element`. Lo que el elemento tenía se quita. Si el texto está mal, el elemento muestra los errores.

También muestra el título, los textos y la leyenda del diagrama. Los estilos de tu página no lo tocan, y los suyos no tocan tu página.

Recibes el visor de inmediato, antes de que el dibujo esté listo:

| Método | Qué hace |
|---|---|
| `update(text)` | muestra otro texto; la promesa termina cuando está dibujado, o rechaza con un `OakError` |
| `showPage(id?)` | muestra otra [página](pages.md) del texto; sin id, la primera |
| `fit()` | muestra el diagrama entero, nunca más grande que su propio tamaño |
| `zoomTo(scale)` | hace zoom en el centro; `1` es el tamaño propio, `8` es el máximo |
| `play(preset?)` | empieza la animación: `'build'`, `'walkthrough'`, `'pulse'`, `'scene'`, o la del diagrama |
| `stop()` | termina la animación |
| `playScenario(id?)` | corre un [escenario](interaction.md#escenarios-varias-historias) por su id, o todos seguidos |
| `destroy()` | quita el diagrama; llámalo cuando quites el elemento |

`play('scene')` muestra el diagrama completo y reproduce las [acciones](scenes.md) de sus pasos. Sin acciones, solo ves los textos de los pasos, y lo que siempre se mueve.

Si `update` falla, el último dibujo bueno se queda, con los errores encima. Si lo llamas muchas veces seguidas, solo se dibuja el último texto. Es lo que quieres mientras una persona escribe. Las cajas se quedan cerca de donde estaban, así el dibujo no salta; con `steady: false` no lo hacen.

Para saber cuándo está listo el primer dibujo, llama a `update` con el mismo texto: no dibuja dos veces.

```ts
import { mount } from 'oak-format';

export async function show(place: HTMLElement, text: string): Promise<void> {
  const viewer = mount(place, text);
  await viewer.update(text);
  viewer.zoomTo(1);
}
```

## run

```ts
function run(options?: RunOptions): Promise<OakViewer[]>;
```

Cambia cada bloque de la página por un diagrama. La promesa termina cuando todos acabaron. No rechaza: un bloque que está mal muestra sus errores en su lugar.

Un bloque puede tener sus propias opciones, con `data-` antes del nombre. Ganan sobre las de `run`.

```html
<pre class="oak" data-theme="dark" data-controls="false">
flow right format 4
a "Pedido"
b "Pagado"
a -> b
</pre>
```

Cada bloque pasa a ser un `<div class="oak-diagram">` con el mismo `id`. Puedes llamar a `run()` otra vez cuando quieras: solo encuentra los bloques nuevos.

## paint

```ts
function paint(canvas: HTMLCanvasElement, text: string, options?: RenderOptions): Promise<PaintResult>;
```

Pinta el diagrama en un canvas, nítido en cualquier pantalla. El canvas toma el tamaño del dibujo y se achica si no hay espacio. Un canvas no se mueve, así que aquí `animated` no sirve.

```ts
import { paint } from 'oak-format';

export async function toPng(text: string): Promise<string> {
  const canvas = document.createElement('canvas');
  await paint(canvas, text, { background: 'solid' });
  return canvas.toDataURL('image/png');
}
```

## El elemento oak-diagram

`<oak-diagram>` toma el texto que tiene dentro, o la dirección de un archivo en `src`.

```html
<oak-diagram theme="dark" controls="false">
flow right format 4
a "Pedido"
b "Pagado"
a -> b
</oak-diagram>
```

Sus atributos son `src`, `theme`, `background`, `page`, `lang`, `controls`, `interactive`, `animated` y `steady`. `animated` solo significa sí. Escribe `controls="false"` para decir no.

Cuenta lo que hace una persona con tres eventos. El `detail` de cada uno está en `OakElementEvents`, y también llegan a los elementos de más arriba.

```ts
document.querySelector('oak-diagram')?.addEventListener('oak-scenario', (event) => {
  if (event instanceof CustomEvent) console.log(event.detail.id, event.detail.isAsExpected);
});
```

Los otros dos son `oak-tap` y `oak-body`.

Cuando cambia el texto o un atributo, se dibuja otra vez. Sin texto y sin `src` no muestra nada.

## React

```ts
interface OakDiagramProps extends MountOptions {
  text: string;
  className?: string;
  style?: CSSProperties;
}
```

`<OakDiagram text={text} />`. Un `text` nuevo se dibuja en el mismo lugar. Una opción nueva empieza el diagrama otra vez. Un `onTap`, `onScenario` u `onBody` nuevo no: toma el lugar del anterior.

## Errores

```ts
class OakError extends Error {
  readonly errors: readonly OakProblem[];
}
```

`errors` tiene los problemas del texto. Está **vacía** cuando el texto no tiene la culpa, por ejemplo cuando un archivo del paquete no cargó. Entonces lee `message`. Si hay problemas, `message` los tiene todos, uno por línea, con su línea y su columna.

```ts
import { OakError, render } from 'oak-format';

export async function draw(text: string): Promise<string> {
  try {
    return (await render(text)).svg;
  } catch (error) {
    if (error instanceof OakError && error.errors.length > 0) return `Línea ${error.errors[0]?.line}: ${error.errors[0]?.message}`;
    throw error;
  }
}
```

## Tipos

```ts
type OakTheme = 'light' | 'dark' | 'print';
type OakBackground = 'solid' | 'transparent';
type OakLang = 'es' | 'en';
type OakMotion = 'build' | 'walkthrough' | 'pulse' | 'scene';

interface OakProblem {
  line: number; // empieza en 1
  column: number; // empieza en 1
  endColumn?: number; // la columna después de la última letra de lo que está mal
  message: string;
}

interface TextOptions {
  lang?: OakLang;
}

interface OakBody {
  name: string;
  format: string;
  type?: string;
  title?: string;
  text: string;
}

interface OakScenarioResult {
  id: string;
  title?: string;
  answer?: string;
  expected?: string | number;
  isAsExpected?: boolean;
}

type OakPlaces = Readonly<Record<string, { x: number; y: number; width: number; height: number }>>;

interface RenderOptions extends TextOptions {
  theme?: OakTheme;
  background?: OakBackground;
  page?: string;
  animated?: boolean;
  near?: OakPlaces;
}

interface MountOptions extends RenderOptions {
  steady?: boolean;
  controls?: boolean;
  interactive?: boolean;
  onTap?: (id: string) => void;
  onScenario?: (result: OakScenarioResult) => void;
  onBody?: (body: OakBody) => void;
}

interface OakElementEvents {
  'oak-tap': { id: string };
  'oak-scenario': OakScenarioResult;
  'oak-body': OakBody;
}

interface RunOptions extends MountOptions {
  selector?: string;
}

interface ParseResult {
  data: unknown;
  errors: OakProblem[];
}

interface PaintResult {
  width: number;
  height: number;
  warnings: string[];
}

interface RenderResult extends PaintResult {
  svg: string;
  places: OakPlaces;
}

interface OakViewer {
  update(text: string): Promise<void>;
  showPage(page?: string): Promise<void>;
  fit(): void;
  zoomTo(scale: number): void;
  play(preset?: OakMotion): void;
  stop(): void;
  playScenario(id?: string): void;
  destroy(): void;
}
```

Todos vienen de `oak-format`. `OakDiagramProps` viene de `oak-format/react`.
