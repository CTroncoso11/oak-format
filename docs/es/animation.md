# Animación

Un diagrama se puede mostrar paso a paso, o tener flechas que se mueven.

| Quiero… | Página |
|---|---|
| un movimiento ya hecho para todo el dibujo | **Animación** |
| una pieza que aparece o desaparece | [Transiciones](transitions.md) |
| una pieza que dice algo: éxito, error, alarma | [Efectos](effects.md) |
| decidir cada paso: paquetes, textos y cámara | [Escenas](scenes.md) |

Esta página dice qué movimiento usar y cómo reproducirlo.

- [Elige un movimiento](#elige-un-movimiento)
- [El bloque animate](#el-bloque-animate)
- [`build`: una pieza tras otra](#build-una-pieza-tras-otra)
- [`walkthrough`: una visita guiada](#walkthrough-una-visita-guiada)
- [`pulse`: está vivo](#pulse-está-vivo)
- [`scene`: algo pasa](#scene-algo-pasa)
- [Pasos de una animación](#pasos-de-una-animación)
- [Una flecha que se mueve](#una-flecha-que-se-mueve)
- [Mueve la vista con una cámara](#mueve-la-vista-con-una-cámara)
- [Haz una buena animación](#haz-una-buena-animación)
- [Reproduce y detén una animación](#reproduce-y-detén-una-animación)
- [Cuando una persona pide menos movimiento](#cuando-una-persona-pide-menos-movimiento)

## Elige un movimiento

| Quiero | Uso | Necesita formato |
|---|---|---|
| mostrar las piezas una tras otra | [`animate build`](#build-una-pieza-tras-otra) | — |
| explicar un diagrama grande parte por parte | [`animate walkthrough`](#walkthrough-una-visita-guiada) | — |
| decir «esto funciona todo el tiempo» | [`animate pulse`](#pulse-está-vivo) | — |
| contar una historia: algo llega, algo cambia | [`animate scene`](#scene-algo-pasa) | 2 |
| una sola flecha que se mueve | [`motion: dot`](#una-flecha-que-se-mueve) en esa flecha | — |
| algo que viaja: un pedido, un archivo, una moneda | un [paquete](scenes.md#paquetes) con `send` | 2 |
| paquetes que pasan sin fin | [`carry`](scenes.md#paquetes) en la conexión | 2 |
| una pieza que late, se sacude o gira | un [`motion` tuyo](scenes.md#tus-propias-animaciones) | 2 |
| una pieza que aparece o desaparece | [`show` y `hide`](transitions.md) | 2 |
| acercarme a una parte | [`camera`](#mueve-la-vista-con-una-cámara) | 3 |
| un número que sube, una tabla que recibe una fila | [acciones que cambian los datos](data.md#acciones-que-cambian-los-datos) | 3 |
| un movimiento cuando una persona toca una pieza | [`on tap`](interaction.md#toca-una-pieza) | 3 |
| la misma reacción en muchas piezas: una alarma, un éxito | un [efecto](effects.md) | 4 |
| chispas, anillos, luz | [`burst`, `ripple`, `shine`, `glow`](effects.md#chispas) | 4 |
| un cambio suave entre dos páginas | [`transition pages`](transitions.md#transiciones-entre-páginas) | 4 |

El formato es el número al final de la primera línea. Un archivo nuevo lleva `format 4`, como en `architecture right format 4`, y ahí funcionan todas las filas. Uno viejo necesita el número de la fila o uno superior, y una raya quiere decir que sirve cualquiera.

## El bloque animate

`animate [modo] [tiempo] [loop|once]`, en una línea sin indentación. Cada parte es opcional. Debajo van los [pasos](#pasos-de-una-animación).

| Modo | Qué se ve | Textos de los pasos |
|---|---|---|
| `build` | las piezas aparecen una tras otra | sí |
| `walkthrough` | un paso se ve cerca y claro, y el resto se atenúa; las líneas siguen a la vista | sí |
| `pulse` | todo está a la vista y las conexiones se mueven | no |
| `scene` | todo está a la vista y solo se mueven las [acciones de los pasos](scenes.md) | sí |

- El tiempo es el de una vuelta completa: `8s` o `800ms`. Sin él, cada paso tarda lo suyo.
- `loop` repite (por defecto) y `once` se detiene al final, con la última imagen a la vista.
- Sin un modo, todas las flechas corren y los pasos no se usan. Así que, si escribes pasos, escribe también un modo. Solo un archivo con acciones no lo necesita: reproduce `scene`.
- Un diagrama tiene un solo `animate`. Para varias historias en el mismo dibujo, usa [escenarios](interaction.md#escenarios-varias-historias).

`build` y `walkthrough` funcionan en todos los tipos, pero algunos [gráficos](types/chart.md) se quedan quietos. `pulse` necesita conexiones: `flow`, `architecture`, `state`, `er`, `class` y `sankey`. `scene` y las acciones necesitan `format 2` o superior.

## `build`: una pieza tras otra

Úsalo para explicar cómo se arma algo, o un camino que la gente ve por primera vez.

```oak animated
architecture right format 4

style node [radius: 12, shadow: soft]
style edge [weight: 2]

web "Web" [tech: react]
api "API" [tech: nestjs]
db "Pedidos" [tech: postgres, fill: "#e0f2fe", stroke: blue]
cola "Cola" [tech: rabbitmq, fill: "#fff1e8", stroke: amber]
bodega "Bodega" [icon: warehouse, stereotype: "lo empaca", fill: "#e4f3e9", stroke: green]
web -> api
api -> db
api -> cola
cola -> bodega

animate build
  step web, api : "1. Llega el pedido"
  step api -> db : "2. Lo guardamos"
  step api -> cola, cola -> bodega : "3. Lo recibe la bodega" hold 4s
```

![Cajas y flechas que aparecen una tras otra, con un texto debajo para cada paso: llega el pedido, lo guardamos, lo recibe la bodega](../images/es/animation.svg)

- El lugar de todo está decidido desde el inicio, así que nada salta cuando llega una pieza nueva.
- Lo que ningún paso nombra aparece al final, todo junto.
- Para elegir cómo aparece cada pieza, usa `scene` con [`show`](transitions.md) en lugar de `build`.

## `walkthrough`: una visita guiada

Úsalo cuando el diagrama es grande y la gente no sabe dónde mirar. El dibujo se acerca a cada paso, y el resto se atenúa.

```oak animated
architecture right format 4

style node [radius: 12, shadow: soft]
style edge [weight: 2]

persona "Cliente" [icon: user, stereotype: "en el celular"]
login "Login" [tech: keycloak]
api "API" [tech: nestjs]
sesiones "Sesiones" [tech: redis]
cuentas "Cuentas" [tech: postgres]
persona -> login [motion: dot]
login -> cuentas [motion: dot]
login -> sesiones [motion: dot]
persona -> api [motion: dot]
api -> sesiones [motion: dot]

animate walkthrough
  step persona -> login : "La persona escribe su clave"
  step login -> cuentas, login -> sesiones : "Login busca la cuenta y abre una sesión" hold 3500ms
  step persona -> api, api -> sesiones : "Desde ahí, la API solo consulta las sesiones" hold 4s
```

![El dibujo se acerca a una parte tras otra, con el resto pálido, un punto que viaja en cada flecha y un texto para cada paso](../images/es/animation-walkthrough.svg)

- Un paso con pocas piezas se ve más cerca que uno con muchas.
- Lo que ningún paso nombra está siempre atenuado. Nombra lo más importante.
- Si quieres elegir tú el lugar y la distancia, usa la [cámara](#mueve-la-vista-con-una-cámara).

## `pulse`: está vivo

Úsalo para un sistema que nunca se detiene. No hay pasos ni textos: las líneas corren.

```oak animated
architecture right format 4

style node [radius: 12, shadow: soft]
style edge [weight: 2.4]

medidores "Medidores" [icon: chip, stereotype: "en la calle"]
lecturas "Lecturas" [tech: kafka]
totales "Totales" [tech: flink]
historia "Historia" [icon: bucket, stereotype: "archivos"]
panel "Panel" [tech: grafana]
medidores -> lecturas [color: teal]
lecturas -> totales [color: blue]
lecturas -> historia [color: gray, speed: slow]
totales -> panel [color: amber, speed: fast]

animate pulse
```

![Medidores que envían lecturas, con guiones que corren en todas las flechas, despacio hacia la historia y rápido hacia el panel](../images/es/animation-pulse.svg)

`speed` en una conexión dice qué tan rápido corre: `slow`, `normal` o `fast`. Para dejar una quieta, escribe `motion: none` en ella.

## `scene`: algo pasa

Úsalo para contar lo que pasa. Todo está ahí desde el inicio, y solo se mueve lo que escribes. El lenguaje completo de las escenas está en [Escenas](scenes.md).

```oak animated
architecture right format 4

packet pedido "Pedido" [shape: pill, color: teal, size: 20]
packet si "Pagado" [shape: pill, color: green, size: 20]
motion latido 500ms
  at 40% [scale: 1.1, ease: out]

style node [radius: 12, shadow: soft]
style edge [weight: 2]

tienda "Tienda" [tech: react]
api "Pedidos" [tech: nestjs]
banco "Banco" [icon: lock, stereotype: "externo"]
tienda -> api
api -> banco

animate scene
  step : "El pedido le pide el dinero al banco" hold 3s
    send pedido tienda -> api -> banco
      play latido on banco
  step : "El banco dice que sí, y el pedido está pagado" hold 4s
    send si banco -> api
      play latido on api
      set api [fill: "#e4f3e9", stroke: green, weight: 3]
```

![Un pedido viaja de la tienda al banco y el banco late; después vuelve la palabra Pagado y la caja de pedidos se pone verde](../images/es/animation-scene.svg)

Las mismas acciones se pueden ver también con los otros modos: mira [acciones con cada modo](scenes.md#acciones-con-cada-modo).

## Pasos de una animación

Cada `step` va indentado debajo de `animate`. Se ven en el orden de las líneas.

| Escribo | Qué hace |
|---|---|
| `step a, b` | muestra esas piezas, y las conexiones entre las que ya están |
| `step a -> b` | muestra las dos piezas y su conexión |
| `step a -> b, b -> c` | muestra un camino más largo |
| `step a : "Texto"` | escribe el texto debajo del dibujo mientras dura el paso |
| `step a -> b : "Texto" hold 2s` | lo mismo, y se queda 2 segundos |
| `step : "Texto"` | solo un texto; necesita `format 2` o superior |

**Tiempo.** Cuánto dura un paso, del más simple al más completo:

| El paso tiene | Dura |
|---|---|
| solo piezas | 1,7 segundos |
| piezas y un texto | 2,6 segundos |
| [acciones](scenes.md#las-acciones-de-un-paso) | lo que duran ellas; el texto no lo alarga |
| un `hold` | ese tiempo. Si sus acciones duran más, lo que duran ellas |

Un tiempo en la línea `animate` alarga o acorta todos los pasos, para que lo llenen. Si quieres el tiempo exacto de cada `hold`, no escribas ese otro.

**Lo que ningún paso nombra.** En `build` aparece al final, todo junto. En `walkthrough` queda atenuado. En `scene` está ahí, como todo lo demás. Las zonas, los carriles, los `namespace`, los estados con otros estados dentro y las formas libres siempre están, y un paso no los puede nombrar. Una acción [sí](transitions.md#transiciones-para-cada-clase-de-pieza).

**Sin pasos**, el motor sigue las conexiones. Si no hay, va de arriba abajo.

**Un mensaje de una secuencia** no tiene id, así que usa su lugar: `step steps.0` es el primero.

Un id de un paso que no está en el diagrama se ignora, y el paso igual ocupa su tiempo. El diagrama se dibuja, y `validate` da un aviso con la línea.

## Una flecha que se mueve

`motion` en una conexión mueve solo esa, sin ningún bloque `animate`.

```oak animated
architecture right format 4

style edge [weight: 2.4]
style .sale [radius: 12, shadow: soft, fill: "#e0f2fe", stroke: blue]
style .llega [radius: 12, shadow: soft]

sensor "Sensor" [icon: chip, class: sale] @ 0,0
tienda "Tienda web" [icon: store, class: sale] @ 0,80
banco "Banco" [icon: lock, class: sale] @ 0,160
memoria "Memoria" [icon: cache, class: sale] @ 0,240
archivo "Archivo" [icon: file, class: sale] @ 0,320
lecturas "Lecturas" [icon: stream, class: llega] @ 420,0
pedidos "Pedidos" [icon: db, class: llega] @ 420,80
alertas "Alertas" [icon: bell, class: llega] @ 420,160
datos "Datos" [icon: db, class: llega] @ 420,240
cinta "Cinta" [icon: history, class: llega] @ 420,320
sensor -> lecturas : dashes [motion: dashes]
tienda -> pedidos : dot [motion: dot, color: teal]
banco -> alertas : glow [motion: glow, color: amber]
memoria -> datos : dot, ida y vuelta [motion: dot, travel: both, color: green]
archivo -> cinta : none [motion: none, color: gray]
```

![Cinco flechas: una con guiones que corren, una con un punto que viaja, una que se enciende y se apaga, una con un punto que va y vuelve, y una quieta](../images/es/animation-motion.svg)

| Campo | Valores |
|---|---|
| `motion` | `dashes` son guiones que corren por la línea, `dot` es un punto que viaja al otro extremo, `glow` hace que la línea brille y se apague, `none` la deja siempre quieta |
| `speed` | `slow`, `normal` (por defecto), `fast` |
| `travel` | `forward`, `back`, `both`; necesita `format 2` o superior, y funciona con `dashes` y `dot` |

Funcionan en las conexiones de `flow`, `architecture` y `state`, en las relaciones de `er` y `class`, y en las [flechas libres](shapes-and-comments.md#formas-libres).

Lo que escribes en una flecha gana sobre el modo:

| Modo | Una conexión con `motion` | Las otras conexiones |
|---|---|---|
| ninguno | se mueve siempre | también corren |
| `pulse` | se mueve siempre | también corren |
| `build` | se mueve después de aparecer | aparecen y quedan quietas |
| `walkthrough` | se mueve siempre, atenuada fuera de su paso | están quietas |
| `scene` | se mueve siempre | están quietas |

- Una flecha libre solo se mueve si tiene `motion`. Entonces se mueve siempre y nunca se atenúa.
- `once` no detiene una flecha con `motion`.
- Para que se mueva una sola flecha, usa `build`, `walkthrough` o `scene`, o escribe `motion: none` en las otras.
- `speed` sin `motion` cambia la velocidad de una conexión que ya corre: con `pulse` o sin un modo.
- `speed` también cambia un [paquete](scenes.md#paquetes), pero no una [animación tuya](scenes.md#tus-propias-animaciones): su tiempo está en su línea `motion`.
- Puedes escribir las palabras solas: `[dot, fast]`. Escribe la clave en `motion: none` y `speed: normal`, porque otros campos también conocen esas palabras.

## Mueve la vista con una cámara

`camera` es una acción de un paso: el dibujo se acerca a una pieza, sigue a un paquete o vuelve. Necesita `format 3` o superior.

```oak animated
architecture right format 4

packet alarma "!" [color: red, size: 24]
motion sacudir 450ms
  at 25% [x: -6]
  at 75% [x: 6]

style node [radius: 12, shadow: soft]
style edge [weight: 2]

web "Web" [tech: react] @ 0,0
api "API" [tech: nestjs] @ 240,0
cola "Cola" [tech: rabbitmq] @ 480,0
guardia "Guardia" [icon: user, stereotype: "de noche"] @ 0,170
proceso "Proceso" [tech: python] @ 240,170
db "Pedidos" [tech: postgres] @ 480,170
web -> api
api -> cola
cola -> proceso
proceso -> db
proceso -> guardia [color: red]

animate scene
  step : "Todo el sistema" hold 1500ms
  step : "El proceso se detiene" hold 3s
    camera proceso [zoom: 2, over: 900ms]
      set proceso [stroke: red, fill: "#fdecec", weight: 3]
      play sacudir on proceso [times: 2]
  step : "La persona de guardia recibe la alarma" hold 3s
    camera follow alarma [zoom: 1.7]
    send alarma proceso -> guardia [over: 1600ms, delay: 300ms]
  step : "Y volvemos a ver todo" hold 3s
    camera all [over: 900ms]
```

![El dibujo se acerca a un proceso que se sacude y se pone rojo, sigue una alarma hasta la persona de guardia y vuelve a todo el sistema](../images/es/animation-camera.svg)

| Escribo | Qué hace |
|---|---|
| `camera proceso [zoom: 2]` | se acerca a una pieza. `zoom` va de 1 a 4 |
| `camera follow alarma [zoom: 1.7]` | va con un paquete, mientras un `send` del mismo paso lo lleva |
| `camera all` | vuelve a todo el dibujo |

Tarda 800 ms, o lo que digas con `over`. `cut` solo entre los corchetes cambia de inmediato: `camera all [cut]`. Los textos de los pasos no se mueven.

## Haz una buena animación

Esta tiene una idea en cada paso, una razón para cada color y tiempo para leer al final:

```oak animated
architecture right format 4

packet pregunta "¿Producto?" [shape: pill, color: teal, size: 20]
packet respuesta "Zapatos" [shape: pill, color: green, size: 20]
transition llegar 600ms
  at 0% [y: 40, opacity: 0, blur: 4]
  at 70% [y: -4, opacity: 1, blur: 0]
motion alegria 900ms [ripple: 2]
  at 40% [scale: 1.08]
effect bien target
  play alegria on target
  set target [fill: "#e4f3e9", stroke: green, weight: 3]

style node [radius: 12, shadow: soft]
style edge [weight: 2]

web "Web" [tech: react] @ 0,60
api "API" [tech: nestjs, stroke: green] @ 260,60
db "Productos" [tech: postgres] @ 540,0
memoria "Memoria" [tech: redis, stroke: green] @ 540,130
web -> api
api -> db
api -> memoria [color: green]

animate scene
  step : "1. Cada visita consulta la base de datos, y es lento" hold 4s
    send pregunta api -> db [over: 1500ms]
      send respuesta db -> api [over: 1500ms]
  step : "2. Ponemos una memoria al lado" hold 2800ms
    show memoria [with: llegar]
      show api -> memoria [with: draw]
  step : "3. Ahora la respuesta llega de inmediato" hold 5s
    set db [opacity: 0.45, over: 500ms]
    set api -> db [opacity: 0.35, over: 500ms]
    send pregunta api -> memoria [over: 500ms]
      send respuesta memoria -> api [over: 500ms]
        run bien on api
```

![Una pregunta va despacio a la base de datos y vuelve; una memoria aparece desde abajo; después la pregunta va a la memoria, la respuesta llega de inmediato y la API se pone verde](../images/es/animation-good.svg)

1. **Escribe primero los textos.** Si lees solo los pasos y entiendes la historia, el movimiento es fácil.
2. **Una idea en cada paso.** Viaja una cosa, o cambia una cosa. Si el texto dice «y además», haz dos pasos.
3. **De 3 a 6 pasos**, y de 8 a 20 segundos en total. Más que eso son dos animaciones, o [escenarios](interaction.md#escenarios-varias-historias).
4. **Un movimiento a la vez.** El ojo sigue una sola cosa. Si dos cosas empiezan juntas, debe ser porque pasan juntas.
5. **Da tiempo para leer.** Unos 2,5 segundos para un texto corto, y 4 o 5 en el último paso, antes de que empiece de nuevo.
6. **Colores que dicen algo.** Verde para «está bien» y rojo para «falló», iguales en todo el dibujo.
7. **Lo que ya no importa se retira.** Ponlo pálido con `set db [opacity: 0.45]`, no lo escondas.
8. **El dibujo quieto también tiene que ser bueno.** Mucha gente ve solo ese: en papel, o porque pide [menos movimiento](#cuando-una-persona-pide-menos-movimiento).

Las chispas y los saltos son para el momento más importante. Si cada paso tiene uno, ninguno es importante.

## Reproduce y detén una animación

En una página, un diagrama que se puede mover espera con un botón para reproducir. Para que empiece de inmediato, escribe `<pre class="oak" data-animated>`, o usa `animated: true` en tu código:

```ts
import { mount, render } from 'oak-format';

const text = `flow right format 4
a "Pedido"
b "Pagado"
a -> b`;

const moving = await render(text, { animated: true });

const place = document.querySelector<HTMLElement>('#diagram');
if (place) {
  const viewer = mount(place, text);
  viewer.play('walkthrough');
}
console.log(moving.svg.length);
```

| Dónde | Cómo se mueve |
|---|---|
| tu página, con `run` o `<oak-diagram>` | con el botón para reproducir; `animated` la empieza |
| `mount` | lo mismo, y con `play()` y `stop()` desde tu código |
| un archivo SVG, con `render` y `animated: true` | solo, también dentro de un `<img>` o en un README. No tiene botones |
| un canvas, con `paint` | no se mueve |
| un GIF o un video | la librería no los hace. El [editor de Oak](https://editor.openarchkit.dev) exporta un diagrama como GIF, WebP, WebM y MP4 |

- `play()` en el visor usa el modo del texto. `play('build')` usa otro, y `play('scene')` reproduce solo las acciones. `stop()` la termina.
- El visor tiene un botón para reproducir si hay algo que reproducir: un bloque `animate`, una flecha con su propio `motion` o `speed`, una pieza con `motion`, o una conexión con `carry`.
- Después de una animación con `once`, el mismo botón la reproduce de nuevo.
- `controls: false` esconde los botones, e `interactive: false` deja un dibujo sin zoom y sin botones. Con `animated: true` igual se mueve.
- Con textos en los pasos, el dibujo que se mueve es más alto: van en una franja debajo.

**Dibujos fijos.** Sin `animated`, y en un canvas, el dibujo está completo y quieto. No tiene `motion`, `speed`, los paquetes, las acciones ni los textos de los pasos. Una pieza que un paso muestra después sí está.

## Cuando una persona pide menos movimiento

Algunas personas le piden a su computador menos movimiento, porque se marean o no pueden concentrarse. Para ellas nada se mueve, y el visor no tiene botón para reproducir. Ven el dibujo completo, sin los paquetes y sin los textos de los pasos.

No tienes que hacer nada para que funcione, tampoco en un archivo SVG. Pero escribe lo importante también en el diagrama, no solo en la animación.

Si nada se mueve en tu propio computador, o no está el botón para reproducir, mira primero ese ajuste. En Windows está en Configuración > Accesibilidad > Efectos visuales > Efectos de animación.
