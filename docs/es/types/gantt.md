# Fechas (gantt)

Tareas, fechas y qué espera a qué. Úsala para un plan con calendario: un lanzamiento, un evento, una mudanza. Para pasos sin fechas, usa un [diagrama de flujo](flow.md).

- [Un primer plan](#un-primer-plan)
- [Tareas](#tareas)
- [Estado, avance y responsables](#estado-avance-y-responsables)
- [Líneas sobre el plan](#líneas-sobre-el-plan)
- [La escala de tiempo](#la-escala-de-tiempo)
- [Anima el plan](#anima-el-plan)
- [Trampas](#trampas)

## Un primer plan

```oak
gantt format 4
today 2027-01-20
workdays
holidays 2027-01-01
critical
summaries

section "Diseño" [color: blue]
  research "Investigar" [start: 2027-01-04, duration: 1w, status: done, owner: Ana]
  design "Diseñar" [after: research, duration: 8d, status: active, progress: 60, owner: Luis]
  approved "Diseño aprobado" [after: design, milestone]
section "Construcción" [color: teal]
  api "API" [after: approved, duration: 2w, owner: Ana]
  web "Web" [after: approved, lag: 2d, duration: 2w, status: prop, owner: Luis]
  launch "Lanzamiento" [after: [api, web], milestone]

marker "Feria" [date: 2027-02-19, color: amber]
baseline design [start: 2027-01-11, end: 2027-01-18]
```

![Un plan con dos secciones, hoy, un hito, la ruta crítica y una línea base](../../images/es/type-gantt.svg)

## Tareas

Las tareas van indentadas bajo una `section "Título"`: `id "Nombre" [atributos]`.

| Campo | Valores |
|---|---|
| `start` | una fecha: `2027-01-04` |
| `after` | una tarea o una lista: `after: a`, `after: [a, b]` |
| `lag` | una espera después de la última: `2d`, `1w` |
| `duration` | `5d` o `2w` |
| `end` | una fecha, en vez de `duration` |
| `milestone` | un punto en el tiempo; no necesita duración |
| `status` | `planned` (por defecto), `active`, `done`, `prop`, `risk` |
| `progress` | 0 a 100 |
| `owner` | un nombre |
| `color` | `teal`, `green`, `amber`, `red`, `gray`, `blue` |
| `label` | un texto corto sobre la barra |

Una sección acepta `color` y `collapsed`. Una sección plegada muestra solo su barra resumen.

## Estado, avance y responsables

El estado cambia cómo se dibuja la barra. `progress` rellena una parte.

```oak
gantt format 4
today 2027-03-17
workdays
workload

section "Todos los estados" [color: blue]
  a "done" [start: 2027-03-01, duration: 1w, status: done, label: "listo", owner: Ana]
  b "active, 60 %" [after: a, duration: 2w, status: active, progress: 60, label: "lote 1", owner: Luis]
  c "planned" [after: a, duration: 2w, label: "lote 2", owner: Ana]
  d "prop" [after: b, duration: 1w, status: prop, label: "idea", owner: Eva]
  e "risk" [after: c, duration: 1w, status: risk, label: "¿tarde?", owner: Luis]
  m "hito" [after: [d, e], milestone]
  n "hito propuesto" [after: m, lag: 3d, milestone, status: prop]
section "Cerrada" [color: amber, collapsed]
  f "uno" [start: 2027-03-01, duration: 1w, owner: Eva]
  g "dos" [after: f, end: 2027-03-26, owner: Eva]
```

![Barras de cada estado, dos tipos de hito, una sección plegada y las tareas que tiene cada persona por día](../../images/es/type-gantt-statuses.svg)

| Estado | Qué ves |
|---|---|
| `planned` | una barra llena |
| `active` | una barra pálida con su avance adentro, y el porcentaje al lado |
| `done` | una barra suave |
| `prop` | un contorno de guiones: es solo una propuesta |
| `risk` | rayas y un borde rojo |

## Líneas sobre el plan

| Línea | Qué hace |
|---|---|
| `today 2027-01-20` | dibuja la línea de hoy |
| `workdays` | cuenta solo de lunes a viernes |
| `holidays 2027-01-01, 2027-05-01` | días que no cuentan |
| `scale week` | `auto`, `day`, `week` o `month` |
| `summaries` | una barra para cada sección completa |
| `critical` | marca las tareas que no se pueden atrasar |
| `barText owner` | el texto sobre las barras: `label` (por defecto), `owner`, `name` o `none` |
| `workload` | agrega, bajo el plan, cuántas tareas tiene cada persona cada día |
| `marker "Texto" [date: …, color: …]` | una línea vertical con un texto |
| `baseline id [start: …, end: …]` | las fechas acordadas de una tarea; el dibujo muestra el atraso |

## La escala de tiempo

El motor elige días, semanas o meses según el largo del plan. `scale` obliga una.

```oak
gantt format 4
scale month
today 2027-03-17
summaries

section "Año"
  design "Diseño" [start: 2027-01-04, duration: 8w]
  build "Construcción" [after: design, duration: 16w, color: teal]
  launch "Lanzamiento" [after: build, milestone]
```

![Un plan de seis meses con una columna por mes y una barra resumen](../../images/es/type-gantt-months.svg)

Con `scale auto`, un plan de hasta 45 días muestra días, hasta 200 días muestra semanas, y uno más largo muestra meses.

## Anima el plan

Con [`animate`](../animation.md), las tareas aparecen paso a paso. Un paso nombra las tareas por su id, y puede tener un texto.

```oak animated
gantt format 4
today 2027-03-17
workdays

section "Versión 2.0" [color: blue]
  api "API" [start: 2027-03-01, duration: 2w, status: done, owner: Ana]
  web "Web" [after: api, duration: 2w, status: active, progress: 40, owner: Luis]
  tests "Pruebas" [after: web, duration: 1w, owner: Eva]
  ship "Publicar" [after: tests, milestone]

animate build 9s
  step api : "La API está lista"
  step web : "La web está en curso"
  step tests, ship : "Después probamos y publicamos" hold 3s
```

![Las barras de una versión aparecen una tras otra, cada una con un texto bajo el plan](../../images/es/type-gantt-play.svg)

## Trampas

- Una tarea necesita `start` o `after`. También necesita `duration`, `end` o `milestone`.
- `after` debe nombrar una tarea que existe.
- Una fecha es `AAAA-MM-DD`.

```oak invalid
gantt format 4
section "Construcción"
  api "API" [duration: 1w]
  web "Web" [after: design, duration: 1w]
```

```text
3:3 tarea: falta start o after
4:21 Gantt: la tarea "web" depende de "design", que no existe
```
