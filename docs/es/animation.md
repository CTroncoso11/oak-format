# Animación

Un diagrama se puede mostrar paso a paso, o tener flechas que se mueven. Si quieres paquetes que viajan y cajas que cambian, lee esta página y luego [Escenas](scenes.md).

- [El bloque animate](#el-bloque-animate)
- [Pasos](#pasos)
- [Una flecha que se mueve](#una-flecha-que-se-mueve)
- [Reprodúcela](#reprodúcela)

## El bloque animate

```oak animated
architecture right
web "Web" [tech: react]
api "API" [tech: nestjs]
db "Pedidos" [tech: postgres]
web -> api : pedido nuevo
api -> db : guardar

animate build 8s loop
  step web
  step web -> api : "Llega el pedido" hold 2s
  step api -> db : "Lo guardamos"
```

![Cajas y flechas que aparecen una tras otra, con un texto debajo para cada paso](../images/es/animation.svg)

`animate [preset] [tiempo] [loop|once]`. Cada parte es opcional.

| Preset | Qué se ve | Textos de los pasos |
|---|---|---|
| `build` | las piezas aparecen una tras otra | sí |
| `walkthrough` | un paso se ve cerca y claro, y el resto se atenúa; las líneas siguen a la vista | sí |
| `pulse` | todo está a la vista y las conexiones se mueven | no |
| `scene` | todo está a la vista y solo se mueven las [acciones de los pasos](scenes.md) | sí |

`scene` y las acciones necesitan `format 2` al final de la primera línea.

El tiempo es el de una vuelta completa: `8s` o `800ms`. `loop` repite (por defecto) y `once` se detiene al final. En `pulse` no cambian cómo corren las conexiones: eso no tiene final.

Sin un preset, todas las flechas corren y los pasos no se usan. Así que, si escribes pasos, escribe también un preset. Solo un archivo con acciones no lo necesita: reproduce `scene`.

## Pasos

Cada `step` va indentado debajo de `animate`. Se ven en el orden de las líneas.

| Escribo | Qué hace |
|---|---|
| `step a, b` | muestra esas piezas, y las conexiones entre las que ya están |
| `step a -> b` | muestra las dos piezas y su conexión |
| `step a -> b, b -> c` | muestra un camino más largo |
| `step a : "Texto"` | escribe el texto debajo del dibujo mientras dura el paso |
| `step a -> b : "Texto" hold 2s` | lo mismo, y se queda 2 segundos |

**Tiempo.** Sin `hold`, un paso dura 1,7 segundos, o 2,6 segundos si tiene un texto. Un paso con acciones [dura lo que duran ellas](scenes.md#una-tras-otra-o-juntas). Un tiempo en la línea `animate` alarga o acorta todos los pasos, para que lo llenen. Si quieres el tiempo exacto de cada `hold`, no escribas ese otro.

**Lo que ningún paso nombra.** En `build` aparece al final, todo junto. En `walkthrough` queda atenuado. En `scene` está ahí, como todo lo demás. Las zonas, los carriles, los namespaces, los estados con otros estados dentro y las formas libres siempre están, y un paso no los puede nombrar. Una acción [sí](scenes.md#mostrar-y-ocultar).

**Sin pasos**, el motor sigue las conexiones. Si no hay, va de arriba abajo.

**Un mensaje de una secuencia** no tiene id, así que usa su lugar: `step steps.0` es el primero.

Un id de un paso que no está en el diagrama se ignora, y el paso igual ocupa su tiempo. El diagrama se dibuja, y `validate` da un aviso con la línea.

## Una flecha que se mueve

```oak animated
flow right
shop "Tienda"
api "Pedidos"
bank "Banco"
mail "Correo"
log "Registro"
shop -> api : dashes [motion: dashes]
api -> bank : dot [motion: dot]
bank -> mail : glow [motion: glow]
mail -> log : none [motion: none]
```

![Cuatro flechas: una con guiones que corren, una con un punto que viaja, una que brilla y una quieta](../images/es/animation-motion.svg)

| Campo | Valores |
|---|---|
| `motion` | `dashes` son guiones que corren por la línea, `dot` es un punto que viaja al otro extremo, `glow` hace que la línea brille y se apague, `none` la deja siempre quieta |
| `speed` | `slow`, `normal` (por defecto), `fast` |

Funcionan en las conexiones de flow, architecture y state, en las relaciones de er y class, y en las [flechas libres](shapes-and-comments.md#formas-libres).

Lo que escribes en una flecha gana sobre el preset:

| Preset | Una conexión con `motion` | Las otras conexiones |
|---|---|---|
| ninguno | se mueve siempre | también corren |
| `pulse` | se mueve siempre | también corren |
| `build` | se mueve después de aparecer | aparecen y quedan quietas |
| `walkthrough` | se mueve siempre, atenuada fuera de su paso | están quietas |
| `scene` | se mueve siempre | están quietas |

- Una flecha libre solo se mueve si tiene `motion`. Entonces se mueve siempre y nunca se atenúa.
- `once` no detiene una flecha con `motion`.
- Para que se mueva una sola flecha, usa `build`, `walkthrough` o `scene`, o escribe `motion: none` en las otras.
- `speed` sin `motion` cambia la velocidad de una conexión que ya corre: con `pulse` o sin preset.
- `speed` también cambia un [paquete](scenes.md#paquetes), pero no una [animación tuya](scenes.md#tus-propias-animaciones): su tiempo está en su línea `motion`.
- Puedes escribir las palabras solas: `[dot, fast]`. Escribe la clave en `motion: none` y `speed: normal`, porque otros campos también conocen esas palabras.

## Reprodúcela

```ts
import { mount, render } from 'oak-format';

const text = `flow right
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

- `render` con `animated: true` da un SVG que se mueve solo, también dentro de un `<img>`.
- `play()` en el visor usa el preset del texto. `play('build')` usa otro, y `play('scene')` reproduce solo las acciones. `stop()` la termina.
- El visor tiene un botón para reproducir si hay algo que reproducir: un bloque `animate`, una flecha con su propio `motion` o `speed`, una pieza con `motion`, o una conexión con `carry`.
- Con textos en los pasos, el dibujo que se mueve es más alto: van en una franja debajo.

**Dibujos fijos.** Sin `animated`, y en un canvas, el dibujo está completo y quieto. No tiene `motion`, `speed`, los paquetes, las acciones ni los textos de los pasos. Una pieza que un paso muestra después sí está.

**Menos movimiento.** Si una persona le pide al computador menos movimiento, nada se mueve y el visor no tiene botón para reproducir. Ve el dibujo completo, sin los paquetes y sin los textos de los pasos. Por eso, escribe lo importante también en el diagrama.

Si nada se mueve en tu propio computador, o no está el botón para reproducir, mira primero ese ajuste. En Windows está en Configuración > Accesibilidad > Efectos visuales > Efectos de animación.
