# Carta Gantt (gantt)

Tareas, fechas y qué espera a qué.

```oak
gantt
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

Una tarea necesita `start` o `after`. También necesita `duration`, `end` o `milestone`.

Una sección acepta `color` y `collapsed`. Una sección plegada muestra solo su barra resumen.

## Líneas sobre el plan

| Línea | Qué hace |
|---|---|
| `today 2027-01-20` | dibuja la línea de hoy |
| `workdays` | cuenta solo de lunes a viernes |
| `holidays 2027-01-01, 2027-05-01` | días que no cuentan |
| `scale week` | `auto`, `day`, `week` o `month` |
| `summaries` | una barra para cada sección completa |
| `critical` | marca las tareas que no se pueden atrasar |
| `barText owner` | el texto sobre las barras: `label`, `owner`, `name` o `none` |
| `workload` | agrega cuántas tareas tiene cada persona al mismo tiempo |
| `marker "Texto" [date: …, color: …]` | una línea vertical con un texto |
| `baseline id [start: …, end: …]` | las fechas acordadas de una tarea; el dibujo muestra el atraso |
