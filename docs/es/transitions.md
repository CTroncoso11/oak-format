# Transiciones

Cómo aparece una pieza y cómo desaparece.

| Quiero… | Página |
|---|---|
| un movimiento ya hecho para todo el dibujo | [Animación](animation.md) |
| una pieza que aparece o desaparece | **Transiciones** |
| una pieza que dice algo: éxito, error, alarma | [Efectos](effects.md) |
| decidir cada paso: paquetes, textos y cámara | [Escenas](scenes.md) |

Oak trae siete transiciones ya hechas, y con `format 4` haces las tuyas.

- [La transición más corta](#la-transición-más-corta)
- [Siete transiciones ya hechas](#siete-transiciones-ya-hechas)
- [Duración y suavidad](#duración-y-suavidad)
- [Una pieza detrás de otra](#una-pieza-detrás-de-otra)
- [Cambia una pieza por otra](#cambia-una-pieza-por-otra)
- [Tu propia transición](#tu-propia-transición)
- [Doce transiciones para copiar](#doce-transiciones-para-copiar)
- [Transiciones para cada clase de pieza](#transiciones-para-cada-clase-de-pieza)
- [Transiciones entre páginas](#transiciones-entre-páginas)
- [Límites y trampas](#límites-y-trampas)

## La transición más corta

```oak animated
architecture right format 4
tienda "Tienda" [tech: react]
api "Pedidos" [tech: nestjs, fill: "#e4f3e9", stroke: green]
tienda -> api
animate
  step hold 4s
    show tienda -> api [with: draw]
      show api [with: grow]
```

![Una tienda; de ella se dibuja una flecha, y en su punta crece desde el centro un servicio de pedidos verde](../images/es/transitions-first.svg)

`show` hace que una pieza aparezca, y `with` dice cómo. `show api [with: grow]` es todo lo que necesitas: una flecha que no nombras espera a sus dos cajas y se dibuja con la última. Aquí la línea de arriba la trae antes, para que la caja crezca en su punta. Más indentación quiere decir «después».

Para hacer que una pieza desaparezca, escribe `hide` en lugar de `show`. Son [acciones de un paso](scenes.md#las-acciones-de-un-paso), y necesitan `format 2` o superior al final de la primera línea.

## Siete transiciones ya hechas

Cada pieza desaparece y aparece de nuevo con la transición que lleva por nombre, una detrás de otra.

```oak animated
architecture right format 4

color cielo "#e0f2fe"
color hoja "#e4f3e9"
color arena "#fff1e8"
style node [radius: 14, shadow: soft, weight: 1.6]

zone cajas "Cajas y formas libres"
  aparecer "fade" [lines: ["poco a poco"], fill: cielo, stroke: blue] @ 20,40
  crecer "grow" [lines: ["desde su centro"], fill: cielo, stroke: blue] @ 20,140
  izquierda "slide-left" [lines: ["hacia la izquierda"], fill: hoja, stroke: green] @ 200,40
  derecha "slide-right" [lines: ["hacia la derecha"], fill: hoja, stroke: green] @ 380,40
  arriba "slide-up" [lines: ["hacia arriba"], fill: hoja, stroke: green] @ 200,140
  abajo "slide-down" [lines: ["hacia abajo"], fill: hoja, stroke: green] @ 380,140
zone lineas "Conexiones"
  tienda "Tienda" [lines: ["paga"], fill: arena, stroke: amber] @ 600,40
  banco "Banco" [lines: ["cobra"], fill: arena, stroke: amber] @ 600,140
tienda -> banco : draw [weight: 3, color: amber]

animate scene
  step hold 10s
    hide aparecer [with: fade, over: 600ms]
      show aparecer [with: fade, over: 900ms]
    hide crecer [with: grow, over: 600ms, delay: 600ms]
      show crecer [with: grow, over: 900ms]
    hide izquierda [with: slide-left, over: 600ms, delay: 1200ms]
      show izquierda [with: slide-left, over: 900ms]
    hide derecha [with: slide-right, over: 600ms, delay: 1800ms]
      show derecha [with: slide-right, over: 900ms]
    hide arriba [with: slide-up, over: 600ms, delay: 2400ms]
      show arriba [with: slide-up, over: 900ms]
    hide abajo [with: slide-down, over: 600ms, delay: 3000ms]
      show abajo [with: slide-down, over: 900ms]
    hide tienda -> banco [with: draw, over: 600ms, delay: 3600ms]
      show tienda -> banco [with: draw, over: 900ms]
```

![Seis cajas que desaparecen y vuelven a aparecer una detrás de otra, cada una a su manera, y una flecha entre una tienda y un banco que se recoge y se dibuja otra vez](../images/es/transitions.svg)

| `with` | Aparece | Desaparece | Sirve para |
|---|---|---|---|
| `fade` | poco a poco | poco a poco | todo; es la que hay sin `with` |
| `grow` | desde su centro | hacia su centro | algo nuevo: una copia, una alarma, una nota |
| `draw` | la línea se dibuja desde su inicio | la línea se recoge | conexiones y flechas libres |
| `slide-left`, `slide-right` | se mueve un poco hacia ese lado | sigue hacia el mismo lado | cosas que siguen un camino |
| `slide-up`, `slide-down` | lo mismo, hacia arriba o abajo | lo mismo | capas, versiones, listas |

Un deslizamiento (`slide`) dice hacia dónde **va** la pieza, no desde dónde viene: `slide-left` aparece desde la derecha.

## Duración y suavidad

```oak animated
flow right format 4

style node [radius: 18, textColor: "#ffffff", shadow: soft]
a "linear" [sub: "siempre igual de rápido", fill: "#5a6b6f", stroke: "#5a6b6f", w: 170] @ 0,0
b "in" [sub: "empieza despacio", fill: "#2f6db5", stroke: "#2f6db5", w: 170] @ 0,70
c "out" [sub: "termina despacio", fill: "#0b4f59", stroke: "#0b4f59", w: 170] @ 0,140
d "smooth" [sub: "las dos: la de siempre", fill: "#3e7d2c", stroke: "#3e7d2c", w: 170] @ 0,210
e "back" [sub: "se pasa un poco", fill: "#a8560f", stroke: "#a8560f", w: 170] @ 0,280
f "[0.9, 0, 0.1, 1]" [sub: "una curva tuya", fill: "#8f2f3d", stroke: "#8f2f3d", w: 170] @ 0,350
shape meta rect [width: 186, height: 422, color: green, line: dashed, radius: 24] @ 412,-8

animate scene
  step hold 3s
    set a [x: 420, over: 1600ms, delay: 400ms, ease: linear]
    set b [x: 420, over: 1600ms, delay: 400ms, ease: in]
    set c [x: 420, over: 1600ms, delay: 400ms, ease: out]
    set d [x: 420, over: 1600ms, delay: 400ms, ease: smooth]
    set e [x: 420, over: 1600ms, delay: 400ms, ease: back]
    set f [x: 420, over: 1600ms, delay: 400ms, ease: [0.9, 0, 0.1, 1]]
  step hold 2s
    set a [x: 0, over: 1600ms, ease: linear]
    set b [x: 0, over: 1600ms, ease: in]
    set c [x: 0, over: 1600ms, ease: out]
    set d [x: 0, over: 1600ms, ease: smooth]
    set e [x: 0, over: 1600ms, ease: back]
    set f [x: 0, over: 1600ms, ease: [0.9, 0, 0.1, 1]]
```

![Seis cajas en una carrera hacia una meta punteada: parten y llegan al mismo tiempo, pero cada una va a su ritmo, y la que se llama back se pasa de la meta y vuelve](../images/es/transitions-ease.svg)

Las seis parten juntas y llegan juntas. Solo cambia la manera.

| Opción | Qué dice | Sin ella |
|---|---|---|
| `over` | cuánto tarda: `over: 600ms` | en `show` y `hide`, 400 ms o el tiempo de [tu propia transición](#tu-propia-transición); en `set`, 250 ms |
| `delay` | cuánto espera antes de empezar | nada |
| `ease` | cómo va: `linear`, `in`, `out`, `smooth`, `back` o cuatro números | `smooth` |

- Para que una pieza aparezca, `out` y `back` se ven bien: la pieza va rápido al principio y descansa al final. Para que desaparezca, usa `in`.
- De 300 a 700 ms es un buen tiempo para una caja. Con menos de 200 ms la gente no la ve, y con más de un segundo espera.
- Los cuatro números son los de `cubic-bezier` en CSS. El primero y el tercero van de 0 a 1. El segundo y el cuarto van de -2 a 3: fuera de 0 a 1, la pieza se pasa y vuelve.
- `ease` funciona igual en `send`, `set` y `camera`, y en los [puntos de una animación](scenes.md#tus-propias-animaciones).

## Una pieza detrás de otra

Una acción más indentada espera a la que tiene arriba. Las que tienen la misma indentación empiezan juntas, y un `delay` hace la cascada.

```oak animated
architecture right format 4

style node [radius: 12, shadow: soft]
style edge [weight: 2, color: blue]

tienda "Tienda" [tech: react]
api "API" [tech: nestjs]
zone servicios "Servicios"
  pedidos "Pedidos" [tech: postgres, fill: "#e0f2fe", stroke: blue]
  buscador "Buscador" [tech: elasticsearch, fill: "#e4f3e9", stroke: green]
  sesiones "Sesiones" [tech: redis, fill: "#fff1e8", stroke: amber]
tienda -> api
api -> pedidos
api -> buscador
api -> sesiones

animate scene
  step : "Primero, la entrada" hold 2600ms
    show tienda [with: slide-right]
      show tienda -> api [with: draw]
        show api [with: grow, ease: back]
  step : "Después los servicios, uno detrás de otro" hold 4s
    show api -> pedidos [with: draw]
    show api -> buscador [with: draw, delay: 200ms]
    show api -> sesiones [with: draw, delay: 400ms]
    show pedidos [with: slide-right, delay: 300ms]
    show buscador [with: slide-right, delay: 500ms]
    show sesiones [with: slide-right, delay: 700ms]
```

![Aparece una tienda, se dibuja una flecha hasta la API y después aparecen tres servicios uno detrás de otro, cada uno con su flecha](../images/es/transitions-cascade.svg)

- En el primer paso cada cosa espera el final de la anterior.
- En el segundo paso cada flecha empieza 200 ms después de la de arriba, y su caja llega cuando la flecha ya casi está.
- De 100 a 200 ms entre dos piezas es suficiente. Con muchas piezas, acórtalo.
- Una línea puede traer varias piezas a la vez: `show pedidos, buscador, sesiones [with: grow]`.

## Cambia una pieza por otra

Pon dos piezas en el mismo lugar. En un solo paso, esconde la primera y muestra la segunda.

```oak animated
architecture right format 4

packet visita [size: 12, color: teal]
style node [radius: 12, shadow: soft]
style edge [weight: 2]

gente "Clientes" [icon: user, stereotype: "en la web"] @ 0,0
entrada "Entrada" [tech: lb] @ 260,0
vieja "Tienda 1.8" [tech: docker, fill: "#eceae6", stroke: gray] @ 520,0
nueva "Tienda 2.0" [tech: docker, fill: "#e4f3e9", stroke: green] @ 520,0
gente -> entrada
entrada -> vieja [color: gray]
entrada -> nueva [color: green]

animate scene
  step : "Todos usan la versión 1.8" hold 3s
    send visita gente -> entrada -> vieja [count: 3, every: 400ms]
  step : "La versión 2.0 toma su lugar" hold 1800ms
    hide entrada -> vieja [with: draw, over: 300ms]
    hide vieja [with: slide-up, over: 600ms, ease: in]
    show nueva [with: slide-up, over: 600ms, delay: 250ms, ease: out]
    show entrada -> nueva [with: draw, delay: 400ms]
  step : "Y nadie ve un corte" hold 3500ms
    send visita gente -> entrada -> nueva [count: 3, every: 400ms]
```

![Las visitas van a la versión 1.8 de una tienda; la caja se va hacia arriba y desaparece, la de la versión 2.0 aparece desde abajo en el mismo lugar, y las visitas van a ella](../images/es/transitions-swap.svg)

- Usa la misma transición en las dos, y el ojo sigue un solo movimiento.
- Un `delay` en la segunda deja que la primera se vaya antes de que los textos queden uno sobre otro.
- La flecha de la vieja no se va sola. Escóndela también, como aquí.
- El dibujo quieto tiene las dos piezas. La que va después en el archivo queda delante, así que escribe la nueva más abajo.

## Tu propia transición

Con `format 4` dices cómo se ve una pieza en cada momento mientras aparece. Después usas el nombre en `with`.

```oak animated
architecture right format 4

transition asentar 900ms
  at 0% [y: -46, scale: 0.8, rotate: -8, opacity: 0]
  at 60% [y: 6, scale: 1.06, rotate: 2, opacity: 1]
  at 100% [y: 0, scale: 1, rotate: 0, ease: out]

style .momento [line: dashed, stroke: gray, radius: 14]
inicio "at 0%" [lines: ["arriba, chica, girada"], class: momento] @ 0,60
medio "at 60%" [lines: ["se pasa un poco"], class: momento] @ 200,60
final "at 100%" [lines: ["en su lugar"], class: momento] @ 400,60
pedido "Pedido nuevo" [icon: container, lines: ["los tres juntos"], fill: "#fff1e8", stroke: amber, radius: 14, shadow: soft] @ 640,60

animate scene
  step hold 3200ms
    set inicio [y: -46, scale: 0.8, rotate: -8, opacity: 0.5, over: 1ms]
    set medio [y: 6, scale: 1.06, rotate: 2, over: 1ms]
    show pedido [with: asentar, delay: 300ms]
  step
    hide pedido [with: asentar]
```

![Tres cajas punteadas muestran los momentos de una transición: arriba, chica y girada; pasada un poco; y en su lugar. Al lado, un pedido aparece con los tres juntos y desaparece al revés](../images/es/transitions-own.svg)

`transition nombre tiempo`, y debajo una línea por cada momento: `at 60% [cómo está]`.

1. **`at 0%`** es cómo está la pieza antes de que la veas. Escribe aquí de dónde viene.
2. **Un punto en el medio** es opcional. Úsalo para pasarse un poco y volver.
3. **`at 100%`** es la pieza en su lugar. Sin esta línea la pieza termina como es, así que muchas transiciones necesitan una sola línea, `at 0%`.

`show` va del primer punto al último, y `hide` va al revés. Escribes una transición y tienes las dos.

| Propiedad | Qué hace | Valores |
|---|---|---|
| `x`, `y` | la mueve, en píxeles a la derecha y hacia abajo | hasta 4000 a cada lado |
| `scale` | su tamaño | 0 a 4 |
| `scaleX`, `scaleY` | solo su ancho, o solo su alto; un número negativo la da vuelta | -4 a 4 |
| `rotate` | grados, como las agujas del reloj | hasta 3600 a cada lado |
| `opacity` | de nada a toda | 0 a 1 |
| `blur` | desenfocada | 0 a 12 |
| `glow` | luz alrededor, con el color de su borde | 0 a 24 |
| `fill`, `stroke`, `textColor`, `color` | empieza con otro color | un color |
| `weight`, `radius`, `shadowBlur` y el resto de la sombra | empieza con otro borde, esquina o sombra | como en [estilos](style-fields.md#quién-acepta-qué) |

- `ease` en un punto dice cómo la pieza **llega a** ese punto. En el primer punto no hace nada.
- La pieza siempre aparece también poco a poco, aunque no escribas `opacity`. Para verla desde el primer momento, escribe `opacity: 1` en `at 0%`.
- El tiempo va de `100ms` a `60s`, con hasta 20 puntos. Un `over` en la acción gana sobre el tiempo de la transición.

## Doce transiciones para copiar

Estas seis son tranquilas, para piezas de todos los días. Cada botón bajo el código copia una. Pégala debajo de la primera línea de tu archivo, que necesita `format 4`.

```oak animated pieces
architecture right format 4

# subir: desde abajo
transition subir 500ms
  at 0% [y: 36, opacity: 0]
  at 100% [y: 0, ease: out]
# caer: cae y se detiene
transition caer 600ms
  at 0% [y: -44, opacity: 0]
  at 70% [y: 5, opacity: 1]
# deslizar: de un lado, borrosa
transition deslizar 550ms
  at 0% [x: -60, opacity: 0, blur: 5]
  at 100% [x: 0, blur: 0, ease: out]
# enfocar: de borrosa a clara
transition enfocar 700ms
  at 0% [scale: 1.08, opacity: 0, blur: 12]
# asentar: una llegada suave
transition asentar 650ms
  at 0% [scale: 0.9, opacity: 0]
  at 60% [scale: 1.04, opacity: 1]
# desplegar: como una persiana
transition desplegar 500ms
  at 0% [scaleY: 0, opacity: 0]
  at 75% [scaleY: 1.06, opacity: 1]

style .calma [radius: 14, shadow: soft, fill: "#e0f2fe", stroke: blue]
zone calma "Tranquilas"
  a "subir" [lines: ["desde abajo"], class: calma] @ 20,60
  b "caer" [lines: ["cae y se detiene"], class: calma] @ 200,60
  c "deslizar" [lines: ["de un lado, borrosa"], class: calma] @ 380,60
  d "enfocar" [lines: ["de borrosa a clara"], class: calma] @ 20,160
  e "asentar" [lines: ["una llegada suave"], class: calma] @ 200,160
  f "desplegar" [lines: ["como una persiana"], class: calma] @ 380,160

animate scene
  step hold 10s
    hide a [with: subir, over: 600ms]
      show a [with: subir, over: 900ms]
    hide b [with: caer, over: 600ms, delay: 600ms]
      show b [with: caer, over: 900ms]
    hide c [with: deslizar, over: 600ms, delay: 1200ms]
      show c [with: deslizar, over: 900ms]
    hide d [with: enfocar, over: 600ms, delay: 1800ms]
      show d [with: enfocar, over: 900ms]
    hide e [with: asentar, over: 600ms, delay: 2400ms]
      show e [with: asentar, over: 900ms]
    hide f [with: desplegar, over: 600ms, delay: 3000ms]
      show f [with: desplegar, over: 900ms]
```

![Seis cajas azules que desaparecen y vuelven a aparecer una detrás de otra: desde abajo, cayendo, desde un lado, de borrosa a clara, creciendo un poco y abriéndose como una persiana](../images/es/transitions-calm.svg)

Y estas seis piden atención. Usa una, para la pieza que importa:

```oak animated pieces
architecture right format 4

# inclinar: se ladea y vuelve
transition inclinar 700ms
  at 0% [scale: 0.9, rotate: -14, opacity: 0]
  at 60% [scale: 1.03, rotate: 3, opacity: 1]
# acercar: viene de muy lejos
transition acercar 550ms
  at 0% [scale: 0.4, opacity: 0, blur: 8]
  at 70% [scale: 1.06, opacity: 1, blur: 0]
# voltear: gira como una carta
transition voltear 650ms
  at 0% [scaleX: -1, opacity: 0]
  at 50% [scaleX: 0, opacity: 1, ease: in]
  at 100% [scaleX: 1, ease: out]
# girar: media vuelta
transition girar 750ms
  at 0% [rotate: -180, scale: 0, opacity: 0]
# neon: una luz que se prende
transition neon 900ms
  at 0% [opacity: 0, glow: 0]
  at 20% [opacity: 1, glow: 24]
  at 35% [opacity: 0.3, glow: 4]
  at 55% [opacity: 1, glow: 20]
# sellar: golpea el papel
transition sellar 500ms
  at 0% [scale: 1.5, opacity: 0]
  at 60% [scale: 0.94, opacity: 1, ease: in]

style .fuerte [radius: 14, shadow: soft, fill: "#fff1e8", stroke: amber]
zone fuerte "Con carácter"
  a "inclinar" [lines: ["se ladea y vuelve"], class: fuerte] @ 20,60
  b "acercar" [lines: ["viene de muy lejos"], class: fuerte] @ 200,60
  c "voltear" [lines: ["gira como una carta"], class: fuerte] @ 380,60
  d "girar" [lines: ["media vuelta"], class: fuerte] @ 20,160
  e "neon" [lines: ["una luz que se prende"], class: fuerte] @ 200,160
  f "sellar" [lines: ["golpea el papel"], class: fuerte] @ 380,160

animate scene
  step hold 10s
    hide a [with: inclinar, over: 600ms]
      show a [with: inclinar, over: 900ms]
    hide b [with: acercar, over: 600ms, delay: 600ms]
      show b [with: acercar, over: 900ms]
    hide c [with: voltear, over: 600ms, delay: 1200ms]
      show c [with: voltear, over: 900ms]
    hide d [with: girar, over: 600ms, delay: 1800ms]
      show d [with: girar, over: 900ms]
    hide e [with: neon, over: 600ms, delay: 2400ms]
      show e [with: neon, over: 900ms]
    hide f [with: sellar, over: 600ms, delay: 3000ms]
      show f [with: sellar, over: 900ms]
```

![Seis cajas naranjas que desaparecen y vuelven a aparecer una detrás de otra: ladeada, desde muy lejos, girando como una carta, dando vueltas, parpadeando como una luz y cayendo como un sello](../images/es/transitions-strong.svg)

Para usar las mismas en muchos archivos, ponlas en un [paquete](packages.md).

## Transiciones para cada clase de pieza

```oak animated
architecture right format 4

transition subir 500ms
  at 0% [y: 36, opacity: 0]
transition tinta 700ms
  at 0% [opacity: 0, color: amber, weight: 8]

style node [radius: 12, shadow: soft]
style edge [weight: 2]

entrada "Entrada" [tech: lb] @ 0,90
zone norte "Norte"
  api1 "Pedidos" [tech: nestjs] @ 260,40
  db1 "Datos" [tech: postgres] @ 480,40
zone sur "Sur, para emergencias"
  api2 "Pedidos" [tech: nestjs, fill: "#e4f3e9", stroke: green] @ 260,190
  db2 "Copia" [tech: postgres, fill: "#e4f3e9", stroke: green] @ 480,190
entrada -> api1
entrada -> api2 [color: green]
api1 -> db1
api2 -> db2 [color: green]
shape nota note "Cambio a las 14:05" [color: amber, fill, width: 150, height: 56, rotate: -4] @ 10,190

animate scene
  step : "El norte no responde" hold 2s
    set api1 [stroke: red, opacity: 0.4, over: 500ms]
    set db1 [stroke: red, opacity: 0.4, over: 500ms]
    set entrada -> api1 [color: red, opacity: 0.4, over: 500ms]
    set api1 -> db1 [color: red, opacity: 0.4, over: 500ms]
  step : "El sur toma su lugar" hold 5s
    show sur [with: fade]
      show api2, db2 [with: subir]
        show api2 -> db2 [with: draw]
        show entrada -> api2 [with: tinta]
          show nota [with: grow, ease: back]
```

![Las cajas del norte se ponen pálidas; después aparece la zona del sur, aparecen sus dos cajas desde abajo, se dibujan las flechas y a la izquierda crece una nota](../images/es/transitions-pieces.svg)

| Pieza | De las ya hechas | De tu propia transición toma |
|---|---|---|
| una caja, un estado, una tabla, una clase | todas menos `draw` | todo |
| una [forma libre](shapes-and-comments.md#formas-libres) | todas menos `draw` | todo, con `color` en lugar de `fill`, `stroke` y `textColor` |
| una conexión, una relación, una flecha libre | `fade`, `draw` | `opacity`, `color` y `weight` |
| una zona, un carril, un `namespace` | `fade` | `opacity` |

Lo que una pieza no puede hacer se ve como `fade`, sin aviso. Así una transición puede traer cajas y flechas en la misma línea. Solo `draw` en algo que no es una línea da un aviso.

Una zona aparece sin sus cajas, y una caja aparece sin sus flechas. Nómbralas todas, como en este ejemplo.

## Transiciones entre páginas

En un archivo con [varias páginas](pages.md), la línea `transition pages` dice cómo aparece cada página. Necesita `[format: 4]`.

```oak
pages "Tienda en línea" [format: 4]

transition hojear 500ms
  at 0% [x: 90, rotate: 3, opacity: 0]
  at 100% [x: 0, rotate: 0, ease: out]
transition pages hojear

page mapa "Mapa"
  architecture right
  web "Web" [tech: react]
  api "API" [tech: nestjs]
  db "Pedidos" [tech: postgres]
  web -> api -> db

page pedido "Pedido"
  flow right
  pagar "Pagar"
  empacar "Empacar"
  enviar "Enviar"
  pagar -> empacar -> enviar
```

![La primera página: el mapa de la tienda, con una web, una API y una base de datos](../images/es/transitions-pages.svg)

| Escribo | La página nueva |
|---|---|
| `transition pages fade` | aparece poco a poco |
| `transition pages slide` | aparece desde la derecha |
| `transition pages zoom` | aparece un poco más cerca |
| `transition pages hojear` | aparece con tu transición `hojear` |
| nada | está ahí de inmediato |

La ves en un visor, cuando cambia la página. Una imagen tiene una sola página, así que no está en el SVG de `render`.

```ts
import { mount } from 'oak-format';

export function withButton(place: HTMLElement, next: HTMLButtonElement, text: string): void {
  const viewer = mount(place, text);
  next.addEventListener('click', () => void viewer.showPage('pedido'));
}
```

- La línea va antes de la primera `page`, una vez para todas.
- Las transiciones ya hechas tardan 400 ms. La tuya tarda lo que ella dice.
- Aparece la página nueva; la anterior desaparece de inmediato.
- Las transiciones del archivo también son para las páginas: cada una puede usar `hojear` en sus propios pasos.

## Límites y trampas

**Escondida o no al empezar.** Decide la primera acción de una pieza. Si es `show`, la pieza está escondida desde el inicio de la vuelta. Si es `hide`, `set` o `play`, o si no hay ninguna, está ahí. Cuando la vuelta empieza de nuevo, todo está como al inicio.

**Un dibujo quieto tiene todas las piezas**, también las que un `show` trae después. Lo mismo ve una persona que [pide menos movimiento](animation.md#reproduce-y-detén-una-animación).

**Una vuelta que termina vacía parece rota.** Si escondes todo al final, la gente ve un dibujo en blanco antes de que empiece de nuevo. Deja en el último paso algo para leer y un `hold`. Para mostrar también cómo desaparece, primero `hide` y después `show`, como en [siete transiciones ya hechas](#siete-transiciones-ya-hechas).

**El paso no espera al texto.** Un paso con acciones dura lo que duran ellas. Si tiene un texto, escribe un `hold` de 2 o 3 segundos.

**Nombres.** `fade`, `grow`, `draw` y los cuatro `slide-` son siempre los de Oak en `show` y `hide`, y `fade`, `slide` y `zoom` en `transition pages`. Dale otro nombre a la tuya. Un nombre que no existe se ve como `fade`, con un aviso.

**En un diagrama de estados** una transición es una conexión entre estados, así que ahí no puedes escribir esta. Ponla en un [paquete](packages.md), o antes de las páginas de un archivo con páginas.

**`blur` y `glow`** son pesados de dibujar. Hasta 20 piezas pueden tenerlos al mismo tiempo; las demás aparecen sin ellos, con un aviso.
