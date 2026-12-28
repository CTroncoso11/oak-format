# Estados (state)

Los estados de una cosa y qué la mueve de uno a otro. Úsalo para un pedido, un ticket o una conexión. Si quieres los pasos de un proceso, usa un [flujo](flow.md).

- [Una máquina terminada](#una-máquina-terminada)
- [Cómo se escribe](#cómo-se-escribe)
- [Todos los tipos de estado](#todos-los-tipos-de-estado)
- [Estados dentro de un estado](#estados-dentro-de-un-estado)
- [Caminos al mismo tiempo y elecciones](#caminos-al-mismo-tiempo-y-elecciones)
- [Atributos](#atributos)
- [Transiciones](#transiciones)
- [Lo que un diagrama de estados no puede hacer](#lo-que-un-diagrama-de-estados-no-puede-hacer)

## Una máquina terminada

Un pedido que va de abierto a pagado o cancelado.

```oak
state right format 4
start
state open "Abierto" [entry: "reservar el stock"]
state paying "Pagando"
  start p0
  state asking "Preguntando al banco" [do: "esperar la respuesta"]
  choice answer
state paid "Pagado"
state cancelled "Cancelado"
end done

start -> open
open -> paying : pagar
p0 -> asking
asking -> answer
answer -> paid : aceptado
answer -> cancelled : rechazado [risk]
paid -> done
cancelled -> done
```

![Un pedido que va de abierto a pagado o cancelado, con el pago como estado compuesto](../../images/es/type-state.svg)

## Cómo se escribe

| Línea | Qué es |
|---|---|
| `state id "Nombre"` | un estado |
| `start`, `end`, `choice id`, … | un punto especial; escribes su tipo como primera palabra |
| `a -> b : evento` | una transición |

Aquí cada estado necesita su palabra: `idle "Libre"` es un error, `state idle "Libre"` está bien.

Una etiqueta que empieza con `[` necesita comillas: `a -> b : "[pagado]"`.

## Todos los tipos de estado

```oak
state right format 4
state a "state" [entry: "beep", do: "wait", exit: "log"] @ 0,0
start b @ 210,30
end c @ 320,30
choice d @ 430,20
junction e @ 540,30
fork f @ 650,5
join g @ 730,5
history h @ 0,160
deep-history i @ 130,160
entry-point j @ 260,165
exit-point k @ 370,165
terminate l @ 480,165
shape t0 text "state" [width: 100, align: center] @ 10,110
shape t1 text "start" [width: 100, align: center] @ 170,110
shape t2 text "end" [width: 100, align: center] @ 280,110
shape t3 text "choice" [width: 100, align: center] @ 392,110
shape t4 text "junction" [width: 100, align: center] @ 497,110
shape t5 text "fork" [width: 60, align: center] @ 625,110
shape t6 text "join" [width: 60, align: center] @ 705,110
shape t7 text "history" [width: 100, align: center] @ -30,220
shape t8 text "deep-history" [width: 100, align: center] @ 95,220
shape t9 text "entry-point" [width: 100, align: center] @ 220,220
shape t10 text "exit-point" [width: 100, align: center] @ 330,220
shape t11 text "terminate" [width: 100, align: center] @ 440,220
```

![Los doce tipos de estado con sus nombres](../../images/es/type-state-pieces.svg)

| Tipo | Para qué sirve |
|---|---|
| `state` | una situación en la que la cosa se queda |
| `start` | dónde empieza la máquina |
| `end` | la cosa terminó bien |
| `terminate` | la cosa se destruye; no pasa nada más |
| `choice` | el camino depende de una condición que se sabe en ese momento |
| `junction` | une y separa líneas de una misma decisión |
| `fork` | un camino pasa a ser caminos al mismo tiempo |
| `join` | espera todos los caminos y sigue |
| `history` | vuelve al último estado interior |
| `deep-history` | lo mismo, también en los estados dentro de los estados |
| `entry-point` | una puerta para entrar a un estado compuesto |
| `exit-point` | una puerta para salir de un estado compuesto |

## Estados dentro de un estado

Los estados indentados bajo un estado están dentro de él. Entonces el de afuera es un estado compuesto.

```oak
state right format 4
aspect 2

start @ 0,128
state off "Borrador" [entry: "guardar el carro"] @ 80,110
state live "Pedido activo" @ 300,0
  state picking "Juntando" [do: "juntar los ítems"] @ 340,70
  state packing "Embalando" [exit: "imprimir etiqueta"] @ 540,70
  history back @ 582,185
state hold "En espera" [note: "Pregunta cada día"] @ 560,330
state sent "Enviado" [status: exist] @ 800,110
terminate lost "Perdido" @ 840,340

start -> off
off -> picking : pagar
picking -> packing : todo listo
packing -> sent : despacho
picking -> hold : sin stock [exit: bottom, enter: left]
hold -> back : llega stock
hold -> lost : nunca
```

![Una máquina de un pedido: borrador, un pedido activo con juntar, embalar y un punto de historia, en espera con una nota, enviado o perdido](../../images/es/type-state-composite.svg)

## Caminos al mismo tiempo y elecciones

`fork` inicia caminos que corren juntos, `join` los espera y `choice` toma un solo camino.

```oak
state right format 4

start @ 0,128
state received "Recibido" @ 70,116
fork split @ 250,95
state card "Revisar tarjeta" @ 330,20
state stock "Reservar stock" @ 330,220
join both @ 530,95
junction j @ 610,128
choice ok @ 690,118
state go "Confirmado" @ 800,30
state no "Rechazado" [status: risk] @ 800,220
end @ 990,42

start -> received
received -> split
split -> card
split -> stock
card -> both
stock -> both
both -> j
j -> ok
ok -> go : "[todo bien]"
ok -> no : "[si no]" [risk]
go -> end
```

![La tarjeta se revisa y el stock se reserva al mismo tiempo; luego el pedido se confirma o se rechaza](../../images/es/type-state-fork.svg)

## Atributos

| Campo | Qué hace |
|---|---|
| `entry` | qué pasa cuando llegas |
| `do` | qué pasa mientras estás |
| `exit` | qué pasa cuando sales |
| `note` | una nota unida al estado |
| `status` | `exist`, `prop`, `risk`, `open` |
| `w`, `h` | el tamaño |

También acepta los campos de [estilo](../styles.md).

## Transiciones

`->` va en un sentido. El texto después de `:` es el evento, la condición o la acción, tal como lo escribes: `pagar [hay stock] / reservar`.

Una transición acepta los mismos campos que una [conexión](../style-fields.md#líneas): `kind`, `route`, `line`, `weight`, `color`, `motion`, `speed`, y los extremos `start` y `end`.

## Lo que un diagrama de estados no puede hacer

- No hay regiones separadas dentro de un estado compuesto. Usa `fork` y `join`.
- Un estado no tiene `icon` ni `tech`.
- Una transición siempre une dos estados escritos en el diagrama.
