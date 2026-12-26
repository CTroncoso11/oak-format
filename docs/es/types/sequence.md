# Secuencia (sequence)

Quién habla con quién, en orden de tiempo.

```oak
sequence
autonumber

actor buyer "Comprador"
service api "API de pedidos" [tech: nestjs]
database db "Pedidos"
queue mail "Cola de correo"

buyer -> api : POST /pedidos [activate]
api -> db : guardar el pedido
db --> api : id 42
alt "tarjeta aceptada"
  api ->> mail : enviar la boleta
  api --> buyer : 201 [deactivate]
else "tarjeta rechazada"
  api --> buyer : 402
end
note over buyer, api : El comprador puede reintentar
```

![Un comprador envía un pedido; la API lo guarda y responde de una de dos formas](../../images/es/type-sequence.svg)

## Quién participa

`participant id "Nombre"`, o una palabra más exacta: `actor`, `service`, `database`, `queue`, `external`. Atributos: `tech`, `icon`, `status`.

Se dibujan de izquierda a derecha en el orden en que los escribes.

## Mensajes

| Línea | Significado |
|---|---|
| `a -> b : texto` | una llamada que espera |
| `a ->> b : texto` | un mensaje que no espera |
| `a --> b : texto` | una respuesta |
| `a -> b : texto [kind: create]` | crea al otro |
| `a -> b : texto [kind: destroy]` | termina al otro |
| `a -> a : texto` | un mensaje a sí mismo |

`activate` empieza la barra de actividad de quien recibe. `deactivate` termina la barra de quien envía. `status` marca un mensaje como `prop` o `risk`.

`autonumber` pone un número en cada mensaje.

## Bloques, notas y separadores

| Línea | Qué es |
|---|---|
| `loop "cada ítem"` | una parte que se repite |
| `opt "si hay stock"` | una parte que se puede saltar |
| `alt "sí"` … `else "no"` | uno de varios caminos |
| `par "correo"` … `else "factura"` | partes al mismo tiempo |
| `critical "guardar"`, `break "sin respuesta"` | una parte que no debe parar, y una salida anticipada |
| `note over a, b : texto` | una nota sobre uno o dos de ellos |
| `note left of a : texto`, `note right of a : texto` | una nota a un lado |
| `divider Día siguiente` | una línea que cruza todo el diagrama |

Los pasos de un bloque van indentados. Cierra el bloque con `end`. Un bloque puede ir dentro de otro.

```oak
sequence
service job "Proceso nocturno"
database db "Pedidos"
external bank "Banco"

loop "cada pedido abierto"
  job -> db : leer el pedido
  opt "tiene más de un día"
    job -> bank : pedir el pago
    note right of bank : hasta 30 s
  end
end
divider Día siguiente
job ->> job : limpiar
```

![Un ciclo con una parte opcional dentro, un separador y un mensaje a sí mismo](../../images/es/type-sequence-blocks.svg)
