# Clases (class)

Clases, sus miembros y cómo se relacionan. Con `kind` también dibuja las otras imágenes UML de la estructura: objetos, casos de uso, componentes y despliegue. Si quieres tablas de una base de datos, usa [er](er.md).

- [Un diagrama de clases terminado](#un-diagrama-de-clases-terminado)
- [Clases](#clases)
- [Relaciones](#relaciones)
- [Todos los tipos de caja](#todos-los-tipos-de-caja)
- [Diagramas de casos de uso](#diagramas-de-casos-de-uso)
- [Diagramas de componentes](#diagramas-de-componentes)
- [Diagramas de despliegue](#diagramas-de-despliegue)
- [Lo que un diagrama de clases no puede hacer](#lo-que-un-diagrama-de-clases-no-puede-hacer)

## Un diagrama de clases terminado

Un pedido hecho de ítems, y un pago con tarjeta que implementa una interfaz.

```oak
class down format 4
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

Uno más grande, con dos espacios de nombres, una cantidad en cada extremo y el papel de un extremo.

```oak
class right format 4
namespace sales "Ventas"
  class Order "Order" [stereotype: "entity"] @ 250,0
    +id: UUID
    -items: Item[]
    +total(): Money
  class Item [stereotype: "value"] @ 510,0
    +product: string
    +quantity: number
namespace payment "Pagos"
  class Payment [stereotype: "interface"] @ 0,190
    +pay(amount: Money): void
  class CardPayment @ 0,0
    attr "#token: string"
    +pay(amount: Money): void
class Buyer @ 250,240
  +name: string

Order "1" *-- "1..*" Item : contiene
CardPayment ..|> Payment
Order ..> Payment : usa [exit: left, enter: right]
Buyer "1" --> "*" Order : hace [toRole: "historial"]
```

![Dos espacios de nombres, ventas y pagos, con un pedido, sus ítems, un comprador y dos formas de pago](../../images/es/type-class-namespaces.svg)

## Clases

`class Id "Nombre"`, y una línea por cada miembro, indentada. El nombre es opcional.

- Escribe un miembro como en UML: `+` público, `-` privado, `#` protegido, `~` paquete.
- Un miembro con `(` es un método. Los demás son atributos.
- Un miembro que empieza con `#` parece un comentario. Escribe `attr "#token: string"` o `method "#save()"`.
- `namespace id "Título"` agrupa las clases indentadas debajo. Un espacio de nombres no puede ir dentro de otro.
- Atributos de una clase: `stereotype`, `kind`, `ports`, `status`, `w`, `h` y los campos de [estilo](../styles.md). `fill` pinta el encabezado.

## Relaciones

```oak
class right format 4
class a0 "A" @ 0,0
class b0 "B" @ 260,0
class a1 "A" @ 470,0
class b1 "B" @ 730,0
class a2 "A" @ 940,0
class b2 "B" @ 1200,0
class a3 "A" @ 0,90
class b3 "B" @ 260,90
class a4 "A" @ 470,90
class b4 "B" @ 730,90
class a5 "A" @ 940,90
class b5 "B" @ 1200,90
class a6 "A" @ 0,180
class b6 "B" @ 260,180
class a7 "A" @ 470,180
class b7 "B" @ 730,180
class a8 "A" @ 940,180
class b8 "B" @ 1200,180
class a9 "A" @ 0,270
class b9 "B" @ 260,270
class a10 "A" @ 470,270
class b10 "B" @ 730,270
class a11 "A" @ 940,270
class b11 "B" @ 1200,270
a0 --|> b0 : herencia
a1 ..|> b1 : implementación
a2 *-- b2 : composición
a3 o-- b3 : agregación
a4 --> b4 : asociación
a5 ..> b5 : dependencia
a6 -- b6 : línea simple
a7 -- b7 : directed-association [kind: directed-association]
a8 -- b8 : usage [kind: usage]
a9 -- b9 : include [kind: include]
a10 -- b10 : extend [kind: extend]
a11 -- b11 : anchor [kind: anchor]
```

![Las doce relaciones entre dos clases, cada una con su nombre](../../images/es/type-class-relations.svg)

| Flecha | Significado | Se lee |
|---|---|---|
| `A --\|> B` | herencia | A es un B |
| `A ..\|> B` | implementación | A hace lo que dice B |
| `A *-- B` | composición | A está hecho de B |
| `A o-- B` | agregación | A agrupa B |
| `A --> B` | asociación, sin punta | A conoce a B |
| `A ..> B` | dependencia | A necesita a B |
| `A -- B` | una línea simple | A y B se relacionan |

Otras cuatro no tienen flecha propia: escribe `A -- B [kind: …]`.

| `kind` | Qué dice |
|---|---|
| `directed-association` | A conoce a B, y B no conoce a A |
| `usage` | A usa B |
| `include` | el caso de uso A siempre hace B |
| `extend` | el caso de uso A a veces se suma a B |
| `anchor` | une una nota con aquello de lo que habla |

Puedes dar vuelta una flecha: `Payment <|.. CardPayment` es la misma relación.

La cantidad va entre comillas junto a la flecha: `Order "1" *-- "1..*" Item`. El papel va en `fromRole` y `toRole`.

Una relación también acepta `route`, `color`, `weight`, `motion`, `speed` y la [ruta a mano](../layout.md#rutas-a-mano). `line` y `start`, `end` son parte de la notación, así que no se pueden cambiar.

## Todos los tipos de caja

```oak
class right format 4
class a "class" [kind: class] @ 0,0
  +id: UUID
  +save()
class b "object" [kind: object] @ 220,0
  total = 30
class c "package" [kind: package] @ 440,0
class d "component" [kind: component] @ 660,0
class e "node" [kind: node] @ 0,150
class f "device" [kind: device] @ 220,150
class g "execution-environment" [kind: execution-environment] @ 440,150
class h "artifact" [kind: artifact] @ 700,150
class i "actor" [kind: actor] @ 0,290
class j "usecase" [kind: usecase] @ 150,310
class k "note" [kind: note] @ 370,305
class l "provided-interface" [kind: provided-interface] @ 540,310
class m "required-interface" [kind: required-interface] @ 700,310
class n "provided" [kind: component, ports: provided] @ 0,430
class o "required" [kind: component, ports: required] @ 220,430
class p "both" [kind: component, ports: both] @ 440,430
```

![Todos los tipos de caja de un diagrama de clases con sus nombres, y un componente con cada tipo de puerto](../../images/es/type-class-pieces.svg)

| Tipo | Qué es | Imagen de |
|---|---|---|
| `class` | una clase; el tipo cuando no escribes ninguno | clases |
| `object` | una instancia, con sus valores | objetos |
| `package` | una carpeta de cosas | paquetes |
| `component` | una parte del software que se puede reemplazar | componentes |
| `provided-interface` | lo que un componente ofrece | componentes |
| `required-interface` | lo que un componente necesita | componentes |
| `node` | una máquina | despliegue |
| `device` | una máquina física | despliegue |
| `execution-environment` | software que hace correr otro software | despliegue |
| `artifact` | un archivo que despliegas | despliegue |
| `actor` | quién usa el sistema | casos de uso |
| `usecase` | algo que el sistema hace para un actor | casos de uso |
| `note` | un comentario | todas |

## Diagramas de casos de uso

Quién usa el sistema y para qué. Un `namespace` es el borde del sistema. Escribe `«include»` y `«extend»` en la etiqueta: no se agregan solos.

```oak
class right format 4
class buyer "Comprador" [kind: actor] @ 0,110
namespace shop "Tienda web"
  class browse "Ver productos" [kind: usecase] @ 170,0
  class buy "Hacer un pedido" [kind: usecase] @ 170,130
  class coupon "Usar un cupón" [kind: usecase] @ 170,260
  class login "Iniciar sesión" [kind: usecase] @ 480,40
  class pay "Pagar" [kind: usecase] @ 480,200
class bank "Banco" [kind: actor] @ 740,190

buyer -- browse
buyer -- buy
pay -- bank
buy -- login : «include» [kind: include]
buy -- pay : «include» [kind: include]
coupon -- buy : «extend» [kind: extend]
```

![Un diagrama de casos de uso: un comprador mira y hace un pedido dentro de la tienda web, que incluye iniciar sesión y pagar con un banco](../../images/es/type-class-use-cases.svg)

## Diagramas de componentes

Las partes del software y lo que cada una ofrece y necesita. `ports` dibuja las señales pequeñas de un componente: `provided`, `required` o `both`.

```oak
class right format 4
class web "Tienda web" [kind: component, ports: required] @ 0,40
class api "Pedidos" [kind: component, ports: both] @ 280,40
class pay "Pagos" [kind: component, ports: provided] @ 560,40
class iorders "IOrders" [kind: provided-interface] @ 290,180
class note "Igual en todas las copias" [kind: note] @ 560,180

web ..> api : llama [kind: usage]
api ..> pay : cobra [kind: usage]
api -- iorders
note -- pay [kind: anchor]
```

![Tres componentes unidos por las interfaces que necesitan y ofrecen, con una interfaz y una nota](../../images/es/type-class-components.svg)

## Diagramas de despliegue

Qué archivo corre en qué máquina.

```oak
class right format 4
class phone "Teléfono" [kind: device] @ 0,0
class server "Servidor" [kind: node] @ 330,0
class jvm "Node.js 22" [kind: execution-environment] @ 330,140
class jar "orders.tar.gz" [kind: artifact] @ 640,140
class app "shop.apk" [kind: artifact] @ 0,140

phone -- server : HTTPS
app ..> phone : despliega [kind: usage]
jar ..> jvm : despliega [kind: usage]
jvm -- server
```

![Un teléfono y un servidor con un entorno Node.js, y los dos archivos que se despliegan en ellos](../../images/es/type-class-deployment.svg)

## Lo que un diagrama de clases no puede hacer

- Una caja `package` no contiene otras cajas. Para poner cajas dentro de un marco, usa `namespace`.
- Una conexión no puede apuntar a un espacio de nombres.
- No hay nodos dentro de nodos. Para máquinas dentro de máquinas, usa [arquitectura](architecture.md#despliegue).
