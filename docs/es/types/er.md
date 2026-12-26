# Entidad–relación (er)

Tablas, columnas y claves.

```oak
er right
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
- Un tipo con coma o corchete necesita comillas: `"numeric(10,2)"`.
- Una entidad también acepta `status` y los campos de [estilo](../styles.md). `fill` pinta la cabecera.

## Relaciones

Una flecha tiene tres partes: extremo izquierdo, línea, extremo derecho.

| Izquierda | Derecha | Significado |
|---|---|---|
| `\|\|` | `\|\|` | exactamente uno |
| `\|o` | `o\|` | cero o uno |
| `}\|` | `\|{` | uno o muchos |
| `}o` | `o{` | cero o muchos |

La línea es `--` cuando el hijo no puede existir sin el padre, y `..` cuando sí puede.

Así, `users ||..o{ orders` dice: un usuario tiene cero o muchos pedidos.

`a -> b` también sirve, sin decir cuántos.

`fromColumns` y `toColumns` dicen qué columnas se unen. Van juntas y con la misma cantidad de columnas.

Una relación también puede [moverse](../animation.md#una-flecha-que-se-mueve): `[motion: dot]`.
