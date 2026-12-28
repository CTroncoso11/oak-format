# Cola de eventos (topic)

Una cola de eventos, como en Kafka: en qué partición está cada evento, y hasta dónde leyó cada grupo. Úsalo para explicar el orden, las claves y el atraso.

- [Un primer tema](#un-primer-tema)
- [Líneas de un tema](#líneas-de-un-tema)
- [Claves y particiones](#claves-y-particiones)
- [Grupos que se detienen](#grupos-que-se-detienen)
- [Trampas](#trampas)

## Un primer tema

```oak
topic pedidos "Pedidos" format 4
partitions 3 [key: cliente]
event Ana "creado" [partition: 0, offset: 0]
event Beto "creado" [partition: 1, offset: 0]
event Ana "pagado" [partition: 0, offset: 1]
event Caro "creado" [partition: 2, offset: 0]
group correo "Correo" [committed: [2, 1, 1]]
group reportes "Reportes" [committed: [1, 0, 1]]
```

![Tres particiones con sus eventos, y dos grupos; los reportes van dos eventos atrás](../../images/es/type-topic.svg)

## Líneas de un tema

| Línea | Qué es |
|---|---|
| `topic id "Título" format 4` | la primera línea; necesita `format 3` o superior |
| `partitions 3 [key: cliente]` | cuántas hay, y qué significa la clave |
| `event Ana "creado" [partition: 0, offset: 1]` | un evento: su clave, su texto y, si quieres, su lugar |
| `group correo "Correo" [committed: [2, 1, 1]]` | quién lee, y el próximo evento que va a leer en cada partición |
| `animate` | los eventos viajan a su lugar y los grupos los leen |

| Campo de un grupo | Qué dice |
|---|---|
| `committed` | un número por partición: dónde va el grupo |
| `pace` | el tiempo que tarda el grupo en cada evento: `500ms` |
| `stop` | cuándo se detiene el grupo |
| `back` | cuándo vuelve |

## Claves y particiones

- Sin `partition` decide la clave, con la misma cuenta que usa Kafka. Así los eventos de un cliente quedan juntos y en orden.
- Un evento puede no tener clave: `event "revisión"`. Sin partición, cuatro de estos van a una partición y los cuatro siguientes a la próxima.
- Sin `offset`, cada evento toma el siguiente lugar de su partición.
- El orden se respeta solo dentro de cada partición. Leer no borra.

## Grupos que se detienen

Un grupo puede detenerse y volver. Mientras está apagado, se atrasa; después lee todo lo que le faltó. La tabla bajo las particiones cuenta el atraso.

```oak animated
topic pedidos "Pedidos" format 4
partitions 3 [key: cliente]
event Ana "creado"
event Beto "creado"
event Caro "creado"
event Ana "pagado"
event Dani "creado"
event Beto "pagado"
event Ana "enviado"
event Caro "pagado"
event "revisión" [partition: 2]
group correo "Correo" [pace: 500ms]
group reportes "Reportes" [pace: 900ms, stop: 1800ms, back: 5200ms]

animate
```

![Los eventos vuelan del productor a sus particiones; el grupo de correo los sigue, el de reportes se detiene y después se pone al día](../../images/es/type-topic-play.svg)

## Trampas

- Un tema no tiene conexiones: no hay `->`.
- Una partición se cuenta desde 0. Un tema acepta hasta 12 particiones, 200 eventos y 6 grupos.

```oak invalid
topic pedidos "Pedidos" format 4
partitions 2
event Ana "creado" [partition: 2]
```

```text
3:32 Esa partición no existe: van de 0 a 1.
```
