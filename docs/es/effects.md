# Efectos

Un efecto hace que una pieza diga algo: funcionó, falló, mira aquí. Para que una caja aparezca o desaparezca, ve a [Transiciones](transitions.md).

| Quiero… | Página |
|---|---|
| un movimiento ya hecho para todo el dibujo | [Animación](animation.md) |
| una pieza que aparece o desaparece | [Transiciones](transitions.md) |
| una pieza que dice algo: éxito, error, alarma | **Efectos** |
| decidir cada paso: paquetes, textos y cámara | [Escenas](scenes.md) |

Un efecto es un grupo pequeño de acciones con nombre. Lo escribes una vez y lo corres en cualquier pieza.

Todo esto necesita [`format 4`](format4.md) al final de la primera línea.

- [Un primer efecto](#un-primer-efecto)
- [Dónde correr un efecto](#dónde-correr-un-efecto)
- [Qué puede llevar un efecto](#qué-puede-llevar-un-efecto)
- [Chispas](#chispas)
- [Anillos y luz](#anillos-y-luz)
- [Brillo y desenfoque](#brillo-y-desenfoque)
- [Once efectos para copiar](#once-efectos-para-copiar)
- [Comparte efectos en un paquete](#comparte-efectos-en-un-paquete)
- [Límites y trampas](#límites-y-trampas)

## Un primer efecto

```oak animated
architecture right format 4

motion sacudir 450ms
  at 20% [x: -8]
  at 40% [x: 8]
  at 60% [x: -5]
  at 80% [x: 5]
motion fiesta 1200ms [burst: 10, burstColor: amber, burstFigure: star, ripple: 2]
  at 35% [scale: 1.1, ease: out]

effect fallar target
  set target [stroke: red, fill: "#fdecec", weight: 3]
  play sacudir on target
effect lograr target
  play fiesta on target
  set target [stroke: green, fill: "#e4f3e9", weight: 3]

packet pedido "Pedido" [shape: pill, color: teal, size: 20]
style node [radius: 12, shadow: soft]
style edge [weight: 2]

tienda "Tienda" [tech: react]
tarjeta "Tarjeta" [icon: payment, stereotype: "banco"]
billetera "Billetera" [icon: lock, stereotype: "saldo", stroke: green]
recibo "Recibo" [icon: mail, stereotype: "por correo"]
tienda -> tarjeta
tienda -> billetera
tarjeta -> recibo
billetera -> recibo

animate scene
  step : "Rechazan la tarjeta" hold 2800ms
    send pedido tienda -> tarjeta
      run fallar on tarjeta
  step : "La billetera paga y llega el recibo" hold 5s
    send pedido tienda -> billetera
      run lograr on billetera
        send pedido billetera -> recibo
          set recibo [stroke: green, weight: 3]
```

![Un pedido va a una tarjeta, que se sacude y se pone roja; después va a una billetera, que salta con estrellas y anillos y se pone verde, y llega un recibo](../images/es/effects.svg)

1. `effect nombre target` lo abre. La palabra `target` es siempre la misma: es el lugar de la pieza.
2. Debajo van [acciones](scenes.md#las-acciones-de-un-paso), como en un paso, con `target` donde va el id.
3. `run fallar on tarjeta`, en un paso, las reproduce en esa pieza.

Si cambias el efecto, cambia en todos los lugares que lo corren.

## Dónde correr un efecto

```oak animated
architecture right format 4

motion golpe 500ms
  at 40% [scale: 1.08]
motion onda 1s [ripple: 2]

effect despertar target
  play golpe on target
    set target [stroke: green, fill: "#e4f3e9", weight: 3]
    play onda on target
effect pasar target
  set target [color: green, weight: 4, over: 400ms]
    set target [weight: 2.4, over: 400ms]

style node [radius: 12, shadow: soft]

sensor "Sensor" [icon: chip, stereotype: "en la puerta", stroke: green]
eventos "Eventos" [tech: kafka, stroke: green]
reglas "Reglas" [tech: python, stroke: green]
celular "Celular" [tech: mobile, stroke: green]
sensor -> eventos -> reglas -> celular

animate scene
  step : "Uno detrás de otro" hold 4800ms
    run despertar on sensor
      run pasar on sensor -> eventos
        run despertar on eventos
  step : "Y el resto con una espera corta entre ellos" hold 4500ms
    run pasar on eventos -> reglas
    run despertar on reglas [delay: 400ms]
    run pasar on reglas -> celular [delay: 800ms]
    run despertar on celular [delay: 1200ms]
```

![Un sensor late, lanza un anillo y se pone verde; después la flecha, la caja de eventos y todo el resto del camino hasta un celular](../images/es/effects-run.svg)

| Escribo | Qué hace |
|---|---|
| `run despertar on sensor` | en una caja, o en cualquier [pieza que se mueve](transitions.md#transiciones-para-cada-clase-de-pieza) |
| `run pasar on sensor -> eventos` | en una conexión |
| `run despertar on reglas [delay: 400ms]` | espera, y después reproduce todo el efecto |
| una acción más indentada que un `run` | empieza cuando termina la última acción del efecto |

Un `run` toma una sola pieza y solo `delay`. No tiene `over`: los tiempos están dentro del efecto.

Una caja y una conexión no aceptan los mismos campos: una caja tiene `stroke` y `fill`, y una conexión tiene `color`. Por eso, escribe un efecto para las cajas y otro para las flechas, como aquí. Un `set` con un campo que la pieza no tiene da un aviso. Un [`motion`](scenes.md#tus-propias-animaciones) lo da solo cuando la pieza no puede tomar nada de él: por ejemplo, un `scale` solo en una conexión.

## Qué puede llevar un efecto

| Acción | En un efecto |
|---|---|
| `play sacudir on target` | una [animación tuya](scenes.md#tus-propias-animaciones) |
| `set target [stroke: red]` | un aspecto que queda hasta que termina la vuelta |
| `show target [with: subir]`, `hide target` | con cualquier [transición](transitions.md) |
| `camera target [zoom: 1.5]` | la cámara se acerca |
| `write target "Caído"`, `count target 0 -> 90` | cambia el [texto de la pieza](data.md#acciones-que-cambian-los-datos) |

- La indentación y `delay` funcionan como en un paso: más indentado es «después», igual es «juntos».
- `target` es la única pieza que un efecto puede nombrar. Una acción con otro id es un error.
- Un efecto no puede correr otro. Para unir dos, escribe dos líneas `run`.

## Chispas

`burst` lanza chispas desde el centro de la pieza. Va en la línea de un `motion`.

```oak animated
architecture right format 4

motion gotas 1500ms [burst: 8]
  at 30% [scale: 1.1]
motion circulos 1500ms [burst: 8, burstColor: blue, burstFigure: circle]
  at 30% [scale: 1.1]
motion cuadros 1500ms [burst: 8, burstColor: teal, burstFigure: square]
  at 30% [scale: 1.1]
motion estrellas 1500ms [burst: 8, burstColor: amber, burstFigure: star]
  at 30% [scale: 1.1]
motion corazones 1500ms [burst: 8, burstColor: red, burstFigure: heart]
  at 30% [scale: 1.1]
motion muchas 1500ms [burst: 20, burstColor: "#7c3aed", burstFigure: star]
  at 30% [scale: 1.1]

style node [radius: 14, shadow: soft]
a "drop" [lines: ["la de siempre"], stroke: gray] @ 0,0
b "circle" [lines: ["8 chispas"], stroke: blue] @ 250,0
c "square" [lines: ["8 chispas"], stroke: teal] @ 500,0
d "star" [lines: ["8 chispas"], stroke: amber] @ 0,170
e "heart" [lines: ["8 chispas"], stroke: red] @ 250,170
f "star" [lines: ["20 chispas"], stroke: "#7c3aed"] @ 500,170

animate scene
  step hold 2800ms
    play gotas on a
    play circulos on b [delay: 150ms]
    play cuadros on c [delay: 300ms]
    play estrellas on d [delay: 450ms]
    play corazones on e [delay: 600ms]
    play muchas on f [delay: 750ms]
```

![Seis cajas que lanzan chispas: gotas de muchos colores, círculos azules, cuadrados verde azulado, estrellas ámbar, corazones rojos y muchas estrellas violetas](../images/es/effects-burst.svg)

| Campo | Valores | Sin él |
|---|---|---|
| `burst` | cuántas: 4 a 40 | no hay chispas |
| `burstFigure` | `drop`, `circle`, `square`, `star`, `heart` | `drop` |
| `burstColor` | la paleta, `"#rrggbb"` o [un color del archivo](styles.md#tus-propios-colores-y-estilos) | cinco colores cálidos y verdes |

- `burst` por sí solo necesita `format 3` o superior. Su color y su figura necesitan `format 4`.
- Las chispas llegan hasta 100 píxeles fuera de la pieza, y el dibujo crece para que quepan. Pon la pieza lejos del borde.
- De 8 a 16 es suficiente. Cada chispa agrega cerca de 1 KB al archivo.
- En una conexión salen de su mitad.

## Anillos y luz

```oak animated
architecture right format 4

motion uno 1600ms [ripple: 1]
motion tres 1600ms [ripple: 3]
motion cinco 1600ms [ripple: 5]
motion luz 1600ms [shine]
motion ambos 1600ms [ripple: 2, shine]

style node [radius: 14, shadow: soft]
a "ripple: 1" [lines: ["un anillo"], stroke: blue, fill: "#e0f2fe"] @ 0,0
b "ripple: 3" [lines: ["tres anillos"], stroke: blue, fill: "#e0f2fe"] @ 240,0
c "ripple: 5" [lines: ["el máximo"], stroke: blue, fill: "#e0f2fe"] @ 480,0
d "shine" [lines: ["una banda de luz"], stroke: teal, fill: "#0b4f59"] @ 0,140
e "ripple y shine" [lines: ["los dos juntos"], stroke: amber, fill: "#fff1e8"] @ 240,140
f "En una flecha" [lines: ["desde su mitad"], stroke: green, fill: "#e4f3e9"] @ 480,140
e -> f [weight: 2, color: green, motion: tres]

animate scene
  step hold 2600ms
    play uno on a [delay: 300ms]
    play tres on b [delay: 300ms]
    play cinco on c [delay: 300ms]
    play luz on d [delay: 300ms]
    play ambos on e [delay: 300ms]
```

![Cajas con uno, tres y cinco anillos que crecen y se van, una caja oscura que cruza una banda de luz, una con las dos cosas y una flecha con anillos en su mitad](../images/es/effects-rings.svg)

| Campo | Valores | Qué es |
|---|---|---|
| `ripple` | 1 a 5 | anillos con la forma de la pieza, que crecen y se van |
| `shine` | la palabra sola | una banda de luz que cruza la pieza una vez. Se ve mejor sobre un `fill` oscuro |

Un `motion` con uno de ellos no necesita puntos: `motion luz 1600ms [shine]` está completo. Los anillos tienen el color que el borde de la pieza tiene al inicio, no el de un `set`; en una conexión, el color de la línea. `shine` no hace nada en una línea.

Con `[motion: tres]` en la pieza, los anillos no paran nunca, como en la flecha del ejemplo. Úsalo para decir «esto está vivo» o «aquí hay alguien».

## Brillo y desenfoque

Van en los puntos de un `motion` o de una [transición](transitions.md#tu-propia-transición), y en `set`.

```oak animated
architecture right format 4

style node [radius: 14, stroke: blue, fill: "#e0f2fe"]
style .lejos [stroke: amber, fill: "#fff1e8"]
a "glow: 4" [lines: ["apenas"]] @ 0,0
b "glow: 10" [lines: ["mira aquí"]] @ 220,0
c "glow: 24" [lines: ["el máximo"]] @ 440,0
d "blur: 1" [lines: ["un poco lejos"], class: lejos] @ 0,130
e "blur: 3" [lines: ["muy lejos"], class: lejos] @ 220,130
f "blur: 12" [lines: ["el máximo"], class: lejos] @ 440,130

animate scene
  step hold 3200ms
    set a [glow: 4, over: 900ms]
    set b [glow: 10, over: 900ms]
    set c [glow: 24, over: 900ms]
    set d [blur: 1, over: 900ms]
    set e [blur: 3, over: 900ms]
    set f [blur: 12, over: 900ms]
  step hold 1200ms
    set a [glow: 0, over: 700ms]
    set b [glow: 0, over: 700ms]
    set c [glow: 0, over: 700ms]
    set d [blur: 0, over: 700ms]
    set e [blur: 0, over: 700ms]
    set f [blur: 0, over: 700ms]
```

![Tres cajas azules con una luz alrededor, de apenas al máximo, y tres cajas naranjas desenfocadas, de un poco a ilegible](../images/es/effects-glow.svg)

- `glow` va de 0 a 24 y `blur` de 0 a 12. Los aceptan las cajas y las formas libres.
- La luz tiene el color del borde **que la pieza tiene al inicio**, no el de un `set`. Para una luz roja en cualquier caja, usa la sombra: `shadowColor: red`, como en `alerta` más abajo.
- Para poner una pieza delante, desenfoca un poco las demás y deja esa como está.

## Once efectos para copiar

Estos cinco dicen cómo salió algo. Cada botón bajo el código copia uno, con el `motion` que reproduce. Pégalo debajo de la primera línea de tu archivo, que necesita `format 4`.

```oak animated pieces
architecture right format 4

# éxito: asiente y queda verde
effect exito target
  play asentir on target
  set target [fill: "#e4f3e9", stroke: green, weight: 3]
motion asentir 500ms
  at 40% [scale: 1.08, ease: out]

# error: se sacude y queda roja
effect error target
  set target [fill: "#fdecec", stroke: red, weight: 3]
  play sacudir on target
motion sacudir 450ms
  at 20% [x: -8]
  at 40% [x: 8]
  at 60% [x: -5]
  at 80% [x: 5]

# alerta: una luz roja, tres veces
effect alerta target
  set target [stroke: red, weight: 3]
  play sirena on target [times: 3]
motion sirena 700ms
  at 0% [shadowColor: red, shadowX: 0, shadowY: 0, shadowBlur: 0, shadowOpacity: 0.9]
  at 100% [shadowColor: red, shadowX: 0, shadowY: 0, shadowBlur: 44, shadowOpacity: 0, ease: out]

# aviso: anillos y un borde ámbar
effect aviso target
  set target [fill: "#fff6df", stroke: amber, weight: 3]
  play anillos on target [times: 2]
motion anillos 1200ms [ripple: 3]

# celebrar: un salto, estrellas y una luz
effect celebrar target
  play alegria on target
  set target [fill: "#fff1e8", stroke: amber, weight: 3]
motion alegria 1200ms [burst: 12, burstFigure: star, burstColor: amber, shine]
  at 15% [scale: 0.94]
  at 35% [scale: 1.12, rotate: -3, ease: out]
  at 60% [rotate: 2]

style node [radius: 14, shadow: soft]
a "exito" [icon: check, lines: ["asiente, queda verde"]] @ 0,0
b "error" [icon: alert, lines: ["se sacude, queda roja"]] @ 220,0
c "alerta" [icon: bell, lines: ["una luz roja"]] @ 440,0
d "aviso" [icon: shield, lines: ["anillos, borde ámbar"], stroke: amber] @ 100,120
e "celebrar" [icon: payment, lines: ["un salto y estrellas"]] @ 340,120

animate scene
  step hold 5s
    run exito on a [delay: 200ms]
    run error on b [delay: 700ms]
    run alerta on c [delay: 1200ms]
    run aviso on d [delay: 1700ms]
    run celebrar on e [delay: 2200ms]
```

![Cinco cajas, una detrás de otra: una asiente y se pone verde, una se sacude y se pone roja, una da una luz roja, una lanza anillos ámbar y una salta con estrellas](../images/es/effects-results.svg)

Y estos seis dicen qué está haciendo una pieza, o dónde mirar:

```oak animated pieces
architecture right format 4

# foco: se acerca, con una luz azul
effect foco target
  set target [scale: 1.1, shadowColor: blue, shadowX: 0, shadowY: 0, shadowBlur: 28, shadowOpacity: 0.7, over: 500ms, ease: back]

# latido: dos latidos y un descanso
effect latido target
  play corazon on target [times: 4]
motion corazon 1100ms
  at 12% [scale: 1.1, ease: out]
  at 24% [scale: 1]
  at 36% [scale: 1.07, ease: out]
  at 55% [scale: 1]

# cargando: pasa una luz mientras trabaja, y después está lista
effect cargando target
  play trabajo on target [times: 3]
    set target [stroke: green, weight: 3]
motion trabajo 1s [shine]
  at 0% [opacity: 0.55]
  at 50% [opacity: 0.8]
  at 100% [opacity: 0.55]

# pulir: una banda de luz y un brillo suave
effect pulir target
  play lustre on target [times: 2]
motion lustre 1300ms [shine]
  at 50% [glow: 12]

# dormir: se va al fondo
effect dormir target
  set target [opacity: 0.4, blur: 1.5, scale: 0.94, over: 700ms]

# aprobar: un sello
effect aprobar target
  play apretar on target
  set target [rotate: -4, stroke: green, weight: 4, over: 450ms]
motion apretar 450ms
  at 0% [scale: 1.35, rotate: -8]
  at 60% [scale: 0.95, rotate: -4, ease: in]
  at 100% [scale: 1, rotate: -4]

style node [radius: 14, shadow: soft]
a "foco" [icon: search, lines: ["cerca, con luz azul"]] @ 0,0
b "latido" [icon: monitor, lines: ["dos latidos, descanso"]] @ 220,0
c "cargando" [icon: sync, lines: ["trabaja, está lista"]] @ 440,0
d "pulir" [icon: layers, lines: ["una banda de luz"], fill: "#0b4f59", stroke: teal] @ 0,120
e "dormir" [icon: clock, lines: ["se va al fondo"]] @ 220,120
f "aprobar" [icon: cert, lines: ["un sello"]] @ 440,120

animate scene
  step hold 5s
    run foco on a [delay: 200ms]
    run latido on b [delay: 200ms]
    run cargando on c [delay: 200ms]
    run pulir on d [delay: 600ms]
    run dormir on e [delay: 1s]
    run aprobar on f [delay: 1500ms]
```

![Seis cajas: una se acerca con una luz azul, una late, una trabaja y después se pone verde, una brilla, una se pone pálida y una recibe un sello verde](../images/es/effects-work.svg)

Para algo que no para nunca, no uses un efecto. Escribe el movimiento en la pieza: `api "API" [motion: corazon]`. Más en [tus propias animaciones](scenes.md#tus-propias-animaciones).

## Comparte efectos en un paquete

Pon los efectos que usas todos los días en un [paquete](packages.md), con sus animaciones (`motion`). Después pegas un solo bloque en cada archivo.

```oak animated
architecture right format 4

package acme/senales 1 [title: "Señales", author: "Acme", license: "MIT"]
  motion pulso 900ms [ripple: 2]
    at 40% [scale: 1.06]
  transition llegar 500ms
    at 0% [y: 30, opacity: 0, blur: 3]
  effect bien target
    play pulso on target
    set target [fill: "#e4f3e9", stroke: green, weight: 3]
  effect caida target
    set target [fill: "#fdecec", stroke: red, weight: 3, opacity: 0.6, over: 500ms]

style node [radius: 12, shadow: soft]
style edge [weight: 2]
entrada "Entrada" [tech: lb]
una "Copia 1" [tech: docker, stroke: green]
dos "Copia 2" [tech: docker, stroke: green]
tres "Copia 3" [tech: docker, stroke: green]
db "Pedidos" [tech: postgres]
entrada -> una
entrada -> dos
entrada -> tres
una -> db
dos -> db
tres -> db

animate scene
  step : "Dos copias funcionan" hold 2200ms
    run bien on una
    run bien on dos
  step : "Una se cae" hold 2200ms
    run senales.caida on dos
  step : "Otra toma su lugar" hold 4s
    show tres [with: llegar]
      show entrada -> tres, tres -> db [with: draw]
        run bien on tres
```

![Dos copias de un servicio lanzan un anillo verde; una se pone roja y pálida, y una tercera aparece desde abajo y se pone verde](../images/es/effects-package.svg)

Usa los nombres tal como son: `run bien`, `with: llegar`. Si el archivo u otro paquete tiene el mismo nombre, escribe antes la última parte del nombre del paquete: `run senales.caida`. Quién gana está en [paquetes](packages.md#quién-gana).

Si el archivo tiene un `motion` con el mismo nombre que uno del paquete, el efecto usa el del archivo. Por eso, dales a tus animaciones nombres que nadie más use.

## Límites y trampas

| Cosa | Límite |
|---|---|
| efectos, transiciones | 100 de cada uno en un archivo |
| las acciones de un diagrama | 200, contadas después de abrir cada `run`: un efecto de 3 acciones que corre 10 veces son 30 |
| una acción debajo de otra | 8 niveles |
| piezas que se desenfocan o brillan al mismo tiempo | 20; las demás se ven sin eso, con un aviso |

- **Un aspecto que pones se queda** hasta que termina la vuelta. Para volver, usa otro `set`.
- **`play` y `set` juntos.** Mientras dura un `play`, gana él. Si los dos cambian lo mismo, pon el `set` debajo del `play`, más indentado.
- **Palabras reservadas.** Con `format 4`, `effect`, `transition`, `template`, `value` y `package` empiezan una línea propia. En `architecture` y `flow`, una caja con uno de esos ids se escribe `node effect "Efecto"`.
- **Un nombre que no existe** da un aviso con su línea, y ese `run` no hace nada.
- **Dibujos quietos y menos movimiento.** Ahí no se ve nada de un efecto: ni color ni anillos. Si importa que algo falló, escribe también `[status: risk]` en la caja.
