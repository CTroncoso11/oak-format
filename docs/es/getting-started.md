# Primeros pasos

Pon tu primer diagrama en una página: con una etiqueta script, con npm, en React o en Node.

- [Pruébalo sin instalar](#pruébalo-sin-instalar)
- [Instala la biblioteca](#instala-la-biblioteca)
- [Una página web, sin herramientas](#una-página-web-sin-herramientas)
- [El elemento oak-diagram](#el-elemento-oak-diagram)
- [Con npm y un empaquetador](#con-npm-y-un-empaquetador)
- [React](#react)
- [Node](#node)
- [Elige la forma de usarlo](#elige-la-forma-de-usarlo)

## Pruébalo sin instalar

Abre el [editor de Oak](https://editor.openarchkit.dev). Puedes entrar como invitado, sin una cuenta. Pega el texto de cualquier ejemplo de esta guía y cámbialo: el dibujo sigue lo que escribes. Después vuelve aquí para ponerlo en tu página.

## Instala la biblioteca

```sh
npm install oak-format
```

- **Para un proyecto con npm**, eso es todo.
- **Para una página sin herramientas**, copia la carpeta `node_modules/oak-format/dist` completa a tu sitio. Aquí la llamamos `oak`.

`dist` tiene muchos archivos, pero una página no los carga todos. Toma el motor cuando hay un diagrama, y un archivo de íconos cuando un diagrama usa ese ícono. Deja los archivos juntos: se buscan entre ellos por su nombre.

## Una página web, sin herramientas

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

![Dos cajas, Tomar el pedido y Cobrar la tarjeta, unidas por una flecha](../images/es/start-page.svg)

En tu página también ves una leyenda debajo del dibujo. Aquí dice «Acción». Para ocultarla, agrega la línea `legend off`.

El script cambia cada `<pre class="oak">` por un diagrama. También toma `<pre><code class="language-oak">`, que es lo que escriben las herramientas de Markdown.

Tres cosas que debes saber:

1. **Usa un servidor web.** La página no funciona si la abres como archivo. Para probar, corre `npx serve` en su carpeta. En un proyecto Vite, pon la carpeta `oak` dentro de `public`, o importa el paquete como se ve [más abajo](#con-npm-y-un-empaquetador).
2. **`<html lang="es">` importa.** Da el idioma de los botones y de los errores. Sin él también están en español; con `en` están en inglés.
3. **Las opciones van en el bloque**, con `data-` antes del nombre: `<pre class="oak" data-theme="dark">`. La [API](api.md#opciones) tiene la lista.

Una persona puede arrastrar el diagrama, acercarlo con dos dedos o con Ctrl (⌘ en un Mac) y la rueda, y usar los botones. Con el teclado: flechas, `+`, `-` y `0`.

Si algo del texto puede [moverse](animation.md), el diagrama tiene además un botón para reproducirlo. Para que se mueva desde el principio, escribe `<pre class="oak" data-animated>`.

El script también crea la variable `oak`, con todas las funciones. Para decidir tú cuándo dibujar, agrega `data-manual`:

```html
<div id="here"></div>
<script src="oak/oak-format.js" data-manual></script>
<script>
  oak.mount(document.querySelector('#here'), `flow right format 4
a "Pedido"
b "Pagado"
a -> b`);
</script>
```

## El elemento oak-diagram

El mismo script te da el elemento `<oak-diagram>`. Escribe el texto dentro:

```html
<oak-diagram theme="dark">
flow right format 4
a "Pedido"
b "Pagado"
a -> b
</oak-diagram>
```

O déjalo en un archivo:

```html
<oak-diagram src="diagramas/pedido.oak"></oak-diagram>
```

Se dibuja otra vez cuando cambia el texto, el `src` o una opción. Aquí las opciones van sin `data-`.

En HTML, escribe `<` como `&lt;` y `&` como `&amp;`. Por ejemplo, `A &lt;|-- B` en un diagrama de clases.

## Con npm y un empaquetador

`mount` pone un diagrama en un elemento de tu página, con zoom y botones:

```ts
import { mount } from 'oak-format';

const place = document.querySelector<HTMLElement>('#diagram');
if (place) {
  mount(place, `flow right format 4
a "Pedido"
b "Pagado"
a -> b`);
}
```

- Para cambiar todos los bloques de la página, como hace el script, llama a `run()`.
- El import también define `<oak-diagram>`.
- El diagrama toma el ancho de su elemento. Si el elemento tiene un alto, también lo toma. Si no, es tan alto como el dibujo.

Con Vite, webpack o Next.js no hay nada que configurar. El motor y los íconos quedan en sus propios archivos, y una página los carga solo cuando un diagrama los necesita.

## React

```tsx
import { OakDiagram } from 'oak-format/react';

const text = `flow right format 4
a "Pedido"
b "Pagado"
a -> b`;

export function OrderPage() {
  return <OakDiagram text={text} lang="es" style={{ height: 240 }} />;
}
```

Si le das un `text` nuevo, cambia el dibujo en su lugar y el zoom se queda. Las props son las [opciones](api.md#opciones), más `text`, `className` y `style`. Necesita React 18 o posterior.

Si dibujas en un servidor, el servidor escribe un `<div>` vacío y el navegador dibuja el diagrama. En Next.js, úsalo en un archivo que empiece con `'use client'`.

## Node

En Node no hay página, así que funcionan estas: `render`, `validate`, `parse` y `stringify`.

```js
import { writeFile } from 'node:fs/promises';
import { render } from 'oak-format';

const { svg } = await render(`flow right format 4
a "Pedido"
b "Pagado"
a -> b`, { background: 'solid' });

await writeFile('pedido.svg', svg);
```

En Node los mensajes están en español. Con `lang: 'en'` están en inglés. Necesitas Node 20.16 o posterior, o 22.3 o posterior. `mount`, `run`, `paint` y `<oak-diagram>` necesitan un navegador.

## Elige la forma de usarlo

| Quieres | Usa |
|---|---|
| diagramas en una página, sin código | el script |
| diagramas en los artículos de un sitio | el script, o `render` [al construirlo](recipes.md#mostrar-cada-bloque-oak-de-un-sitio-markdown) |
| un diagrama en React | `OakDiagram` |
| un diagrama que tu código cambia | `mount` |
| un archivo para un documento o un correo | `render` |
| una imagen en un `<canvas>` | `paint` |
| saber si un texto está bien | `validate` |

Sigue con [el lenguaje .oak](language.md). Para ver todo lo que puedes hacer, lee [Todo lo que puedes hacer](everything.md).
