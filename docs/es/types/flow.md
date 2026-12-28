# Pasos y decisiones (flow)

Pasos, decisiones y quién los hace. Úsalo para un proceso: un pedido, una factura, un reembolso. Si quieres los estados de una cosa, usa [estados](state.md). Si quieres los mensajes entre sistemas, usa [secuencia](sequence.md).

- [Un flujo terminado](#un-flujo-terminado)
- [Cómo se escribe](#cómo-se-escribe)
- [Diagramas de actividad (UML)](#diagramas-de-actividad-uml)
- [Diagramas de flujo (ISO)](#diagramas-de-flujo-iso)
- [Flujo de datos (DFD)](#flujo-de-datos-dfd)
- [BPMN](#bpmn)
- [Atributos de una pieza](#atributos-de-una-pieza)
- [Conexiones](#conexiones)
- [Lo que un flujo no puede hacer](#lo-que-un-flujo-no-puede-hacer)

## Un flujo terminado

Un pedido con dos carriles, la tienda y la bodega.

```oak
flow right format 4
aspect 2.2

lane shop "Tienda"
  start
  order "Tomar el pedido" [sub: "web o teléfono"]
  stock? "¿Hay stock?"
  end cancelled
lane store "Bodega"
  pack "Embalar" [icon: container]
  ship "Enviar" [status: prop]
  end sent

start -> order
order -> stock
stock -> pack : sí
stock -> cancelled : no
pack -> ship
ship -> sent
```

![Un flujo de pedido con dos carriles: la tienda y la bodega](../../images/es/type-flow.svg)

## Cómo se escribe

Una línea por cada pieza y una línea por cada conexión.

| Línea | Qué es |
|---|---|
| `id "Texto"` | una acción |
| `id? "Texto"` | una decisión; el id no lleva el `?` |
| `start`, `end` | el primer punto y el último; puedes agregar un id: `end sent` |
| `tipo id "Texto"` | cualquier tipo de las tablas de abajo, como `document report "Informe diario"` |
| `id "Texto" [kind: …]` | lo mismo, escrito como atributo |
| `lane id "Título"` | un carril; sus piezas van indentadas debajo |
| `a -> b : texto` | una conexión |

Un carril no puede tener otro carril dentro. Las piezas fuera de los carriles van en una franja sin título. La palabra de un tipo puede ser el id: `start` solo tiene el id `start`.

La etiqueta de una conexión que sale de una decisión se dibuja como condición: `sí` se ve `[sí]`.

Una primera palabra que no es un tipo se lee como el id, sin error. Con `[kind: …]`, un tipo equivocado es un error que lista los válidos.

El motor ubica las piezas. Cuando un flujo tiene muchas vueltas, puedes dar el lugar de cada pieza con `@ x,y`: los ejemplos de abajo lo hacen. Lee [Disposición](../layout.md).

## Diagramas de actividad (UML)

Para un proceso con caminos que corren al mismo tiempo, señales y esperas.

```oak
flow right format 4

start @ 0,104
call-behavior pay "Cobrar la tarjeta" @ 60,90
decision ok "¿Pagado?" @ 250,80
flow-final drop "Termina aquí" @ 296,210
fork split @ 450,75
action pack "Embalar el pedido" @ 510,0
send-signal tell "Pedido pagado" @ 510,180
accept-event scan "Courier lo lee" @ 670,0
fork join @ 830,75
object-node parcel "Paquete: enviado" @ 880,90
accept-time wait "A los 3 días" @ 1040,92
action ask "Pedir opinión" @ 1150,86
end @ 1310,100

start -> pay
pay -> ok
ok -> split : sí [exit: right, enter: left]
ok -> drop : no
split -> pack
split -> tell
pack -> scan
scan -> join
tell -> join
join -> parcel
parcel -> wait
wait -> ask
ask -> end
```

![Un diagrama de actividad: cobrar la tarjeta, luego embalar el pedido y avisarlo al mismo tiempo, esperar tres días y pedir una opinión](../../images/es/type-flow-activity.svg)

```oak
flow right format 4
start n0 "start" @ 0,0
action n1 "action" @ 170,0
decision n2 "decision" @ 340,0
fork n3 "fork" @ 510,0
shape t3 text "fork" [width: 140, fontSize: 12, align: center] @ 444,86
end n4 "end" @ 680,0
flow-final n5 "flow-final" @ 850,0
call-behavior n6 "call-behavior" @ 0,120
object-node n7 "object-node" @ 170,120
pin n8 "pin" @ 340,120
send-signal n9 "send-signal" @ 510,120
accept-event n10 "accept-event" @ 680,120
accept-time n11 "accept-time" @ 850,120
merge n12 "merge" @ 0,240
note n13 "note" @ 170,240
```

![Todas las piezas de actividad con sus nombres](../../images/es/type-flow-uml-pieces.svg)

| Tipo | Para qué sirve |
|---|---|
| `start` | dónde empieza la actividad |
| `end` | dónde termina toda la actividad |
| `flow-final` | un camino termina; los otros siguen |
| `action` | un paso; es el tipo cuando no escribes ninguno |
| `call-behavior` | un paso que es una actividad completa |
| `decision` | uno de varios caminos, según una condición |
| `merge` | varios caminos pasan a ser uno |
| `fork` | una barra: un camino se separa en caminos al mismo tiempo, o se vuelven a unir |
| `object-node` | una cosa que se mueve por el proceso |
| `pin` | un cuadro pequeño: una entrada o salida de una acción |
| `send-signal` | el proceso envía una señal |
| `accept-event` | el proceso espera un evento |
| `accept-time` | el proceso espera un momento |
| `note` | un comentario; únelo con una conexión |

`fork` no muestra texto.

## Diagramas de flujo (ISO)

Los símbolos clásicos para programas, papeleo y procesamiento de datos.

```oak
flow right format 4

terminator go "Llega la factura" @ 0,8
manual-input type "Digitar datos" @ 190,6
predefined check "Revisar proveedor" @ 370,6
decision ok "¿Correcto?" @ 580,0
manual-operation call "Llamar proveedor" @ 380,120
database erp "Contabilidad" @ 770,0
document pay "Orden de pago" @ 770,130
delay wait "Hasta vencer" @ 580,140
display done "Pantalla: pagada" @ 380,240
terminator stop "Listo" @ 190,244

go -> type
type -> check
check -> ok
ok -> call : no
call -> type
ok -> erp : sí
erp -> pay
pay -> wait
wait -> done
done -> stop
```

![Un diagrama de flujo de una factura: digitar los datos, revisar al proveedor, registrarla, hacer la orden de pago y esperar](../../images/es/type-flow-chart.svg)

```oak
flow right format 4
terminator n0 "terminator" @ 0,0
data n1 "data" @ 170,0
document n2 "document" @ 340,0
multi-document n3 "multi-document" @ 510,0
predefined n4 "predefined" @ 680,0
database n5 "database" @ 850,0
manual-input n6 "manual-input" @ 0,120
manual-operation n7 "manual-operation" @ 170,120
preparation n8 "preparation" @ 340,120
delay n9 "delay" @ 510,120
display n10 "display" @ 680,120
loop-limit n11 "loop-limit" @ 850,120
stored-data n12 "stored-data" @ 0,240
direct-data n13 "direct-data" @ 170,240
internal-storage n14 "internal-storage" @ 340,240
punched-card n15 "punched-card" @ 510,240
paper-tape n16 "paper-tape" @ 680,240
sort n17 "sort" @ 850,240
merge n18 "merge" @ 0,360
extract n19 "extract" @ 170,360
collate n20 "collate" @ 340,360
shape t20 text "collate" [width: 140, fontSize: 12, align: center] @ 305,446
or n21 "or" @ 510,360
shape t21 text "or" [width: 140, fontSize: 12, align: center] @ 467,446
summing-junction n22 "summing-junction" @ 680,360
shape t22 text "summing-junction" [width: 140, fontSize: 12, align: center] @ 637,446
parallel-mode n23 "parallel-mode" @ 850,360
shape t23 text "parallel-mode" [width: 140, fontSize: 12, align: center] @ 833,446
connector n24 "A" @ 0,480
off-page n25 "off-page" @ 170,480
annotation n26 "annotation" @ 340,480
sequential-data n27 "sequential-data" @ 510,480
```

![Todos los símbolos de diagrama de flujo con sus nombres](../../images/es/type-flow-chart-pieces.svg)

| Tipo | Para qué sirve |
|---|---|
| `terminator` | inicio o fin |
| `data` | entrada o salida de datos |
| `document` | un documento |
| `multi-document` | varios documentos |
| `predefined` | una rutina definida en otro lugar |
| `database` | una base de datos |
| `manual-input` | una persona escribe datos |
| `manual-operation` | un paso que hace una persona |
| `preparation` | fijar valores antes de los pasos siguientes |
| `delay` | una espera |
| `display` | algo que se muestra en una pantalla |
| `loop-limit` | el inicio o el fin de un ciclo |
| `stored-data` | datos guardados |
| `direct-data` | almacenamiento de acceso directo, como un disco |
| `sequential-data` | almacenamiento que se lee en orden, como una cinta |
| `internal-storage` | memoria dentro de la máquina |
| `punched-card` | una tarjeta perforada |
| `paper-tape` | una cinta de papel |
| `sort` | ordenar |
| `merge` | unir varios conjuntos en uno |
| `extract` | sacar un conjunto de otro |
| `collate` | mezclar y ordenar dos conjuntos |
| `or` | el camino sigue por uno de varios |
| `summing-junction` | varios caminos se suman en uno |
| `parallel-mode` | las partes entre las dos líneas corren al mismo tiempo |
| `connector` | el flujo sigue en la misma letra |
| `off-page` | el flujo sigue en otra página |
| `annotation` | un comentario con un corchete |

`collate`, `or`, `summing-junction` y `parallel-mode` no muestran texto. Agrega un `shape … text` debajo si necesitas un nombre, como en la imagen. Mira [Formas libres](../shapes-and-comments.md).

## Flujo de datos (DFD)

Para ver qué información va a dónde: quién la entrega, qué la cambia y dónde queda. Cada flecha son datos, no orden.

```oak
flow right format 4
dfd-external buyer "Comprador" @ 0,20
dfd-process take "1. Tomar pedido" @ 230,0
dfd-store orders "D1 Pedidos" @ 440,25
dfd-process bill "2. Cobrar" @ 660,0
dfd-external bank "Banco" @ 880,20
dfd-store invoices "D2 Facturas" @ 660,180

buyer -> take : pedido
take -> orders : pedido nuevo
orders -> bill : líneas
bill -> bank : cargo
bill -> invoices : factura
bill -> buyer : boleta
```

![Un diagrama de flujo de datos: un comprador envía un pedido, un proceso lo guarda y otro lo cobra con el banco](../../images/es/type-flow-data.svg)

| Tipo | Para qué sirve |
|---|---|
| `dfd-external` | una persona o sistema fuera del tuyo que entrega o recibe datos |
| `dfd-process` | algo que cambia los datos; es un círculo |
| `dfd-store` | datos que se quedan; es una caja abierta por un lado |

## BPMN

Para procesos de negocio, con eventos, tareas, compuertas y carriles.

```oak
flow right format 4

lane customer "Cliente"
  bpmn-event ask "Pide reembolso" [marker: start-message] @ 40,0
  bpmn-event told "Cliente avisado" [marker: end-message] @ 700,0
lane support "Soporte"
  bpmn-task read "Leer el caso" [marker: user] @ 140,130
  bpmn-gateway fair "¿Procede?" [marker: exclusive] @ 320,148
  bpmn-task no "Escribir rechazo" [marker: send] @ 470,130
lane finance "Finanzas"
  bpmn-task pay "Devolver dinero" [marker: service] @ 470,290
  bpmn-data-store ledger "Libro" @ 660,300
  bpmn-data-object slip "Comprobante" [marker: output] @ 340,290

ask -> read
read -> fair
fair -> no : no
fair -> pay : sí [exit: bottom, enter: left]
pay -> told
no -> told
pay -> ledger [kind: association]
pay -> slip [kind: association]
```

![Un proceso BPMN de un reembolso con tres carriles: cliente, soporte y finanzas](../../images/es/type-flow-bpmn.svg)

```oak
flow right format 4
bpmn-task n0 "bpmn-task" @ 0,0
bpmn-subprocess n1 "bpmn-subprocess" @ 170,0
bpmn-call n2 "bpmn-call" @ 340,0
bpmn-event n3 "bpmn-event" @ 510,0
bpmn-gateway n4 "bpmn-gateway" @ 0,120
bpmn-data-object n5 "bpmn-data-object" @ 170,120
bpmn-data-store n6 "bpmn-data-store" @ 340,120
```

![Las siete formas BPMN con sus nombres](../../images/es/type-flow-bpmn-shapes.svg)

| Tipo | Para qué sirve |
|---|---|
| `bpmn-task` | un trabajo |
| `bpmn-subprocess` | un trabajo con pasos propios; lleva un `+` |
| `bpmn-call` | llama a un proceso definido en otro lugar |
| `bpmn-event` | algo que pasa; su `marker` dice qué |
| `bpmn-gateway` | el camino se separa o se une; su `marker` dice cómo |
| `bpmn-data-object` | un documento o dato que usa una tarea |
| `bpmn-data-store` | datos que quedan después del proceso |

`marker` pone la señal dentro de la forma. Escribe siempre uno en un evento y en una compuerta: sin él se dibujan como una caja simple.

Tareas:

```oak
flow right format 4
bpmn-task n0 "user" [marker: user] @ 0,0
bpmn-task n1 "service" [marker: service] @ 170,0
bpmn-task n2 "script" [marker: script] @ 340,0
bpmn-task n3 "manual" [marker: manual] @ 510,0
bpmn-task n4 "send" [marker: send] @ 0,120
bpmn-task n5 "receive" [marker: receive] @ 170,120
bpmn-task n6 "rule" [marker: rule] @ 340,120
```

![Los siete marcadores de tarea con sus nombres](../../images/es/type-flow-bpmn-tasks.svg)

| Marcador | La tarea |
|---|---|
| `user` | la hace una persona en un sistema |
| `manual` | la hace una persona sin sistema |
| `service` | la hace un sistema |
| `script` | la hace un script |
| `rule` | la decide una regla de negocio |
| `send` | envía un mensaje |
| `receive` | espera un mensaje |

Eventos:

```oak
flow right format 4
bpmn-event n0 "start" [marker: start] @ 0,0
bpmn-event n1 "start-message" [marker: start-message] @ 140,0
bpmn-event n2 "start-timer" [marker: start-timer] @ 280,0
bpmn-event n3 "start-signal" [marker: start-signal] @ 420,0
bpmn-event n4 "start-conditional" [marker: start-conditional] @ 560,0
bpmn-event n5 "intermediate" [marker: intermediate] @ 700,0
bpmn-event n6 "catch-message" [marker: catch-message] @ 840,0
bpmn-event n7 "throw-message" [marker: throw-message] @ 0,110
bpmn-event n8 "catch-timer" [marker: catch-timer] @ 140,110
bpmn-event n9 "catch-error" [marker: catch-error] @ 280,110
bpmn-event n10 "catch-signal" [marker: catch-signal] @ 420,110
bpmn-event n11 "throw-signal" [marker: throw-signal] @ 560,110
bpmn-event n12 "catch-link" [marker: catch-link] @ 700,110
bpmn-event n13 "throw-link" [marker: throw-link] @ 840,110
bpmn-event n14 "end" [marker: end] @ 0,220
bpmn-event n15 "end-message" [marker: end-message] @ 140,220
bpmn-event n16 "end-error" [marker: end-error] @ 280,220
bpmn-event n17 "end-terminate" [marker: end-terminate] @ 420,220
bpmn-event n18 "end-signal" [marker: end-signal] @ 560,220
```

![Los diecinueve marcadores de evento con sus nombres](../../images/es/type-flow-bpmn-events.svg)

| Marcador | Qué pasa |
|---|---|
| `start` | el proceso empieza |
| `start-message`, `start-timer`, `start-signal`, `start-conditional` | empieza cuando llega un mensaje, a una hora, por una señal o cuando se cumple una condición |
| `intermediate` | algo pasa a mitad de camino |
| `catch-message`, `throw-message` | espera un mensaje, o lo envía |
| `catch-timer`, `catch-error` | espera un momento, o atrapa un error |
| `catch-signal`, `throw-signal` | espera una señal, o la envía |
| `catch-link`, `throw-link` | un salto a otra parte del diagrama: llegar y salir |
| `end` | el camino termina |
| `end-message`, `end-error`, `end-signal` | termina y envía un mensaje, un error o una señal |
| `end-terminate` | todo se detiene |

Compuertas y datos:

```oak
flow right format 4
bpmn-gateway n0 "exclusive" [marker: exclusive] @ 0,0
bpmn-gateway n1 "parallel" [marker: parallel] @ 140,0
bpmn-gateway n2 "inclusive" [marker: inclusive] @ 280,0
bpmn-gateway n3 "event-based" [marker: event-based] @ 420,0
bpmn-gateway n4 "complex" [marker: complex] @ 560,0
bpmn-data-object n5 "input" [marker: input] @ 700,0
bpmn-data-object n6 "output" [marker: output] @ 840,0
```

![Los cinco marcadores de compuerta y los dos de un objeto de datos](../../images/es/type-flow-bpmn-gateways.svg)

| Marcador | Qué hace |
|---|---|
| `exclusive` | un solo camino |
| `parallel` | todos los caminos al mismo tiempo |
| `inclusive` | uno o más caminos |
| `event-based` | el camino se elige según lo que pase primero |
| `complex` | una regla propia |
| `input`, `output` | un objeto de datos que entra o sale del proceso |

## Atributos de una pieza

| Campo | Qué hace |
|---|---|
| `sub` | una línea pequeña de texto |
| `tech` | una clave del [catálogo](../icons.md#tecnologías) |
| `icon` | un [ícono](../icons.md) |
| `status` | `exist`, `prop`, `risk`, `open` |
| `marker` | la señal de una forma BPMN |
| `w`, `h` | el tamaño |

También acepta los campos de [estilo](../styles.md).

## Conexiones

`->` une dos piezas. `-->` es igual, y `<->` tiene dos puntas. `kind` dice qué significa la línea.

```oak
flow right format 4
connector a0 "" @ 0,0
connector b0 "" @ 200,0
connector a1 "" @ 300,0
connector b1 "" @ 500,0
connector a2 "" @ 0,80
connector b2 "" @ 200,80
connector a3 "" @ 300,80
connector b3 "" @ 500,80
connector a4 "" @ 0,160
connector b4 "" @ 200,160
connector a5 "" @ 300,160
connector b5 "" @ 500,160
connector a6 "" @ 0,240
connector b6 "" @ 200,240
connector a7 "" @ 300,240
connector b7 "" @ 500,240
connector a8 "" @ 0,320
connector b8 "" @ 200,320
connector a9 "" @ 300,320
connector b9 "" @ 500,320
a0 -> b0 : flow [kind: flow]
a1 -> b1 : both [kind: both]
a2 -> b2 : ret [kind: ret]
a3 -> b3 : prop [kind: prop]
a4 -> b4 : risk [kind: risk]
a5 -> b5 : sync [kind: sync]
a6 -> b6 : async [kind: async]
a7 -> b7 : plain [kind: plain]
a8 -> b8 : message [kind: message]
a9 -> b9 : association [kind: association]
```

![Los diez tipos de conexión con sus nombres](../../images/es/type-flow-connections.svg)

`start` y `end` cambian cada extremo de la línea.

```oak
flow right format 4
connector a0 "" @ 0,0
connector b0 "" @ 200,0
connector a1 "" @ 300,0
connector b1 "" @ 500,0
connector a2 "" @ 600,0
connector b2 "" @ 800,0
connector a3 "" @ 0,80
connector b3 "" @ 200,80
connector a4 "" @ 300,80
connector b4 "" @ 500,80
connector a5 "" @ 600,80
connector b5 "" @ 800,80
connector a6 "" @ 0,160
connector b6 "" @ 200,160
connector a7 "" @ 300,160
connector b7 "" @ 500,160
connector a8 "" @ 600,160
connector b8 "" @ 800,160
connector a9 "" @ 0,240
connector b9 "" @ 200,240
connector a10 "" @ 300,240
connector b10 "" @ 500,240
connector a11 "" @ 600,240
connector b11 "" @ 800,240
connector a12 "" @ 0,320
connector b12 "" @ 200,320
connector a13 "" @ 300,320
connector b13 "" @ 500,320
connector a14 "" @ 600,320
connector b14 "" @ 800,320
a0 -> b0 : arrow [end: arrow]
a1 -> b1 : open [end: open]
a2 -> b2 : triangle [end: triangle]
a3 -> b3 : triangle-filled [end: triangle-filled]
a4 -> b4 : diamond [end: diamond]
a5 -> b5 : diamond-filled [end: diamond-filled]
a6 -> b6 : circle [end: circle]
a7 -> b7 : circle-filled [end: circle-filled]
a8 -> b8 : cross [end: cross]
a9 -> b9 : slash [end: slash]
a10 -> b10 : cf-one [end: cf-one]
a11 -> b11 : cf-zero-one [end: cf-zero-one]
a12 -> b12 : cf-many [end: cf-many]
a13 -> b13 : cf-zero-many [end: cf-zero-many]
a14 -> b14 : none [end: none]
```

![Los quince extremos de una línea con sus nombres](../../images/es/type-flow-ends.svg)

| Campo | Qué hace |
|---|---|
| `kind` | `flow`, `both`, `ret`, `prop`, `risk`, `sync`, `async`, `plain`, `message`, `association` |
| `start`, `end` | la forma de cada extremo; los nombres están en la imagen de arriba |
| `fromCard`, `toCard`, `fromRole`, `toRole` | un texto pequeño en cada extremo: cuántos y en qué papel |
| `route`, `line`, `weight`, `color`, `motion`, `speed` | el aspecto y el movimiento: [Estilos](../style-fields.md#líneas) |
| `via`, `exit`, `enter`, `labelAt` | la ruta a mano: [Disposición](../layout.md#rutas-a-mano) |

Con [`format 4`](../format4.md) puedes escribir una cadena en una sola línea: `a -> b -> c`.

## Lo que un flujo no puede hacer

- Un carril no puede tener otro carril dentro.
- Una conexión une dos piezas. No puede apuntar a un carril.
- No hay zonas: usa carriles, o [arquitectura](architecture.md) para áreas dentro de áreas.
- Un evento BPMN no puede ir en el borde de una tarea. Ponlo al lado de la tarea y únelos.
