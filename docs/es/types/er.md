# Tablas (er)

Tablas, columnas y claves. Úsalo para una base de datos, o para el modelo de los datos antes de que exista la base. Si quieres clases con métodos, usa [clases](class.md).

- [Un modelo terminado](#un-modelo-terminado)
- [Tablas](#tablas)
- [Relaciones](#relaciones)
- [Vistas y rutinas](#vistas-y-rutinas)
- [Notación de Chen](#notación-de-chen)
- [Lo que un diagrama ER no puede hacer](#lo-que-un-diagrama-er-no-puede-hacer)

## Un modelo terminado

Usuarios, pedidos e ítems.

```oak
er right format 4
entity users "Usuarios"
  id uuid [pk]
  email "varchar(255)" [uk, nullable: false]
entity orders "Pedidos"
  id uuid [pk]
  user_id uuid [fk]
  note text [nullable]
entity order_items "Ítems"
  order_id uuid [fk]
  product text
  quantity int [note: "1 o más"]

users ||..o{ orders : hace [fromColumns: [id], toColumns: [user_id]]
orders ||--|{ order_items : tiene
```

![Usuarios, pedidos e ítems, con sus columnas y cómo se relacionan](../../images/es/type-er.svg)

## Tablas

`entity id "Nombre"`, y una línea por cada columna, indentada: `nombre tipo [atributos]`.

- El id es el nombre de la tabla. El texto entre comillas es solo el nombre que ve la gente.
- Atributos de una columna: `pk` (clave primaria), `fk` (clave foránea), `uk` (única), `nullable`, `note`.
- Una columna tiene una sola clave. Si escribes `[pk, fk]`, se muestra la última.
- Un tipo con coma o corchete necesita comillas: `"numeric(10,2)"`.
- Una entidad también acepta `status`, `w`, `h` y los campos de [estilo](../styles.md). `fill` pinta el encabezado.

## Relaciones

Una flecha tiene tres partes: extremo izquierdo, línea, extremo derecho.

```oak
er right format 4
entity a1 "a" @ 0,0
entity a2 "b" @ 320,0
entity b1 "a" @ 0,90
entity b2 "b" @ 320,90
entity c1 "a" @ 0,180
entity c2 "b" @ 320,180
entity d1 "a" @ 0,270
entity d2 "b" @ 320,270

a1 ||--|| a2 : exactamente uno
b1 |o--o| b2 : cero o uno
c1 }|..|{ c2 : uno o muchos
d1 }o..o{ d2 : cero o muchos
```

![Los cuatro extremos de pata de gallo con sus nombres](../../images/es/type-er-cardinalities.svg)

| Izquierda | Derecha | Valor | Significado |
|---|---|---|---|
| `\|\|` | `\|\|` | `one` | exactamente uno |
| `\|o` | `o\|` | `zero-one` | cero o uno |
| `}\|` | `\|{` | `many` | uno o muchos |
| `}o` | `o{` | `zero-many` | cero o muchos |

La línea es `--` cuando el hijo no puede existir sin el padre, y `..` cuando sí puede. Así, `users ||..o{ orders` dice: un usuario tiene cero o muchos pedidos.

Puedes escribir lo mismo con `->` y los campos: `a -> b [fromCard: one, toCard: zero-many, identifying: false]`. `none` dibuja un extremo sin marca. Un `a -> b` solo dibuja uno en `a` y muchos en `b`.

| Campo | Qué hace |
|---|---|
| `fromCard`, `toCard` | `one`, `zero-one`, `many`, `zero-many`, `none` |
| `identifying` | `true` es una línea continua, `false` una de rayas |
| `fromColumns`, `toColumns` | qué columnas se unen; van juntas y con la misma cantidad de columnas |
| `status` | `exist`, `prop`, `risk`, `open` |
| `route`, `color`, `weight`, `motion`, `speed` | el aspecto y el [movimiento](../animation.md#una-flecha-que-se-mueve) |
| `via`, `exit`, `enter`, `labelAt` | la [ruta a mano](../layout.md#rutas-a-mano) |

## Vistas y rutinas

Una vista y una rutina son tablas con borde de rayas. `stereotype` dice cuál es.

```oak
er right format 4
entity orders "Pedidos" @ 0,30
  id uuid [pk]
  buyer_id uuid [fk]
  total "numeric(10,2)"
  paid_at timestamptz [nullable]
entity items "Ítems" @ 330,0
  order_id uuid [pk]
  line int [pk]
  product text [note: "como se vendió"]
entity daily "Ventas diarias" [kind: view, stereotype: "materialized view"] @ 0,230
  day date
  total numeric
entity close "close_day" [kind: routine, stereotype: procedure] @ 330,240
  "in p_day" date

orders ||--|{ items : tiene [fromColumns: [id], toColumns: [order_id]]
daily -> orders : lee
close -> daily : actualiza
```

![Dos tablas, una vista materializada que las lee y un procedimiento que la actualiza](../../images/es/type-er-views.svg)

| Tipo | `stereotype` |
|---|---|
| `view` | `view`, `materialized view` |
| `routine` | `procedure`, `function`, `routine` |

## Notación de Chen

La notación clásica con rombos para las relaciones y óvalos para los atributos. Cada uno es un `entity` con un `kind`.

```oak
er right format 4
entity e1 "entity" [kind: entity] @ 0,0
entity e2 "weak-entity" [kind: weak-entity] @ 200,0
entity e3 "associative" [kind: associative] @ 400,0
entity e4 "relationship" [kind: relationship] @ 600,0
entity e5 "identifying-relationship" [kind: identifying-relationship] @ 800,0
entity e6 "attribute" [kind: attribute] @ 0,130
entity e7 "key-attribute" [kind: key-attribute] @ 200,130
entity e8 "multivalued" [kind: multivalued] @ 400,130
entity e9 "derived" [kind: derived] @ 600,130
entity v1 "view" [kind: view] @ 0,260
  total numeric
entity v2 "materialized view" [kind: view, stereotype: "materialized view"] @ 190,260
  total numeric
entity r1 "routine" [kind: routine] @ 500,260
entity r2 "procedure" [kind: routine, stereotype: procedure] @ 710,260
entity r3 "function" [kind: routine, stereotype: function] @ 930,260
```

![Todos los tipos de entidad con sus nombres: entidades, relaciones, atributos, vistas y rutinas](../../images/es/type-er-pieces.svg)

| Tipo | Qué es |
|---|---|
| `entity` | una cosa de la que guardas datos |
| `weak-entity` | no se puede identificar sin otra |
| `associative` | una relación que también es una entidad |
| `relationship` | cómo se relacionan dos entidades |
| `identifying-relationship` | la relación que identifica a una entidad débil |
| `attribute` | un dato |
| `key-attribute` | identifica a la entidad; va subrayado |
| `multivalued` | puede tener varios valores |
| `derived` | se calcula a partir de otros |

Únelos con `->` y escribe `none` donde la línea no lleva marca.

```oak
er right format 4
entity student "Alumno" [kind: entity] @ 0,130
entity enrols "inscribe" [kind: relationship] @ 250,130
entity course "Curso" [kind: entity] @ 500,130
entity room "Sección" [kind: weak-entity] @ 750,130
entity has "tiene" [kind: identifying-relationship] @ 625,250
entity sid "id_alumno" [kind: key-attribute] @ 0,0
entity phones "teléfono" [kind: multivalued] @ 0,260
entity age "edad" [kind: derived] @ 140,0
entity grade "nota" [kind: attribute] @ 250,0
entity title "título" [kind: attribute] @ 500,0

sid -> student [fromCard: none, toCard: none, identifying: true]
age -> student [fromCard: none, toCard: none, identifying: true]
phones -> student [fromCard: none, toCard: none, identifying: true]
grade -> enrols [fromCard: none, toCard: none, identifying: true]
title -> course [fromCard: none, toCard: none, identifying: true]
student -> enrols [fromCard: many, toCard: none, identifying: true]
enrols -> course [fromCard: none, toCard: many, identifying: true]
course -> has [fromCard: one, toCard: none, identifying: true]
has -> room [fromCard: none, toCard: many, identifying: true]
```

![Un diagrama de Chen: un alumno se inscribe en cursos; un curso tiene secciones, que son entidades débiles](../../images/es/type-er-chen.svg)

## Lo que un diagrama ER no puede hacer

- No hay zonas ni esquemas para agrupar tablas.
- Una columna no se une sola: usa `fromColumns` y `toColumns`.
- No hay campos `tech` ni `icon`.
