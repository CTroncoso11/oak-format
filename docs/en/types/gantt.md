# Gantt

Tasks, dates and what waits for what.

```oak
gantt
today 2027-01-20
workdays
holidays 2027-01-01
critical
summaries

section "Design" [color: blue]
  research "Research" [start: 2027-01-04, duration: 1w, status: done, owner: Ana]
  design "Design" [after: research, duration: 8d, status: active, progress: 60, owner: Luis]
  approved "Design approved" [after: design, milestone]
section "Build" [color: teal]
  api "API" [after: approved, duration: 2w, owner: Ana]
  web "Web" [after: approved, lag: 2d, duration: 2w, status: prop, owner: Luis]
  launch "Launch" [after: [api, web], milestone]

marker "Fair" [date: 2027-02-19, color: amber]
baseline design [start: 2027-01-11, end: 2027-01-18]
```

![A plan with two sections, today, a milestone, the critical path and a baseline](../../images/en/type-gantt.svg)

## Tasks

Tasks go indented below a `section "Title"`: `id "Name" [attributes]`.

| Field | Values |
|---|---|
| `start` | a date: `2027-01-04` |
| `after` | a task or a list: `after: a`, `after: [a, b]` |
| `lag` | a wait after the last one: `2d`, `1w` |
| `duration` | `5d` or `2w` |
| `end` | a date, instead of `duration` |
| `milestone` | a point in time; needs no duration |
| `status` | `planned` (the default), `active`, `done`, `prop`, `risk` |
| `progress` | 0 to 100 |
| `owner` | a name |
| `color` | `teal`, `green`, `amber`, `red`, `gray`, `blue` |
| `label` | a short text on the bar |

A task needs `start` or `after`. It also needs `duration`, `end` or `milestone`.

A section takes `color` and `collapsed`. A collapsed section shows only its summary bar.

## Lines about the plan

| Line | What it does |
|---|---|
| `today 2027-01-20` | draws the line of today |
| `workdays` | counts Monday to Friday only |
| `holidays 2027-01-01, 2027-05-01` | days that do not count |
| `scale week` | `auto`, `day`, `week` or `month` |
| `summaries` | a bar for each whole section |
| `critical` | marks the tasks that cannot be late |
| `barText owner` | the text on the bars: `label`, `owner`, `name` or `none` |
| `workload` | adds how many tasks each owner has at the same time |
| `marker "Text" [date: …, color: …]` | a vertical line with a text |
| `baseline id [start: …, end: …]` | the dates you agreed for a task; the drawing shows the delay |
