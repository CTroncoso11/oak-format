# Escenas

Una escena cuenta lo que pasa en tu diagrama. Un paquete viaja, una caja late cuando llega, un borde se pone verde. Todo está a la vista desde el inicio, y solo se mueve lo que escribes.

Para todo esto, escribe [`format 2`](language.md#format-2) al final de la primera línea.

- [Una primera escena](#una-primera-escena)
- [Paquetes](#paquetes)
- [Tus propias animaciones](#tus-propias-animaciones)
- [Las acciones de un paso](#las-acciones-de-un-paso)
- [Una tras otra, o juntas](#una-tras-otra-o-juntas)
- [Mostrar y ocultar](#mostrar-y-ocultar)
- [Con cada preset](#con-cada-preset)
- [Sin movimiento](#sin-movimiento)
- [Quién gana](#quién-gana)
- [Nombres y límites](#nombres-y-límites)

## Una primera escena

```oak animated
architecture right format 2

packet pedido "Pedido" [color: amber]

motion latido 500ms
  at 50% [scale: 1.1]

shop "Tienda" [tech: react]
api "API" [tech: nestjs]
db "Pedidos" [tech: postgres]
shop -> api
api -> db

animate scene
  step : "Llega el pedido"
    send pedido shop -> api
      play latido on api
  step : "Lo guardamos" hold 2s
    send pedido api -> db
      set db [stroke: green, weight: 3]
```

![Un punto naranja viaja de la tienda a la API y la API late; luego va a la base de datos, y su borde se pone verde](../images/es/scenes.svg)

En tu página una escena espera su botón de reproducir. Para que empiece de inmediato, escribe `<pre class="oak" data-animated>`. En código es `render(texto, { animated: true })`. Más en [Reprodúcela](animation.md#reprodúcela).

Primero dices qué vas a usar: un paquete y una animación. Después, cada `step` tiene sus **acciones**, indentadas debajo.

Una acción más indentada espera a la de arriba. Por eso la API late **cuando** llega el pedido.

Un paso puede tener solo un texto: escribe `step : "Texto"`. Lo demás de un paso, y la línea `animate`, están en [Animación](animation.md).

## Paquetes

Un paquete es lo que viaja por una conexión.

```oak animated
flow right format 2

packet visita [size: 10, trail]
packet pedido "Pedido" [shape: pill, color: amber, size: 20]
packet dinero "$" [color: green, size: 24]
packet caja [icon: own:caja, shape: square, color: "#a8703a", size: 28]

icon caja "<svg viewBox='0 0 24 24'><path d='M3 7l9-4 9 4v10l-9 4-9-4zM3 7l9 4 9-4M12 11v10' fill='none' stroke='currentColor' stroke-width='2'/></svg>"

shop "Tienda"
web "Web"
bank "Banco"
mail "Correo"
home "Casa"
shop -> web : trail [carry: visita, every: 600ms, travel: back]
shop -> bank : pill [carry: pedido]
shop -> mail : circle [carry: dinero, every: 2s, speed: slow]
shop -> home : square [carry: caja]
```

![Una tienda con cuatro flechas; por cada una pasa un paquete una y otra vez: puntos con estela, óvalos con la palabra Pedido, círculos con un signo de peso y cuadrados con una caja](../images/es/scenes-packets.svg)

`packet nombre "Texto" [atributos]`. El texto y los atributos son opcionales: `packet visita` solo es un punto.

| Atributo | Valores | Sin él |
|---|---|---|
| `shape` | `circle`, `square`, `diamond`, `hexagon`, `pill`, o `none` para ver solo el ícono | `circle` |
| `color` | la paleta, `"#rrggbb"` o [un color del archivo](styles.md#tus-propios-colores-y-estilos) | el color normal de las conexiones |
| `textColor` | lo mismo, para el texto | claro u oscuro, el que se pueda leer |
| `size` | de 6 a 64 píxeles | 14 |
| `icon` | cualquier [ícono](icons.md), o uno tuyo | sin ícono |
| `trail` | la palabra sola: deja una estela | sin estela |

En una `pill` el texto va dentro, y la píldora crece. En las otras figuras, un texto muy corto va dentro y uno más largo va arriba.

Hay dos maneras de usar un paquete:

| Escribo | Qué hace |
|---|---|
| `send pedido shop -> api`, en un paso | viaja una vez y desaparece al llegar |
| `[carry: pedido]`, en una conexión | pasa uno cada 1,2 segundos, sin fin |

**Con `carry`** también puedes escribir `every` (de `200ms` a `60s`), `speed` (`slow`, `normal`, `fast`) y `travel` (`forward`, `back`, `both`). Funciona en las conexiones de flow, architecture y state, y en las relaciones de er y class. No funciona en una flecha libre, ni junto con `motion: dot`.

Aquí `speed` es para el paquete: una [animación tuya](#tus-propias-animaciones) en la misma conexión conserva su tiempo. Sin `carry`, `speed` y una animación tuya no van juntas.

`carry` no necesita un bloque `animate`. Pero sin él, las conexiones que no tienen paquete también corren. Para que se muevan solo los paquetes, agrega la línea `animate scene`.

El último paquete tiene [un ícono propio](icons.md#tus-propios-íconos): una línea `icon caja "<svg …>"`, y luego `own:caja`.

## Tus propias animaciones

```oak animated
architecture right format 2

motion respira 2400ms
  at 50% [scale: 1.06]

motion tiembla 400ms
  at 25% [x: -6]
  at 75% [x: 6]

api "API" [tech: nestjs, motion: respira]
db "Pedidos" [tech: postgres]
api -> db : SQL

animate scene
  step hold 2400ms
    play tiembla on db [times: 2]
```

![Una caja que crece y se achica despacio todo el tiempo, y otra que tiembla un momento](../images/es/scenes-motion.svg)

`motion nombre tiempo`, y debajo una línea por cada punto: `at 50% [lo que cambia]`.

- Los puntos van en orden, de `0%` a `100%`. El motor dibuja lo que hay entre ellos.
- Si no escribes `0%` o `100%`, la pieza empieza o termina como está.
- `ease` en un punto dice cómo se llega a él: `linear`, `in` (empieza lento), `out` (termina lento), `smooth` (las dos cosas, por defecto) o `back` (se pasa un poco y vuelve). Por ejemplo, `at 50% [scale: 1.1, ease: out]`. Con cuatro números haces tu propia curva, como en el `cubic-bezier` de CSS: `ease: [0.2, 0.9, 0.3, 1.2]`.
- Una animación que nunca para va al tiempo que escribes, y también el `every` de un `carry`. Si hay varios tiempos distintos, Oak puede cambiarlos un poco, casi siempre un 2 % o menos, para que todos vuelvan a empezar juntos. Con pasos, o con un tiempo total en la línea `animate`, van un poco más rápido o más lento, para caber un número entero de veces en esa vuelta. Una vuelta nunca es más corta que el más lento de ellos.
- `none`, `dashes`, `dot` y `glow` son [nombres de Oak](animation.md#una-flecha-que-se-mueve). Elige otro.

Hay dos maneras de usarla:

| Escribo | Qué hace |
|---|---|
| `[motion: respira]`, en una pieza, una conexión, una forma libre o un estilo | se repite sin fin |
| `play tiembla on db`, en un paso | se reproduce una vez, o las que digas con `times` |

Lo que puede cambiar:

| Propiedad | En | Qué es |
|---|---|---|
| `scale` | piezas y formas libres | el tamaño: `1` es el normal, hasta 4 |
| `rotate` | piezas y formas libres | grados, que se suman al giro que ya tiene |
| `x`, `y` | piezas y formas libres | píxeles hacia la derecha y hacia abajo |
| `radius` | piezas y formas libres | las esquinas redondas |
| `shadowColor`, `shadowX`, `shadowY`, `shadowBlur`, `shadowOpacity` | piezas y formas libres | la sombra |
| `fill`, `stroke`, `textColor` | piezas | los colores |
| `color` | conexiones, relaciones, flechas y formas libres | el color |
| `opacity` | todas | de `0`, que no se ve, a `1` |
| `weight` | todas | el grosor de la línea |

Una misma animación sirve para cajas y para flechas: cada una toma solo lo que conoce. Las zonas, los carriles y los namespaces toman solo `opacity`, y solo de las acciones de un paso. Los colores, la sombra, `weight` y `radius` llevan los mismos valores que en los [estilos](styles.md#quién-acepta-qué).

`scale`, `rotate`, `x` e `y` mueven solo la pieza. Sus flechas se quedan donde están.

## Las acciones de un paso

| Acción | Qué hace |
|---|---|
| `send pedido shop -> api -> db` | el paquete viaja por esas conexiones |
| `play latido on api` | reproduce una animación en una pieza, o en una conexión: `on shop -> api` |
| `set api [fill: green]` | cambia el aspecto de una pieza o de una conexión, y lo deja así hasta el fin de la vuelta |
| `show api, shop -> api` | las hace aparecer |
| `hide api, shop -> api` | las hace desaparecer |

Las opciones van entre corchetes, al final. En `set` van junto al aspecto: `set api [fill: green, over: 1s]`.

| Opción | En | Qué dice | Sin ella |
|---|---|---|---|
| `over` | todas | cuánto dura: el viaje completo, una repetición o el cambio | `send` 900 ms por conexión, `play` el tiempo de su animación, `set` 250 ms, `show` y `hide` 400 ms |
| `delay` | todas | cuánto espera antes de empezar | nada |
| `ease` | todas menos `play` | cómo avanza, igual que en una animación | `smooth` |
| `count`, `every` | `send` | cuántos paquetes salen, y el tiempo entre ellos | 1, y 200 ms |
| `times` | `play` | cuántas veces se repite | 1 |
| `with` | `show`, `hide` | [cómo aparece](#mostrar-y-ocultar) | `fade` |

- Cada tiempo lleva su unidad: `over: 1s` u `over: 800ms`.
- `play` y `set` toman una pieza o una conexión. `show` y `hide` toman varias.
- `set` cambia las mismas propiedades que una animación, y cuatro más que cambian de golpe: `line` y `dash`, en todas menos en las relaciones de er y class; `shadow`, en piezas y formas libres; y `fillTo`, en piezas.
- Un paquete puede ir en contra de la flecha: con `api -> db`, `send ok db -> api` funciona.
- Si varias conexiones unen las mismas dos piezas, se usa la primera del archivo que va en la dirección que escribes. Si no hay ninguna, se usa la primera en la otra dirección.
- `send` necesita conexiones, así que funciona en flow, architecture, state, er y class. En los otros tipos, las acciones sirven solo para las [formas libres](shapes-and-comments.md#formas-libres).
- Con `format 3` hay [acciones que cambian los datos](data.md#acciones-que-cambian-los-datos). Una de ellas es `value stock 2`: cambia un [dato que vive en el dibujo](interaction.md#datos-que-viven-en-el-dibujo) y tarda 400 ms.

## Una tras otra, o juntas

```oak animated
architecture right format 2

packet pago [icon: payment, color: teal, size: 26]
packet ok "OK" [shape: pill, color: green, size: 20]

web "Web" [tech: react]
api "Pagos" [tech: nestjs]
bank "Banco" [icon: lock]
mail "Correo" [icon: mail]
web -> api
api -> bank
api -> mail

animate scene
  step : "El pago va al banco"
    send pago web -> api
      send pago api -> bank
        send ok bank -> api [delay: 300ms]
  step : "Dos respuestas al mismo tiempo" hold 3s
    send ok api -> web
    send ok api -> mail [count: 3, every: 300ms]
      set mail [stroke: green, weight: 3]
```

![Un pago va de la web al servicio de pagos y al banco, y vuelve un OK; luego el OK va a la web y al correo al mismo tiempo](../images/es/scenes-order.svg)

| Quiero | Escribo |
|---|---|
| una tras otra | la segunda, más indentada que la primera |
| dos al mismo tiempo | las dos con la misma indentación |
| una un poco después | la misma indentación, y un `delay` |
| esperar a todas | el siguiente `step` |

**Cuánto dura un paso.** Un paso con acciones termina cuando termina su última acción. Un `hold` lo puede alargar, pero nunca acortar. El texto no lo alarga, así que dale un `hold 3s` al último paso: la gente necesita tiempo para leer.

Un `send` con `count` termina cuando llega su **último** paquete. Un `play` termina después de su última repetición.

Un tiempo en la línea `animate scene 8s` alarga o acorta todo, también las acciones, para que una vuelta dure eso.

## Mostrar y ocultar

```oak animated
architecture right format 2

entry "Entrada" [tech: lb]
v1 "Versión 1" [tech: docker]
v2 "Versión 2" [tech: docker]
entry -> v1
entry -> v2

animate scene
  step : "Aparece la versión 2" hold 2s
    show v2 [with: grow]
      show entry -> v2 [with: draw]
  step : "La versión 1 se va" hold 2s
    hide v1, entry -> v1 [with: slide-down]
```

![Una caja aparece y se dibuja su flecha; luego otra caja y su flecha se van](../images/es/scenes-show.svg)

Si la primera acción de una pieza es `show`, la pieza está oculta desde el inicio de la vuelta.

Una flecha no se va con su caja, y una caja no se va con su zona. Nómbralas también, como aquí `entry -> v1`.

| `with` | Qué se ve |
|---|---|
| `fade` | aparece o se va de a poco |
| `grow` | crece desde su centro, o se achica hacia él |
| `draw` | la línea se dibuja; solo para conexiones y flechas libres |
| `slide-left`, `slide-right`, `slide-up`, `slide-down` | se mueve un poco hacia ese lado mientras aparece o se va |

Solo las piezas y las formas libres crecen y se deslizan. En una conexión, una zona, un carril o un namespace, eso se ve como `fade`.

## Con cada preset

Las mismas acciones se pueden reproducir con otro preset de [`animate`](animation.md#el-bloque-animate):

| Preset | Qué se ve |
|---|---|
| `scene` | todo está a la vista, y solo se mueven las acciones. Las piezas que nombra el propio paso, como en `step a, b`, no cambian nada |
| `build` | aparecen las piezas del paso y las de sus acciones, y medio segundo después empiezan las acciones |
| `walkthrough` | el paso se ve cerca y claro, y sus acciones ocurren ahí |
| `pulse` | las conexiones se mueven. No tiene pasos, así que las acciones no se reproducen |
| ninguno | lo mismo que `scene`, si algún paso tiene acciones |

`carry`, y `motion` en una pieza, se mueven en todos, y `once` no los detiene. Lo mismo pasa con una flecha con `motion: dot`, `dashes` o `glow`.

## Sin movimiento

Un dibujo fijo es el diagrama completo, como está antes de la primera acción. Están todas las piezas, también las que un `show` trae después. No hay paquetes ni textos de los pasos.

Una persona que [pide menos movimiento](animation.md#reprodúcela) ve lo mismo. Por eso, el diagrama también tiene que decir lo importante sin su escena.

## Quién gana

Si dos cosas cambian la misma propiedad de la misma pieza, se ve la más fuerte. De la más débil a la más fuerte:

1. Su propio aspecto, con sus estilos.
2. Su `motion`, la que nunca para.
3. `set`, `show` y `hide`, hasta el fin de la vuelta.
4. `play`, solo mientras dura. Después se vuelve a ver lo de abajo.

Entre dos iguales, gana la que empieza después. Cuando la vuelta empieza de nuevo, todo está como al inicio.

## Nombres y límites

Un nombre que no existe, o un `send` entre dos piezas sin conexión, no detiene el dibujo. `render` te lo dice en [`warnings`](api.md#render) y `validate` lo da como un [problema](limits.md#errores-comunes), con su línea. Un paquete sin definición se dibuja como un punto.

Una vuelta con acciones dura hasta 60 segundos. Los otros números están en [Límites](limits.md#lo-que-tú-defines).

En las recetas hay dos escenas completas para copiar: [un pedido que viaja](recipes.md#enviar-un-pedido-como-paquete) y [una alarma que late](recipes.md#mostrar-una-alarma-que-late).
