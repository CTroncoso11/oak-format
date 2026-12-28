# Dates (gantt)

Tasks, dates and what waits for what. Use it for a plan with a calendar: a release, an event, a move. For steps without dates, use a [flow](flow.md).

- [A first plan](#a-first-plan)
- [Tasks](#tasks)
- [Status, progress and owners](#status-progress-and-owners)
- [Lines about the plan](#lines-about-the-plan)
- [The time scale](#the-time-scale)
- [Animate the plan](#animate-the-plan)
- [Traps](#traps)

## A first plan

```oak
gantt format 4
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

A section takes `color` and `collapsed`. A collapsed section shows only its summary bar.

## Status, progress and owners

The status changes how a bar is drawn. `progress` fills a part of it.

```oak
gantt format 4
today 2027-03-17
workdays
workload

section "Every status" [color: blue]
  a "done" [start: 2027-03-01, duration: 1w, status: done, label: "done", owner: Ana]
  b "active, 60 %" [after: a, duration: 2w, status: active, progress: 60, label: "lot 1", owner: Luis]
  c "planned" [after: a, duration: 2w, label: "lot 2", owner: Ana]
  d "prop" [after: b, duration: 1w, status: prop, label: "idea", owner: Eva]
  e "risk" [after: c, duration: 1w, status: risk, label: "late?", owner: Luis]
  m "milestone" [after: [d, e], milestone]
  n "proposed milestone" [after: m, lag: 3d, milestone, status: prop]
section "Closed" [color: amber, collapsed]
  f "one" [start: 2027-03-01, duration: 1w, owner: Eva]
  g "two" [after: f, end: 2027-03-26, owner: Eva]
```

![Bars for each status, two kinds of milestone, a collapsed section and the tasks that each person has each day](../../images/en/type-gantt-statuses.svg)

| Status | What you see |
|---|---|
| `planned` | a full bar |
| `active` | a pale bar with its progress in it, and the percent next to it |
| `done` | a soft bar |
| `prop` | a dashed outline: it is only a proposal |
| `risk` | stripes and a red border |

## Lines about the plan

| Line | What it does |
|---|---|
| `today 2027-01-20` | draws the line of today |
| `workdays` | counts Monday to Friday only |
| `holidays 2027-01-01, 2027-05-01` | days that do not count |
| `scale week` | `auto`, `day`, `week` or `month` |
| `summaries` | a bar for each whole section |
| `critical` | marks the tasks that cannot be late |
| `barText owner` | the text on the bars: `label` (the default), `owner`, `name` or `none` |
| `workload` | adds, below the plan, how many tasks each owner has on each day |
| `marker "Text" [date: …, color: …]` | a vertical line with a text |
| `baseline id [start: …, end: …]` | the dates you agreed for a task; the drawing shows the delay |

## The time scale

The engine picks days, weeks or months from the length of the plan. `scale` forces one.

```oak
gantt format 4
scale month
today 2027-03-17
summaries

section "Year"
  design "Design" [start: 2027-01-04, duration: 8w]
  build "Build" [after: design, duration: 16w, color: teal]
  launch "Launch" [after: build, milestone]
```

![A plan of six months with a column for each month and a summary bar](../../images/en/type-gantt-months.svg)

With `scale auto`, a plan up to 45 days shows days, up to 200 days shows weeks, and a longer one shows months.

## Animate the plan

With [`animate`](../animation.md), the tasks appear step by step. A step names tasks by their id, and can have a text.

```oak animated
gantt format 4
today 2027-03-17
workdays

section "Release 2.0" [color: blue]
  api "API" [start: 2027-03-01, duration: 2w, status: done, owner: Ana]
  web "Web" [after: api, duration: 2w, status: active, progress: 40, owner: Luis]
  tests "Tests" [after: web, duration: 1w, owner: Eva]
  ship "Release" [after: tests, milestone]

animate build 9s
  step api : "The API is ready"
  step web : "The web is in progress"
  step tests, ship : "Then we test and release" hold 3s
```

![The bars of a release appear one after another, each with a text below the plan](../../images/en/type-gantt-play.svg)

## Traps

- A task needs `start` or `after`. It also needs `duration`, `end` or `milestone`.
- `after` must name a task that exists.
- A date is `YYYY-MM-DD`.

```oak invalid
gantt format 4
section "Build"
  api "API" [duration: 1w]
  web "Web" [after: design, duration: 1w]
```

```text
3:3 task: missing start or after
4:21 Gantt: task "web" depends on "design", which does not exist
```
