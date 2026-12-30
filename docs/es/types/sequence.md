# Mensajes (sequence)

Quién habla con quién, en orden de tiempo. Úsala para una petición y sus respuestas, un pago o un inicio de sesión. Si quieres los pasos de un proceso, usa un [flujo](flow.md). Si quieres los sistemas y no el orden, usa [arquitectura](architecture.md).

- [Una secuencia terminada](#una-secuencia-terminada)
- [Quién participa](#quién-participa)
- [Mensajes](#mensajes)
- [Bloques](#bloques)
- [Notas y separadores](#notas-y-separadores)
- [Un pago con todos los bloques](#un-pago-con-todos-los-bloques)
- [Lo que una secuencia no puede hacer](#lo-que-una-secuencia-no-puede-hacer)

## Una secuencia terminada

Un comprador envía un pedido; la API lo guarda y responde de una de dos formas.

```oak
sequence format 4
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

`participant id "Nombre"`, o una palabra más exacta. Se dibujan de izquierda a derecha en el orden en que los escribes.

```oak
sequence format 4
participant p "participant"
actor a "actor"
service s "service"
database d "database"
queue q "queue"
external e "external"

p -> a : sync ->
p ->> s : async ->>
s --> p : reply -->
s -> d : crear [kind: create]
s -> d : terminar [kind: destroy]
a -> a : a sí mismo
s -> e : propuesto [status: prop]
s -> e : un riesgo [status: risk]
```

![Los seis tipos de participante y todos los tipos de mensaje, cada uno con su nombre](../../images/es/type-sequence-pieces.svg)

| Palabra | Qué es |
|---|---|
| `participant` | cualquiera |
| `actor` | una persona |
| `service` | un programa que responde |
| `database` | una base de datos |
| `queue` | una cola de mensajes |
| `external` | un sistema que no es tuyo |

Atributos: `tech`, `icon`, `status`.

## Mensajes

| Línea | Significado |
|---|---|
| `a -> b : texto` | una llamada que espera |
| `a ->> b : texto` | un mensaje que no espera |
| `a --> b : texto` | una respuesta; `-->>` es lo mismo |
| `a -> b : texto [kind: create]` | crea al otro |
| `a -> b : texto [kind: destroy]` | termina al otro |
| `a -> a : texto` | un mensaje a sí mismo |

| Campo | Qué hace |
|---|---|
| `activate` | empieza la barra de actividad de quien recibe |
| `deactivate` | termina la barra de quien envía |
| `labelAt` | dónde va el texto en la línea, de `0` (inicio) a `1` (fin). En un mensaje a sí mismo: `0` arriba, `0.5` al lado y `1` abajo |
| `status` | `prop` y `risk` cambian la línea |
| `body` | los datos que lleva el mensaje; necesita `format 3` o superior: [Interacción](../interaction.md) |

`autonumber`, solo en una línea, pone un número en cada mensaje.

## Bloques

Un bloque es un marco alrededor de algunos pasos. Los pasos van indentados. Cierra el bloque con `end`. Un bloque puede ir dentro de otro.

| Línea | Qué es |
|---|---|
| `loop "cada ítem"` | una parte que se repite |
| `opt "si hay stock"` | una parte que se puede saltar |
| `alt "sí"` … `else "no"` | uno de varios caminos |
| `par "correo"` … `else "factura"` | partes al mismo tiempo |
| `critical "guardar"` | una parte que no se debe interrumpir |
| `break "sin respuesta"` | una salida anticipada |

## Notas y separadores

| Línea | Qué es |
|---|---|
| `note over a, b : texto` | una nota sobre uno o dos de ellos |
| `note left of a : texto`, `note right of a : texto` | una nota a un lado |
| `divider Día siguiente` | una línea que cruza todo el diagrama |

Un proceso nocturno con un ciclo, una parte opcional, un separador y un mensaje a sí mismo.

```oak
sequence format 4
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

## Un pago con todos los bloques

```oak
sequence format 4
autonumber

actor buyer "Comprador"
service api "API de pedidos" [tech: nestjs]
database db "Pedidos" [tech: postgres]
external bank "Banco" [icon: payment]
queue mail "Cola de correo" [tech: rabbitmq]

divider Pago
buyer -> api : POST /pedidos [activate]
api -> db : guardar como pendiente
db --> api : id 42
loop "hasta que el banco responda, máximo 3"
  api -> bank : cobrar 30 € [activate]
  bank --> api : resultado [deactivate]
  break "sin respuesta"
    api --> buyer : 504 reintenta luego
  end
end
alt "tarjeta aceptada"
  par "boleta"
    api ->> mail : enviar la boleta
  else "stock"
    critical "una sola transacción"
      api -> db : reservar los ítems
    end
  end
  api --> buyer : 201 [deactivate]
else "tarjeta rechazada"
  api --> buyer : 402
end
opt "primer pedido"
  api ->> mail : bienvenida
end
note over api, bank : El banco corta a los 30 s
note left of buyer : Puede reintentar
note right of mail : Se envía después
```

![Un pago con un ciclo que se puede cortar, dos caminos, partes al mismo tiempo, una parte crítica, una parte opcional y notas a cada lado](../../images/es/type-sequence-checkout.svg)

## Lo que una secuencia no puede hacer

- Cada mensaje va en su propia línea: no hay cadenas como `a -> b -> c`.
- No hay ramas `and`: `par` y `alt` agregan ramas con `else`.
- No puedes dar lugares con `@`: el orden de las líneas es el orden de la imagen.
- Un mensaje no puede llegar desde fuera ni salir del diagrama.
