# Límites y errores

Cómo leer un error, cuáles son los más comunes y qué tan grande puede ser un diagrama.

Para saber si Oak puede hacer algo, lee [Lo que Oak no hace](what-oak-does-not-do.md).

- [Leer un error](#leer-un-error)
- [Errores comunes](#errores-comunes)
- [Cosas que fallan sin error](#cosas-que-fallan-sin-error)
- [Límites de Oak](#límites-de-oak)
- [Tamaño y velocidad](#tamaño-y-velocidad)

## Leer un error

```oak invalid
flow right
a "Pedido"
b "Pagado" [stauts: prop]
a -> c
```

```text
3:13 Campo desconocido «stauts» en el nodo. ¿Quisiste decir «status»?
4:6 Conexión a → c: no existe el nodo "c".
```

Cada error tiene `line` (línea), `column` (columna) y `message` (mensaje). El mensaje dice qué escribir. `validate(text)` te da la lista completa de una vez.

## Errores comunes

**La primera línea no es un tipo.** Un diagrama siempre empieza con su tipo.

```oak invalid
a "Pedido"
b "Pagado"
a -> b
```

```text
1:1 La primera línea debe ser el tipo de diagrama (flow, architecture, gantt, sequence, er, class, state, mindmap, gitgraph, chart, wireframe, sankey, topic), no «a». ¿Quisiste decir «er»?
```

**Sin espacios alrededor de la flecha.** Escribe `a -> b`.

```oak invalid
flow
a "Pedido"
b "Pagado"
a->b
```

```text
4:1 id: solo letras, números, _ . -
```

**Dos conexiones en una línea.** Escribe `format 4` en la primera línea, o dos líneas.

```oak invalid
flow
a "Pedido"
b "Pagado"
c "Enviado"
a -> b -> c
```

```text
5:8 esto necesita el formato 4: escribe format 4 en la primera línea del .oak ([format: 4] en una línea pages), o "format": 4 en la raíz del JSON
```

**Un color con un dígito de más o de menos.** Después del `#` van 6 dígitos, o 3 en la forma corta. Un [color transparente](style-fields.md#colores-transparentes) lleva 8, o 4.

```oak invalid
flow
a "Pedido" [fill: #e0f2f]
```

```text
2:19 color libre: #rrggbb o #rgb, o #rrggbbaa o #rgba con transparencia (dígitos hexadecimales, p. ej. #2f6db5 o #2f6db580)
```

**Un color transparente donde no va.** Solo lo llevan `fill`, `fillTo` y `stroke`. Un texto, una conexión, una forma libre, un paquete y una sombra son sólidos.

```oak invalid
flow
a "Pedido" [textColor: "#2f6db580"]
```

```text
2:24 este color no lleva transparencia: escríbelo como #rrggbb. Solo un fondo (fill, fillTo) y un borde (stroke) llevan #rrggbbaa
```

**Algo de `format 2` en un archivo que no lo tiene.** Escribe `format 4` al final de la primera línea: tiene todo lo de [`format 2`](language.md#format-2). Aquí es un nombre como color de una pieza. Un estilo, un paquete, una animación, un ícono propio o un `radius` dan el mismo mensaje.

```oak invalid
flow
a "Pedido" [fill: red]
```

```text
2:19 esto necesita el formato 2: escribe format 2 en la primera línea del .oak ([format: 2] en una línea pages), o "format": 2 en la raíz del JSON
```

**Un estilo, un color, un paquete, una animación o un ícono propio que no existe.** `validate` lo da como un problema. El dibujo sigue sin él.

```oak invalid
flow format 2
style .critico [fill: teal]
a "Pedido" [class: critco]
b "Pagado" [fill: marca]
a -> b [carry: moneda]
```

```text
3:20 no existe el estilo ".critco". ¿Quisiste decir «critico»?
4:19 no existe el color "marca".
5:16 no existe el paquete "moneda".
```

**Un número demasiado grande o demasiado pequeño.** El mensaje dice desde dónde y hasta dónde va.

```oak invalid
flow format 2
a "Pedido" [radius: 80, opacity: 40]
```

```text
2:21 radius va de 0 a 64
2:34 opacity va de 0 a 1
```

**Un ícono propio que Oak no puede leer.** El mensaje dice por qué. Las [reglas](icons.md#tus-propios-íconos) están en la página de los íconos.

```oak invalid
flow format 2
icon caja "<svg><rect width='8' height='8'/></svg>"
a "Pedido" [icon: own:caja]
```

```text
2:11 el .svg no dice su tamaño: necesita viewBox, o width y height
```

**Un archivo para una versión más nueva.** Actualiza `oak-format`.

```oak invalid
flow format 9
a "Pedido"
```

```text
1:13 Este archivo usa el formato 9 y este programa entiende hasta el 6.
```

Estas son las versiones que leen cada uno:

| Formato | Agrega | Necesita |
|---|---|---|
| nada, o `1` | los trece tipos menos dos, colores y movimientos ya hechos | `oak-format` 0.1.0 |
| `2` | nombres para colores y aspectos, paquetes que viajan y acciones | `oak-format` 0.1.0 |
| `3` | datos, toques, escenarios, `sankey` y `topic` | `oak-format` 0.2.0 |
| `4` | valores, plantillas, cadenas, efectos y paquetes | `oak-format` 0.8.0 |
| `5` | el aspecto de cada pieza en los trece tipos, las zonas y la página | `oak-format` 0.9.0 |
| `6` | plantillas con partes y puertos | `oak-format` 0.10.0 |

**Una etiqueta sin los dos puntos.** Escribe `a -> b : paga`.

```oak invalid
flow
a "Pedido"
b "Pagado"
a -> b paga
```

```text
4:8 Se esperaba ":" seguido de la etiqueta, no «paga». Escribe una conexión por línea.
```

**Una palabra que conocen dos campos.** Escribe la clave: `status: prop`.

```oak invalid
architecture
a "Pedidos" [prop]
```

```text
2:14 «prop» es ambiguo en el nodo: escribe variant: prop o status: prop.
```

**Una caja sin nombre.** En architecture una caja necesita un título o un `tech`.

```oak invalid
architecture
api
```

```text
2:1 nodo: falta title o tech
```

**Una tecnología o un ícono que no existe.** El mensaje muestra cómo se escribe uno. Todos los nombres están en las [listas de esta guía](icons.md).

```oak invalid
architecture
db "Pedidos" [tech: postgress]
```

```text
2:21 tecnología desconocida: "postgress". Escribe una del catálogo de Oak, como postgres, react o aws.lambda. ¿Quisiste decir «postgres»?
```

**Un estado sin la palabra `state`.**

```oak invalid
state
idle "Libre"
```

```text
2:1 Se esperaba state, start, end, choice, fork, join, history, junction, deep-history, entry-point, exit-point, terminate o una transición (a -> b), no «idle».
```

**Una columna al inicio de la línea.** Las columnas, los miembros y las tareas van indentados.

```oak invalid
er
entity users
id uuid
```

```text
3:1 Se esperaba entity id o una relación (a ||--o{ b), no «id». Las columnas van indentadas bajo su entidad.
```

**Una fecha o una tarea incompleta.**

```oak invalid
gantt
section "Construcción"
  api "API" [start: 2027-1-4, duration: 2w]
  web "Web" [after: api]
```

```text
3:21 fecha: YYYY-MM-DD
4:3 tarea: falta duration o end (o milestone: true)
```

**Una forma sin posición.** Agrega `@ x,y`.

```oak invalid
flow
a "Pedido"
shape s1 rect "Mira"
```

```text
3:7 Entrada inválida: se esperaba número, recibido indefinido
```

**El mismo id dos veces.** Cada pieza necesita su propio id. El error muestra la segunda.

```oak invalid
flow
a "Pedido"
a "Pagado"
```

```text
3:1 Id repetido: "a".
```

**Una conexión sin sus piezas.** La conexión no las crea. Escribe primero una línea por pieza, como `pedido "Pedido"`.

```oak invalid
flow
pedido -> pagado
```

```text
2:1 Conexión pedido → pagado: no existe el nodo "pedido".
2:11 Conexión pedido → pagado: no existe el nodo "pagado".
```

**Una rama que no existe.** En un git graph, escribe `branch fix` antes de `checkout fix`. El mensaje lo dice de otra forma.

```oak invalid
gitgraph
commit "Inicio"
checkout fix
```

```text
3:10 gitgraph: no se puede hacer checkout de "fix": la rama no existe. Créala antes con { "do": "branch" }.
```

**Un nombre de format 4 que no existe.** Una plantilla, una transición, un efecto o un valor. Muchas veces solo sobra o falta una letra.

```oak invalid
architecture format 4
api "API"
transition caida 500ms
  at 0% [y: -20]
effect falla target
  set target [stroke: red]
animate scene
  step
    show api [with: caid]
    run fala on api
```

```text
9:21 no existe la transición "caid". ¿Quisiste decir «caida»?
10:9 no existe el efecto "fala". ¿Quisiste decir «falla»?
```

**Estilos que se basan uno en otro.** Un círculo de estilos no tiene fin.

```oak invalid
flow format 4
style .a [class: b]
style .b [class: a]
x "X" [class: a]
```

```text
2:18 los estilos forman un ciclo: .a -> .b -> .a
```

## Cosas que fallan sin error

- Un `step` de `animate` que nombra una zona, un carril, un namespace, un estado con otros estados dentro o una forma libre no hace nada, y no hay mensaje. Las [acciones](scenes.md#las-acciones-de-un-paso) debajo de un paso sí pueden nombrar esas piezas. Un id que no existe es un problema en `validate`, pero el dibujo sigue.
- En flow y architecture, un `dataset` sin [`format 3`](language.md#format-3) o superior y un `template` sin [`format 4`](language.md#format-4) se leen como cajas. Si ves una caja con el texto “dataset” o “template”, agrega el formato a la primera línea.
- En flow, una primera palabra que no es un [tipo](types/flow.md) se toma como el id, y el resto de la línea como su texto.
- Los pasos de un `animate` sin un modo no se usan, salvo que uno de ellos tenga acciones.
- `rotate` en un estado con otros estados dentro se conserva en el texto, pero no se dibuja.
- `shadow` no se dibuja con el tema `print`. Con `shadow: none`, los otros campos de la sombra no hacen nada.
- `radius` no hace nada en una pieza que no es una caja, como una decisión o una nota.
- Una forma libre `icon` dibuja solo íconos propios y de las bibliotecas de productos. Con un nombre incluido, `si:` o `cloud:`, su lugar queda vacío.
- Sin `format 2` o superior, el texto sobre un `fill` claro sigue blanco con el tema `dark` y no se lee. Escribe `format 4` en la primera línea, o agrega `textColor: "#1e1a16"`.
- Un `chart` cuyas series tienen más o menos números que categorías se dibuja igual.

## Límites de Oak

### Lo que el SVG no tiene

El SVG de `render` y el canvas de `paint` son solo el dibujo. No tienen el `title`, el `kicker`, el `lead` ni la leyenda. `mount`, `run`, `<oak-diagram>` y `OakDiagram` sí los muestran, alrededor del dibujo.

Los [paquetes](scenes.md#paquetes) y los textos de los [pasos](animation.md#pasos-de-una-animación) solo están en un dibujo que se mueve.

Los nombres de las series y de las partes de un [gráfico](types/chart.md) están en la leyenda. Por eso, para un gráfico con varios colores, usa uno de esos cuatro.

### Límites de lo que defines

| Cosa | Límite |
|---|---|
| colores, estilos, paquetes y animaciones | 100 de cada uno en un archivo, con los de todas sus páginas |
| íconos propios | 40 en un archivo, y 256 KB entre todos |
| uno de esos íconos | 32 KB, y 500 elementos, uno dentro de otro hasta 16 niveles |
| el nombre de cualquiera de ellos | 40 caracteres |
| una animación | de `100ms` a `60s`, con 20 puntos |
| lo que mueve una animación | `x` e `y` hasta 4000 píxeles a cada lado, `rotate` hasta 3600 grados a cada lado, `scale` de 0 a 4 |
| el `size` de un paquete | de 6 a 64 píxeles |
| las acciones de un diagrama | 200, una debajo de otra hasta 8 niveles |
| un `send` | 12 conexiones |
| `times` y `count` | 600 |
| paquetes de `send` al mismo tiempo | 60; los de `carry` no cuentan |
| una vuelta con acciones | 60 segundos |

Cómo usarlos está en [escenas](scenes.md). Los límites de los aspectos están junto a cada campo, en [estilos](style-fields.md#esquinas-y-bordes).

Si algo pasa un límite, siempre hay un mensaje. La mayoría son errores, y no se dibuja nada. En cinco casos el dibujo sigue, y el mensaje está en los [`warnings`](api.md#render) de `render`:

- un ícono con demasiados elementos o niveles: queda fuera;
- demasiados paquetes de `send` al mismo tiempo;
- una vuelta de más de 60 segundos;
- una vuelta que se repite demasiado: se dibujan solo sus primeras veces;
- más de 20 piezas que se desenfocan o brillan a la vez.

### Límites de datos, escenarios y cuerpos

| Cosa | Límite |
|---|---|
| `dataset` | 20 en un archivo, cada uno con 30 columnas y 500 filas |
| filas que muestra una tabla viva | de 1 a 20 |
| `body` | 100 en un archivo, de 64 KB cada uno |
| campos de un paquete | 12 |
| endpoints de una caja | 12 |
| `scenario` | 20 en un diagrama |
| el valor de un dato en el dibujo | 28 letras; uno más largo se corta con `…` |
| `trace` | 200 llamadas, una bajo otra hasta 20 niveles |
| `latency` | una hora |
| `zoom` de `camera` | de 1 a 4 |
| un sankey | 60 etapas y 200 conexiones |
| un topic | 12 particiones, 200 eventos y 6 grupos |

### Límites de format 4

| Cosa | Límite |
|---|---|
| valores, plantillas, transiciones y efectos | 100 de cada uno en un archivo |
| una transición | de `100ms` a `60s`, con 20 puntos |
| las acciones de un efecto | 200, unas debajo de otras hasta 8 niveles |
| estilos basados en estilos | 4 niveles |
| paquetes | 5 en un archivo, y 256 KB entre todos |
| la versión de un paquete | de 1 a 9999 |
| `burst` | de 4 a 40 chispas |
| `ripple` | de 1 a 5 anillos |
| `blur` | de 0 a 12 |
| `glow` | de 0 a 24 |
| piezas que se desenfocan o brillan a la vez | 20; las demás no se ven así |

Más en [Formato 4](format4.md), [Transiciones](transitions.md#límites-y-trampas), [Efectos](effects.md#límites-y-trampas) y [Paquetes](packages.md#límites-y-trampas).

### Otros límites

- La biblioteca solo lee `.oak`.
- Muestra y no edita: una persona puede tocar, elegir y abrir, pero no cambiar el diagrama.
- No abre otros archivos: una `page` con `file` no se puede dibujar.
- La página debe venir de un servidor web. Si la abres como archivo, el diagrama no carga.
- Si tu sitio tiene una `Content-Security-Policy`, su `script-src` debe tener `'wasm-unsafe-eval'`. Sin eso, los diagramas flow, architecture, er, class y state no se dibujan.
- Con esa política, un SVG de `render` que pones dentro de la página necesita además `'unsafe-inline'` en `style-src`. Sin eso, usa `mount`, o pon el SVG en un `<img>`.
- En una página que tiene `require-trusted-types-for 'script'`, `mount`, `run` y `<oak-diagram>` muestran un error en el lugar del diagrama. Ahí, pon un SVG de `render` en un `<img>`.
- Un dibujo que tarda más de un minuto se detiene con un error.
- `validate` da todos los problemas del texto de una vez. Los pocos que solo ve el dibujo salen cuando el resto está bien, y de esos cada diagrama da el primero.
- `gantt`, `chart`, `sequence`, `mindmap`, `gitgraph`, `wireframe`, `sankey` y `topic` no aceptan posiciones a mano: ahí `@ x,y` es un error, o parte del texto si el texto no tiene comillas.
- En `gantt`, una `duration` o un `lag` llega hasta `9999d` o `9999w`, y un plan termina a más tardar en el año 9999. Una escala de días o semanas que necesitaría más de 40.000 columnas va por meses.
- `via` acepta 64 puntos como máximo, `fontSize` va de 8 a 48 y `rotate` de -360 a 360.
- Con más de 1000 piezas el motor usa una disposición más rápida y menos ordenada. `render` te avisa en `warnings`.
- `stringify` escribe el texto siempre de la misma forma. Tus notas con `#` y tus espacios se pierden.

## Tamaño y velocidad

Lo que descarga una página, comprimido con gzip:

| Archivo | Tamaño | Cuándo |
|---|---|---|
| `oak-format.js` | 80 kB | siempre |
| `draw.js` | 407 kB | con el primer diagrama |
| `elk.js` y `elk.wasm` | 1854 kB | con el primer diagrama flow, architecture, er, class o state: buscan los lugares |
| `play.js` | 9 kB | con el primer diagrama que tiene un toque, un escenario o un mapa de calor con momentos |
| `body.js` | 13 kB | con el primer diagrama que tiene un cuerpo |
| un archivo de `icons` | 67 kB como máximo | cuando un diagrama usa un ícono de ese archivo |

Tu servidor también debe comprimir los archivos `.wasm`: sin eso, `elk.wasm` pesa 5,8 MB. `elk-node.js` es para Node, y ninguna página lo descarga.

Cuánto tarda un dibujo:

| Dibujo | Tiempo |
|---|---|
| el primero, con los archivos ya en el computador | 0,2 segundos |
| los siguientes, de un tamaño normal | 2 a 14 ms |
| un flow de 200 piezas | 33 a 51 ms |

Son los números de una medición de esta versión en Chrome 159 y Node 24, el 28 de diciembre de 2026, en un computador con un AMD Ryzen 9 5900X que estaba ocupado con otro trabajo. El tuyo dará otros números. Están en [measurements.json](../../docs-data/measurements.json).
