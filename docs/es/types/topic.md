# Tema (topic)

Una cola de eventos, como en Kafka: en qué partición está cada evento, y hasta dónde leyó cada grupo.

```oak
topic pedidos "Pedidos" format 3
partitions 3 [key: cliente]
event Ana "creado" [partition: 0, offset: 0]
event Beto "creado" [partition: 1, offset: 0]
event Ana "pagado" [partition: 0, offset: 1]
event Caro "creado" [partition: 2, offset: 0]
group correo "Correo" [committed: [2, 1, 1]]
group reportes "Reportes" [committed: [1, 0, 1]]
```

![Tres particiones con sus eventos, y dos grupos; los reportes van dos eventos atrás](../../images/es/type-topic.svg)

| Línea | Qué es |
|---|---|
| `topic id "Título" format 3` | la primera línea |
| `partitions 3 [key: cliente]` | cuántas hay, y qué significa la clave |
| `event Ana "creado" [partition: 0, offset: 1]` | un evento: su clave, su texto y su lugar |
| `group correo "Correo" [committed: [2, 1, 1]]` | quién lee, y el próximo evento que va a leer en cada partición |

- Sin `partition` decide la clave, con la misma cuenta que usa Kafka. Así los eventos de un cliente quedan juntos y en orden.
- El orden se respeta solo dentro de cada partición. Leer no borra.
- Un grupo también toma `pace` (el tiempo de cada evento), `stop` y `back` (cuándo se detiene y cuándo vuelve): `[pace: 1500ms, stop: 2300ms, back: 7300ms]`.
