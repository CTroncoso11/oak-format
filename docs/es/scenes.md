# Escenas

Una escena cuenta lo que pasa en tu diagrama.

| Quiero… | Página |
|---|---|
| un movimiento ya hecho para todo el dibujo | [Animación](animation.md) |
| una pieza que aparece o desaparece | [Transiciones](transitions.md) |
| una pieza que dice algo: éxito, error, alarma | [Efectos](effects.md) |
| decidir cada paso: paquetes, textos y cámara | **Escenas** |

Un paquete viaja, una caja late cuando llega, un borde se pone verde. Todo está a la vista desde el inicio, y solo se mueve lo que escribes.

En un archivo nuevo, escribe [`format 4`](format4.md) al final de la primera línea: ahí funcionan todas las acciones. En uno viejo, `send`, `play`, `set`, `show` y `hide` necesitan [`format 2`](language.md#format-2) o superior, `run` necesita `format 4`, y las otras acciones necesitan `format 3` o superior.

- [Una primera escena](#una-primera-escena)
- [Paquetes](#paquetes)
- [Caminos largos y muchos paquetes](#caminos-largos-y-muchos-paquetes)
- [Tus propias animaciones](#tus-propias-animaciones)
- [Las acciones de un paso](#las-acciones-de-un-paso)
- [Acciones una tras otra, o juntas](#acciones-una-tras-otra-o-juntas)
- [Mostrar y ocultar](#mostrar-y-ocultar)
- [Cuenta un número](#cuenta-un-número)
- [Escribe un texto](#escribe-un-texto)
- [Mueve la vista](#mueve-la-vista)
- [Mensajes de una secuencia](#mensajes-de-una-secuencia)
- [Acciones con cada modo](#acciones-con-cada-modo)
- [El dibujo sin movimiento](#el-dibujo-sin-movimiento)
- [Qué cambio gana](#qué-cambio-gana)
- [Nombres y límites](#nombres-y-límites)

## Una primera escena

```oak animated
architecture right format 4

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

En tu página una escena espera su botón de reproducir. Para que empiece de inmediato, escribe `<pre class="oak" data-animated>`. En código es `render(texto, { animated: true })`. Más en [Reprodúcela](animation.md#reproduce-y-detén-una-animación).

Primero dices qué vas a usar: un paquete y una animación. Después, cada `step` tiene sus **acciones**, indentadas debajo.

Una acción más indentada espera a la de arriba. Por eso la API late **cuando** llega el pedido.

Un paso puede tener solo un texto: escribe `step : "Texto"`. Lo demás de un paso, y la línea `animate`, están en [Animación](animation.md).

## Paquetes

Un paquete es lo que viaja por una conexión.

```oak animated
flow right format 4

packet visita [size: 12, trail]
packet pedido "Pedido" [shape: pill, color: amber, size: 20]
packet dinero "$" [color: green, size: 24]
packet caja [icon: own:caja, shape: square, color: "#a8703a", size: 28]

icon caja "<svg viewBox='0 0 24 24'><path d='M3 7l9-4 9 4v10l-9 4-9-4zM3 7l9 4 9-4M12 11v10' fill='none' stroke='currentColor' stroke-width='2'/></svg>"

style node [radius: 12, shadow: soft]
style edge [weight: 2]

web "Web" [tech: react] @ 0,0
api "API" [tech: nestjs] @ 0,90
shop "Tienda" [icon: store] @ 0,180
stock "Bodega" [icon: warehouse] @ 0,270
users "Visitas" [icon: user] @ 420,0
bank "Banco" [icon: lock] @ 420,90
till "Caja" [icon: payment] @ 420,180
home "Casa" [icon: server] @ 420,270
web -> users : trail [carry: visita, every: 600ms, travel: back]
api -> bank : pill [carry: pedido]
shop -> till : circle [carry: dinero, every: 2s, speed: slow]
stock -> home : square [carry: caja]
```

![Cuatro flechas, una bajo otra; por cada una pasa un paquete una y otra vez: puntos con estela, óvalos con la palabra Pedido, círculos con un signo de peso y cuadrados con una caja](../images/es/scenes-packets.svg)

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

**Con `carry`** también puedes escribir `every` (de `200ms` a `60s`), `speed` (`slow`, `normal`, `fast`) y `travel` (`forward`, `back`, `both`). Funciona en las conexiones de `flow`, `architecture` y `state`, y en las relaciones de `er` y `class`. No funciona en una flecha libre, ni junto con `motion: dot`.

Aquí `speed` es para el paquete: una [animación tuya](#tus-propias-animaciones) en la misma conexión conserva su tiempo. Sin `carry`, `speed` y una animación tuya no van juntas.

`carry` no necesita un bloque `animate`. Pero sin él, las conexiones que no tienen paquete también corren. Para que se muevan solo los paquetes, agrega la línea `animate scene`.

El último paquete tiene [un ícono propio](icons.md#tus-propios-íconos): una línea `icon caja "<svg …>"`, y luego `own:caja`.

## Caminos largos y muchos paquetes

Un solo `send` puede cruzar varias conexiones, y puede mandar varios paquetes uno tras otro.

```oak animated
architecture right format 4

packet pedido "Pedido" [shape: pill, color: amber, size: 20]
packet item [color: teal, size: 14, trail]

web "Tienda web" [tech: react] @ 0,0
api "API de pedidos" [tech: nestjs] @ 290,0
queue "Cola" [tech: rabbitmq] @ 580,0
worker "Procesador" [tech: docker] @ 580,170
db "Pedidos" [tech: postgres] @ 290,170
web -> api : POST
api -> queue : publica
queue -> worker : consume
worker -> db : guarda

animate scene
  step : "Un pedido cruza todo el sistema" hold 4s
    send pedido web -> api -> queue -> worker -> db [over: 3200ms, ease: linear]
      set db [stroke: green, weight: 3]
  step : "Cinco productos, uno cada 250 ms" hold 4s
    send item web -> api -> queue [count: 5, every: 250ms, over: 1600ms]
```

![Un pedido viaja por cinco cajas y el borde de la base se pone verde; después cinco puntos chicos van uno detrás del otro hasta la cola](../images/es/scenes-long.svg)

| Escribo | Qué pasa |
|---|---|
| `send pedido web -> api -> queue` | un paquete pasa por las dos conexiones, sin parar |
| `[over: 3200ms]` | el camino completo dura eso; sin él, 900 ms por conexión |
| `[count: 5, every: 250ms]` | cinco paquetes, cada uno sale 250 ms después del anterior; sin ellos, 1 paquete, y 200 ms |
| `[ease: linear]` | la misma velocidad en todo el camino; sin él, `smooth` |

- Un camino tiene de 2 a 13 piezas.
- Cada par de vecinas necesita una conexión.

## Tus propias animaciones

```oak animated
architecture right format 4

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
| `scaleX`, `scaleY` | piezas y formas libres | solo el ancho o solo el alto, de `-4` a `4` |
| `blur`, `glow` | piezas y formas libres | necesita `format 4`: mira [efectos](effects.md) |
| `rotate` | piezas y formas libres | grados, que se suman al giro que ya tiene |
| `x`, `y` | piezas y formas libres | píxeles hacia la derecha y hacia abajo |
| `radius` | piezas y formas libres | las esquinas redondas |
| `shadowColor`, `shadowX`, `shadowY`, `shadowBlur`, `shadowOpacity` | piezas y formas libres | la sombra |
| `fill`, `stroke`, `textColor` | piezas | los colores |
| `color` | conexiones, relaciones, flechas y formas libres | el color |
| `opacity` | todas | de `0`, que no se ve, a `1` |
| `weight` | todas | el grosor de la línea |

Una misma animación sirve para piezas y para flechas: cada una toma solo lo que conoce. Las zonas, los carriles y los `namespace` toman solo `opacity`, y solo de las acciones de un paso. Los colores, la sombra, `weight` y `radius` llevan los mismos valores que en los [estilos](style-fields.md#quién-acepta-qué).

`scaleX` y `scaleY` son el tamaño de un solo lado, de `-4` a `4`, y necesitan `format 3` o superior. Un valor negativo da vuelta la pieza, como un espejo. Una animación también puede tener `burst`, de 4 a 40 chispas que salen de la pieza; necesita `format 3` o superior. En [Efectos](effects.md) están el color y la figura de las chispas, los anillos, la luz y el desenfoque.

```oak animated
architecture right format 4

motion flip 900ms
  at 50% [scaleX: -1]
  at 100% [scaleX: 1]

motion squash 600ms
  at 30% [scaleX: 1.15, scaleY: 0.82]
  at 60% [scaleX: 0.93, scaleY: 1.08]

motion ring 900ms [burst: 14]
  at 40% [scale: 1.1]

coupon "Cupón" [icon: payment, fill: "#fff3d6"]
cart "Carrito" [icon: server]
done "Pedido hecho" [icon: check, fill: "#e4f3e9"]
coupon -> cart
cart -> done

animate scene
  step : "scaleX da vuelta la caja" hold 1500ms
    play flip on coupon
  step : "scaleX y scaleY la aplastan" hold 1500ms
    play squash on cart [times: 2]
  step : "burst lanza chispas" hold 2s
    play ring on done
```

![Un cupón se da vuelta, un carrito se aplasta dos veces y una caja verde lanza chispas](../images/es/scenes-squash.svg)

`scale`, `scaleX`, `scaleY`, `rotate`, `x` e `y` mueven solo la pieza. Sus flechas se quedan donde están.

## Las acciones de un paso

Estas son todas las acciones. Cada una es una línea indentada bajo un `step`.

| Acción | Qué hace | Sus opciones | `over` sin ella | Necesita formato |
|---|---|---|---|---|
| `send pedido shop -> api -> db` | un paquete viaja | `count`, `every`, `ease` | 900 ms por conexión | 2 |
| `play latido on api` | reproduce una animación en una pieza, o `on shop -> api` | `times` | el tiempo de la animación | 2 |
| `set api [fill: green]` | cambia el aspecto, o un [medidor](data.md#medidores), hasta el fin de la vuelta | `ease` | 250 ms | 2 |
| `show api, shop -> api` | las hace aparecer | `with`, `ease` | 400 ms | 2 |
| `hide api, shop -> api` | las hace desaparecer | `with`, `ease` | 400 ms | 2 |
| `count ventas 0 -> 1000` | [un número sube o baja](#cuenta-un-número) | `before`, `after`, `with`, `ease` | 1200 ms | 3 |
| `write api "Pagado"` | [cambia un texto](#escribe-un-texto) | `with`, `on` | 500 ms | 3 |
| `camera api` | [mueve la vista](#mueve-la-vista) | `zoom`, `cut`, `ease` | 800 ms | 3 |
| `insert pedidos 1004, Gorro, 20, pagado` | [agrega una fila](data.md#acciones-que-cambian-los-datos) | | 400 ms | 3 |
| `update pedidos 1002 [estado: pagado]` | cambia celdas de una fila | | 400 ms | 3 |
| `delete pedidos 1002` | quita una fila | | 400 ms | 3 |
| `select pedidos [estado: pagado]` | marca filas hasta que termina el paso | | 400 ms | 3 |
| `data pedido "POST /cobros" [id: 7]` | [cambia un paquete](interaction.md#paquetes-con-campos) | | 250 ms | 3 |
| `value stock 2` | [cambia un dato de un escenario](interaction.md#datos-que-viven-en-el-dibujo) | | 400 ms | 3 |
| `run alerta on db` | corre un [efecto](effects.md) tuyo | | el tiempo del efecto | 4 |

Las opciones van entre corchetes, al final. En `set` van junto al aspecto: `set api [fill: green, over: 1s]`.

| Opción | Qué dice | Sin ella |
|---|---|---|
| `delay` | cuánto espera antes de empezar; la aceptan todas las acciones | nada |
| `over` | cuánto dura; todas menos `run` | el tiempo de la tabla de arriba |
| `ease` | cómo avanza, [igual que en una animación](#tus-propias-animaciones) | `smooth`; en `count`, `out` |
| `count`, `every` | cuántos paquetes, y el tiempo entre ellos | 1, y 200 ms |
| `times` | cuántas veces se repite | 1 |
| `with` | [cómo aparece](#mostrar-y-ocultar), [cómo cuenta](#cuenta-un-número) o [cómo escribe](#escribe-un-texto) | `fade`, `up`, `fade` |

- Cada tiempo lleva su unidad: `over: 1s` u `over: 800ms`.
- `play`, `set` y `run` toman una pieza o una conexión. `show` y `hide` toman varias.
- `set` cambia las mismas propiedades que una animación, y cuatro más que cambian de golpe: `line` y `dash`, en todas menos en las relaciones de `er` y `class`; `shadow`, en piezas y formas libres; y `fillTo`, en piezas.
- Un paquete puede ir en contra de la flecha: con `api -> db`, `send ok db -> api` funciona.
- Si varias conexiones unen las mismas dos piezas, se usa la primera del archivo que va en la dirección que escribes. Si no hay ninguna, se usa la primera en la otra dirección.
- `send` necesita conexiones, así que funciona en `flow`, `architecture`, `state`, `er` y `class`, y en las [secuencias](#mensajes-de-una-secuencia) necesita `format 3` o superior. En los otros tipos, las acciones sirven solo para las [formas libres](shapes-and-comments.md#formas-libres).

## Acciones una tras otra, o juntas

```oak animated
architecture right format 4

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
architecture right format 4

entry "Entrada" [tech: lb]
v1 "Versión 1" [tech: docker]
v2 "Versión 2" [tech: docker]
entry -> v1
entry -> v2

animate scene
  step : "Aparece la versión 2" hold 2s
    show v2 [with: grow]
      show entry -> v2 [with: draw]
  step : "La versión 1 desaparece" hold 2s
    hide v1, entry -> v1 [with: slide-down]
```

![Una caja aparece y se dibuja su flecha; luego otra caja y su flecha desaparecen](../images/es/scenes-show.svg)

Si la primera acción de una pieza es `show`, la pieza está oculta desde el inicio de la vuelta.

Una flecha no desaparece con su pieza, y una pieza no desaparece con su zona. Nómbralas también, como aquí `entry -> v1`.

| `with` | Qué se ve |
|---|---|
| `fade` | aparece o desaparece de a poco |
| `grow` | crece desde su centro, o se achica hacia él |
| `draw` | la línea se dibuja; solo para conexiones y flechas libres |
| `slide-left`, `slide-right`, `slide-up`, `slide-down` | se mueve un poco hacia ese lado mientras aparece o desaparece |

Solo las piezas y las formas libres crecen y se deslizan. En una conexión, una zona, un carril o un `namespace`, eso se ve como `fade`.

Con `format 4` también puedes usar aquí el nombre de una transición tuya. Todas están en [Transiciones](transitions.md).

## Cuenta un número

Para ventas, visitas o cualquier cosa que crece. `count pieza desde -> hasta` cambia el número del título de una caja, o del texto de una forma libre.

```oak animated
architecture right format 4

visits "0 visitas" [tech: react, width: 210]
sales "$0 vendidos" [tech: nestjs, width: 210]
orders "0 pedidos" [tech: postgres, width: 210]
visits -> sales
sales -> orders

animate scene
  step : "El día de la oferta" hold 4s
    count visits 0 -> 12480 [over: 2400ms]
    count sales 0 -> 8950 [with: wheel, before: "$", over: 2400ms]
    count orders 0 -> 318 [with: jump, over: 2400ms]
```

![Tres cajas cuyos números crecen: una cuenta hacia arriba, otra gira como un contador antiguo y otra cuenta y da un salto](../images/es/scenes-count.svg)

| Opción | Valores | Sin ella |
|---|---|---|
| `with` | `up`: el número cuenta; `wheel`: giran las cifras; `jump`: cuenta rápido y la caja salta | `up` |
| `before`, `after` | un texto alrededor del número: `before: "$"`, `after: " ms"` | nada |
| `ease` | como en una animación | `out` |

- Solo cambia el número del título, así que escribe el título con sus palabras: `"0 visitas"`.
- El número usa los separadores del idioma del dibujo, y los decimales de los dos extremos.
- Dale un `width` a la caja si el último número es mucho más largo que el primero.

## Escribe un texto

Para un estado que cambia: en espera, pagado, enviado. `write pieza "Texto"` cambia el texto chico de una caja; con `on: title`, el título.

```oak animated
architecture right format 4

order "Pedido 1042" [tech: nestjs, stereotype: "En espera", width: 220]
pay "Pago" [icon: payment, stereotype: "Sin empezar", width: 220]
box "Paquete" [icon: cloud, stereotype: "En la tienda", width: 220]
order -> pay
pay -> box

animate scene
  step : "Se consulta al banco" hold 2s
    write order "Pagando"
    write pay "Cobrando la tarjeta…" [with: type, over: 900ms]
  step : "El banco dice que sí" hold 2s
    write pay "Pagado" [with: flip]
      write box "En camino" [with: type]
        write order "Listo para enviar"
  step : "El título también cambia" hold 3s
    write order "Pedido 1042 listo" [on: title, with: flip]
```

![Tres cajas de un pedido cuyos textos chicos y título cambian: el pago se escribe letra a letra, se da vuelta y termina pagado](../images/es/scenes-write.svg)

| Opción | Valores | Sin ella |
|---|---|---|
| `with` | `fade`: desaparece el anterior y aparece el nuevo; `type`: letra por letra; `flip`: se da vuelta | `fade` |
| `on` | `title` o `subtitle` | `subtitle` |

- Una forma libre tiene un solo texto, y `write` cambia ese.
- `count` y `write` funcionan en cajas y formas libres, no en conexiones, zonas ni carriles.
- Una caja sin texto chico no le guarda lugar: dale uno, como aquí con `stereotype`.

## Mueve la vista

Para un diagrama grande: acércate a lo que está pasando. La vista nunca sale del dibujo.

```oak animated
architecture right format 4

packet pedido "Pedido" [shape: pill, color: amber, size: 20]

web "Tienda web" [tech: react]
api "API de pedidos" [tech: nestjs]
db "Pedidos" [tech: postgres]
queue "Cola" [tech: rabbitmq]
worker "Procesador" [tech: docker]
mail "Correo" [icon: mail]
web -> api
api -> db
api -> queue
queue -> worker
worker -> mail

animate scene
  step : "camera api · a una pieza" hold 1500ms
    camera api [zoom: 1.8]
  step : "camera follow pedido · con un paquete" hold 500ms
    camera follow pedido [zoom: 1.8]
    send pedido api -> queue -> worker -> mail [delay: 800ms, over: 3s]
  step : "camera all · todo el dibujo" hold 1500ms
    camera all
  step : "camera worker [cut] · de golpe" hold 1500ms
    camera worker [zoom: 2, cut]
  step : "y de vuelta" hold 2s
    camera all
```

![La vista se acerca a la API, va con un pedido hasta el correo, muestra todo el dibujo y salta al procesador](../images/es/scenes-camera.svg)

| Escribo | Qué se ve |
|---|---|
| `camera api` | la vista se acerca a esa pieza |
| `camera follow pedido` | va con el paquete del siguiente `send` de `pedido` |
| `camera all` | otra vez el dibujo completo |
| `[zoom: 1.8]` | cuánto se acerca, de 1 a 4; sin él, 1.6 |
| `[cut]` | cambia de golpe, sin el viaje |

- La vista se queda hasta el siguiente `camera`, o hasta el fin de la vuelta.
- `follow` necesita un `send` de ese paquete al mismo tiempo o después. Ponle un `delay` al `send` para que la vista llegue primero.

## Mensajes de una secuencia

Un paquete puede viajar por los mensajes de una [secuencia](types/sequence.md), y `set` puede marcar a quién participa. Esto necesita `format 3` o superior.

```oak animated
sequence format 4

packet consulta "GET /carro" [shape: pill, color: amber, size: 20]
packet respuesta "200" [shape: pill, color: green, size: 20]
packet lectura [color: blue, size: 14, trail]

actor web "Tienda web" [tech: react]
service api "API de pedidos" [tech: nestjs]
database db "Pedidos" [tech: postgres]

web -> api : pide el carro
api -> db : lee las filas
db --> api : filas
api --> web : el carro

animate scene
  step : "La consulta entra" hold 800ms
    send consulta web -> api
      set api [stroke: amber, weight: 3]
  step : "Se consulta la base" hold 800ms
    send lectura api -> db [count: 3, every: 250ms]
      send lectura db -> api
  step : "La respuesta vuelve" hold 3s
    send respuesta api -> web
      set web [fill: "#e4f3e9", stroke: green]
```

![Una consulta va de la tienda a la API, tres puntos van a la base y vuelven, y la respuesta pone verde a la tienda](../images/es/scenes-sequence.svg)

- Un `send` toma el siguiente mensaje entre esos dos, en el orden del archivo. Cuando no quedan más, vuelve a empezar por el primero.
- Una respuesta puede ir en contra de un mensaje: si no hay un mensaje en esa dirección, el paquete vuelve por el otro.

## Acciones con cada modo

Las mismas acciones se pueden reproducir con otro modo de [`animate`](animation.md#el-bloque-animate):

| Modo | Qué se ve |
|---|---|
| `scene` | todo está a la vista, y solo se mueven las acciones. Las piezas que nombra el propio paso, como en `step a, b`, no cambian nada |
| `build` | aparecen las piezas del paso y las de sus acciones, y medio segundo después empiezan las acciones |
| `walkthrough` | el paso se ve cerca y claro, y sus acciones ocurren ahí |
| `pulse` | las conexiones se mueven. No tiene pasos, así que las acciones no se reproducen |
| ninguno | lo mismo que `scene`, si algún paso tiene acciones |

`carry`, y `motion` en una pieza, se mueven en todos, y `once` no los detiene. Lo mismo pasa con una flecha con `motion: dot`, `dashes` o `glow`.

## El dibujo sin movimiento

Un dibujo fijo es el diagrama completo, como está antes de la primera acción. Están todas las piezas, también las que un `show` trae después. No hay paquetes ni textos de los pasos.

Una persona que [pide menos movimiento](animation.md#reproduce-y-detén-una-animación) ve lo mismo. Por eso, el diagrama también tiene que decir lo importante sin su escena.

## Qué cambio gana

Si dos cosas cambian la misma propiedad de la misma pieza, se ve la más fuerte. De la más débil a la más fuerte:

1. Su propio aspecto, con sus estilos.
2. Su `motion`, la que nunca para.
3. `set`, `show` y `hide`, hasta el fin de la vuelta.
4. `play`, solo mientras dura. Después se vuelve a ver lo de abajo.

Entre dos iguales, gana la que empieza después. Cuando la vuelta empieza de nuevo, todo está como al inicio.

## Nombres y límites

Un nombre que no existe, o un `send` entre dos piezas sin conexión, no detiene el dibujo. `render` te lo dice en [`warnings`](api.md#render) y `validate` lo da como un [problema](limits.md#errores-comunes), con su línea. Un paquete sin definición se dibuja como un punto.

| Qué | Límite |
|---|---|
| una vuelta con acciones | hasta 60 segundos |
| acciones en un diagrama | 200 |
| acciones indentadas una bajo otra | 8 niveles |
| piezas en el camino de un `send` | 13 |
| `count` de un `send`, `times` de un `play` | 600 |
| paquetes en pantalla al mismo tiempo | 60 |
| tamaño de un paquete | de 6 a 64 píxeles |
| tiempo de una animación | de 100 ms a 60 s |
| puntos de una animación | 20 |
| `zoom` de la cámara | de 1 a 4 |

Los otros números están en [Límites](limits.md#límites-de-lo-que-defines).

En las recetas hay dos escenas completas para copiar: [un pedido que viaja](recipes.md#enviar-un-pedido-como-paquete) y [una alarma que late](recipes.md#mostrar-una-alarma-que-late).
