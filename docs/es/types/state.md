# Estados (state)

Los estados de una cosa y qué la mueve de uno a otro.

```oak
state right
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

## Estados

| Línea | Qué es |
|---|---|
| `state id "Nombre"` | un estado |
| `start`, `end` | el primer punto y el último; puedes agregar un id |
| `choice id` | un punto donde el camino depende de una condición |
| `fork id`, `join id` | caminos que se separan y se unen |
| `history id` | vuelve al último estado interior |

También existen `junction`, `deep-history`, `entry-point`, `exit-point` y `terminate`.

Los estados indentados bajo un estado están **dentro** de él.

Aquí cada estado necesita su palabra: `idle "Libre"` es un error, `state idle "Libre"` está bien.

## Atributos

- `entry`, `do`, `exit`: qué pasa cuando llegas, mientras estás y cuando sales.
- `note`, `status` y los campos de [estilo](../styles.md).

Las transiciones aceptan los mismos atributos que las [conexiones](../styles.md#conexiones).
