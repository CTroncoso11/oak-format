# Clases (class)

Clases, sus miembros y cómo se relacionan.

```oak
class down
namespace sales "Ventas"
  class Order [stereotype: "entity"]
    +id: UUID
    -items: Item[]
    +total(): Money
  class Item
    +product: string
    +quantity: number
class Payment [stereotype: "interface"]
  +pay(amount: Money): void
class CardPayment
  attr "#token: string"
  +pay(amount: Money): void

Order "1" *-- "1..*" Item : contiene
CardPayment ..|> Payment
Order --> Payment : usa
```

![Un pedido hecho de ítems, y un pago con tarjeta que implementa una interfaz](../../images/es/type-class.svg)

## Clases

`class Id "Nombre"`, y una línea por cada miembro, indentada. El nombre es opcional.

- Escribe un miembro como en UML: `+` público, `-` privado, `#` protegido, `~` paquete.
- Un miembro con `(` es un método. Los demás son atributos.
- Un miembro que empieza con `#` parece un comentario. Escribe `attr "#token: string"` o `method "#save()"`.
- `namespace id "Título"` agrupa las clases indentadas debajo.
- Atributos de una clase: `stereotype`, `status` y los campos de [estilo](../styles.md). `fill` pinta la cabecera.

`kind` cambia la forma: `object`, `package`, `component`, `node`, `actor`, `usecase`, `note`, `artifact`, `device` y más.

## Relaciones

| Flecha | Significado | Se lee |
|---|---|---|
| `A --\|> B` | herencia | A es un B |
| `A ..\|> B` | implementación | A hace lo que dice B |
| `A *-- B` | composición | A está hecho de B |
| `A o-- B` | agregación | A agrupa B |
| `A --> B` | asociación | A conoce a B |
| `A ..> B` | dependencia | A necesita a B |
| `A -- B` | una línea simple | A y B se relacionan |

Puedes dar vuelta una flecha: `Payment <|.. CardPayment` es la misma relación.

La cantidad va entre comillas junto a la flecha: `Order "1" *-- "1..*" Item`.

Una relación también puede [moverse](../animation.md#una-flecha-que-se-mueve): `[motion: dot]`.
