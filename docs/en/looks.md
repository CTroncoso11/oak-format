# Looks to copy

Eleven finished looks. Take one, change the boxes, and keep the lines above them.

- [Which look to choose](#which-look-to-choose)
- [Corporate](#corporate)
- [Blueprint](#blueprint)
- [Soft pastel](#soft-pastel)
- [Dark night](#dark-night)
- [Hand-drawn sketch](#hand-drawn-sketch)
- [Minimal, for paper](#minimal-for-paper)
- [Status by colour](#status-by-colour)
- [The critical path](#the-critical-path)
- [Today and tomorrow](#today-and-tomorrow)
- [Glass](#glass)
- [Tables by subject](#tables-by-subject)
- [Put a look in a package](#put-a-look-in-a-package)

All of them are built in the same way. First come the lines `color` and `style`, and then the diagram, where the boxes only say a `class`. So you can take the first part to another diagram without a change, or [put it in a package](#put-a-look-in-a-package). What each field does is in [Styles and colours](styles.md).

They all say `format 4`, for the [chains, templates and styles based on others](format4.md) that some of them use. `iconColor brand` gives each logo its own colours, and it is not part of the look: take it out if you want all the icons in one colour.

## Which look to choose

The same three boxes in each look, so you compare only the look. Press a picture to go to its code.

| It looks like this | Its name | Use it to… |
|---|---|---|
| [![Corporate look: a navy box, white boxes and one thick blue arrow](../images/en/thumb-look-corporate.svg)](#corporate) | [Corporate](#corporate) | show a system to people outside: a report, the page of a product |
| [![Blueprint look: straight corners, letters of one width and dashes for what is not built](../images/en/thumb-look-blueprint.svg)](#blueprint) | [Blueprint](#blueprint) | show what is built and what is not |
| [![Soft pastel look: very round boxes in lilac, green and honey](../images/en/thumb-look-pastel.svg)](#soft-pastel) | [Soft pastel](#soft-pastel) | explain something to people without a technical job |
| [![Dark night look: dark boxes with turquoise and coral light on a black page](../images/en/thumb-look-night.svg)](#dark-night) | [Dark night](#dark-night) | put it on a dark page or on a screen on the wall |
| [![Hand-drawn look: paper cards a little turned, with letters by hand](../images/en/thumb-look-sketch.svg)](#hand-drawn-sketch) | [Hand-drawn sketch](#hand-drawn-sketch) | ask for opinions about an idea |
| [![Minimal look: black lines on white, thick on the main way](../images/en/thumb-look-minimal.svg)](#minimal-for-paper) | [Minimal](#minimal-for-paper) | print it |
| [![Status look: a green box, an amber one and a red one, each with its word](../images/en/thumb-look-status.svg)](#status-by-colour) | [Status by colour](#status-by-colour) | say how things are now |
| [![Critical path look: two orange boxes joined by a thick orange line, and the rest in grey](../images/en/thumb-look-path.svg)](#the-critical-path) | [The critical path](#the-critical-path) | make people look at one thing |
| [![Today and tomorrow look: the old box in grey dashes and the new one in green](../images/en/thumb-look-before-after.svg)](#today-and-tomorrow) | [Today and tomorrow](#today-and-tomorrow) | ask for a change |
| [![Glass look: see-through boxes over a gradient from violet to green blue](../images/en/thumb-look-glass.svg)](#glass) | [Glass](#glass) | make a cover, or the first picture of a page |
| [![Tables look: each table has the header in the colour of its subject](../images/en/thumb-look-tables.svg)](#tables-by-subject) | [Tables by subject](#tables-by-subject) | show a database with many tables |

These looks have their own colours, so they are drawn the same on a light page and on a dark one. Only the paper, the zones, the rows of a table and the names of the arrows change. The one that is made for dark paper is Dark night. Any other can have [two tones, in a package](#put-a-look-in-a-package).

## Corporate

Use it in a report or on the page of a product: white boxes, one strong colour for what matters, and thick arrows only on the main way.

```oak
architecture right format 4
iconColor brand

color dark "#1f3a5f"
color strong "#2f7ac9"
color pale "#e8f1fc"
color line "#7b8794"
color quiet "#f3f4f6"
color paper "#ffffff"

style node [fill: paper, stroke: line, radius: 8, shadow: soft, textColor: dark]
style .main [fill: dark, stroke: dark, textColor: paper]
style .data [fill: pale, stroke: strong]
style .outside [fill: quiet, line: dashed, shadow: none]
style edge [color: line, weight: 1.6]
style .key [color: strong, weight: 2.8]

shop "Web shop" [tech: react]
orders "Orders" [tech: nestjs, class: main]
bank "Bank" [icon: payment, stereotype: "outside", class: outside]
zone data "Data" [kind: boundary]
  db "Orders DB" [tech: postgres, class: data]
  cache "Prices" [tech: redis, class: data]

shop -> orders : order [class: key]
orders -> bank : charge [class: key]
orders -> db : saves
orders -> cache : reads
```

![A white web shop joined by thick blue arrows to a navy orders service and to the bank, with two pale blue databases inside a grey dashed line](../images/en/looks-corporate.svg)

**To use it with your brand**, change the six lines `color`. No other line has a colour. `dark` is the text and the main box, `strong` is the main way, `pale` is a very light `strong`, and `line` and `quiet` are greys.

Three parts keep the colours of Oak, because no field changes them:

- **The text of an arrow** has the colour of the theme. If it is not good beside your brand, take the text out, or write it with a [free shape](shapes-and-comments.md#free-shapes) `text`.
- **The header of a zone** is sand. With `[kind: boundary]`, as here, the zone is only a grey dashed line.
- **The background of an icon of Oak**, such as `payment`, is peach. [An icon of your own](icons.md#your-own-icons) has no background and keeps its colours.

## Blueprint

Use it for something that is being built: networks, installations, a system by phases. Straight corners, letters of one width, and dashes for what is not there yet.

```oak
architecture right format 4
iconColor brand

color line "#3b74e0"
color cyan "#0e8f97"
style node [fill: "#eef4ff", stroke: line, radius: 0, font: mono, shadow: none, weight: 1.4]
style .built [fill: "#d2f1f0", stroke: cyan, weight: 2.4]
style .draft [fill: "#ffffff", line: dashed]
style edge [color: line, weight: 1.6]
style .later [line: dashed]

lb "LB-01" [tech: aws.alb, class: built]
zone za "Zone A" [note: "built"]
  web1 "WEB-A" [tech: aws.ecs, class: built]
  db1 "DB-A" [tech: aws.rds, class: built]
zone zb "Zone B" [note: "phase 2"]
  web2 "WEB-B" [tech: aws.ecs, class: draft]
  db2 "DB-B" [tech: aws.rds, class: draft]

lb -> web1 : 8080
lb -> web2 : 8080 [class: later]
web1 -> db1 : 5432
web2 -> db2 : 5432 [class: later]
```

![A load balancer and two zones; the boxes of the first one are green blue with a thick border, and those of the second one are white with blue dashes](../images/en/looks-blueprint.svg)

The dashes of `.draft` and `.later` say the same in black and white, so the plan can be printed.

## Soft pastel

Use it for people that do not work with systems: a help page, a sign-up, a class. Very round corners, no shadows, and one soft colour for each kind of step.

```oak
flow right format 4

color ink "#4a4458"
color lilac "#a78bda"
color rose "#d9718c"
color mint "#4fa67c"
color honey "#c98f2b"
style node [fill: "#f4effc", stroke: lilac, radius: 24, textColor: ink, shadow: none, weight: 1.8]
style .ask [fill: "#fdeef2", stroke: rose]
style .done [fill: "#e6f6ee", stroke: mint]
style .wait [fill: "#fdf3dd", stroke: honey]
style edge [color: "#9a93a8", weight: 2]

form "Fill in the form" [sub: "name and email"]
mail "Send the code" [class: wait, sub: "valid for 10 minutes"]
decision ok "Is the code right?" [class: ask]
ready "Open the account" [class: done, sub: "with a free month"]
help "Talk to a person" [class: wait, sub: "after 3 tries"]

form -> mail -> ok
ok -> ready : yes [exit: top, enter: left]
ok -> help : no [exit: bottom, enter: left]
```

![Five steps with very round corners: lilac for the form, honey for what waits, a pink question and a green end](../images/en/looks-pastel.svg)

`exit: top` and `exit: bottom` make the two answers leave from the points of the question. A diamond is good for two or three arrows.

## Dark night

Use it on a dark page, on a screen on the wall or in a talk in a dark room. The light around each box is a shadow with a colour and without a place: `shadowX` and `shadowY` are 0.

**It needs the dark theme, and the theme is not in the text.** You set it where you draw:

- in code, `render(text, { theme: 'dark' })`, and the same in `mount`;
- in a page, `<oak-diagram theme="dark">` or `<pre class="oak" data-theme="dark">`;
- in the editor, choose `Dark` in `Theme` when you export. The canvas of the editor always has light paper.

```oak theme=dark
architecture right format 4
iconColor brand

color deep "#171a2b"
color neon "#38d6d0"
color violet "#a58bff"
color coral "#ff7a90"
style node [fill: deep, stroke: neon, radius: 12, textColor: "#e8ecff", shadowColor: neon, shadowX: 0, shadowY: 0, shadowBlur: 16, shadowOpacity: 0.55]
style .queue [stroke: violet, shadowColor: violet]
style .alert [fill: "#2d1522", stroke: coral, shadowColor: coral]
style edge [color: "#7f8bb3", weight: 1.8]
style .live [color: neon, weight: 2.6]

cams "Cameras" [icon: monitor, stereotype: "24 of them"]
queue "Frames" [tech: kafka, class: queue]
detect "Detector" [tech: python]
store "Video" [tech: aws.s3, class: queue]
alarm "Alarm" [icon: bell, stereotype: "to the guard", class: alert]
screen "Wall screen" [icon: dashboard, stereotype: "in the lobby"]

cams -> queue [class: live]
queue -> detect [class: live]
queue -> store
detect -> alarm [class: live]
detect -> screen
```

![Dark blue boxes with turquoise, violet and coral light around them, and a bright line from the cameras to the alarm](../images/en/looks-night.svg)

The names of the connections take the colour of the theme and not one of yours, so here the thick line tells the way.

## Hand-drawn sketch

Use it for an idea that can still change. People speak more freely about something that looks like paper. A small turn in each box, letters by hand and a hard shadow are enough.

```oak
architecture right format 4

color pencil "#4b4b52"
style node [fill: "#fffdf5", stroke: pencil, font: hand, fontSize: 17, radius: 14, shadow: hard, shadowColor: "#d8d2c2", weight: 1.8, textColor: "#33333a"]
style .star [fill: "#fff0a8"]
style .maybe [fill: "#ffffff", line: dashed, shadow: none]
style edge [color: pencil, weight: 1.8, route: curved]
style .later [line: dashed]
template card [w: 190]

idea "Book a table" [as: card, icon: user, stereotype: "tonight, 4 people", class: star, rotate: -3]
app "One small app" [as: card, icon: mobile, stereotype: "no account", rotate: 2]
rest "The restaurant" [as: card, icon: store, stereotype: "says yes or no", rotate: -2]
pay "Pay before?" [as: card, icon: payment, stereotype: "ask the owner", class: maybe, rotate: 3]

idea -> app : one tap
app -> rest : asks
app -> pay : maybe [class: later]
```

![Four paper cards, a little turned and with letters by hand; the first one is yellow and the last one has a dashed border](../images/en/looks-sketch.svg)

`rotate` is written in each box: a style takes it only with [`format 5`](full-look.md), and all the boxes with the same turn would look wrong.

## Minimal, for paper

Use it in a book, a contract or anything that comes out of a black and white printer. There are no colours: the thick lines are the main way, and the dots are the exception.

```oak
flow right format 4

color black "#111111"
style node [fill: "#ffffff", stroke: black, textColor: black, radius: 0, shadow: none, weight: 1, font: serif]
style .main [weight: 2.8]
style .option [dash: [2, 3]]
style edge [color: black, weight: 1]
style .way [weight: 2.8]

ask "Ask for the days" [class: main]
decision boss "Does the lead agree?" [class: main]
hr "Write it in the calendar" [class: main]
change "Choose other days" [class: option]

ask -> boss [class: way]
boss -> hr : yes [class: way, exit: top, enter: left]
boss -> change : no [exit: bottom, enter: left]
```

![Black lines on white: thick ones on the way of a yes, thin ones and a dotted box on the way of a no](../images/en/looks-minimal.svg)

With `theme: 'print'` any diagram comes out in greys, but its lines become thin. This look keeps the two widths that you choose on a normal page too.

## Status by colour

Use it on a page of services, or in a message during an incident. The word comes first and the colour helps: each box says its state with letters too.

```oak
architecture right format 4
iconColor brand

style .state [radius: 10, weight: 2, shadow: none]
style .ok [class: state, fill: "#e4f3e9", stroke: "#2f7d46"]
style .slow [class: state, fill: "#fdf0cf", stroke: "#a87200"]
style .down [class: state, fill: "#fbe0e3", stroke: "#b23a48", weight: 4]
style .off [class: state, fill: "#f1f2f3", stroke: "#8a9096", line: dashed]
style edge [color: "#6b7785", weight: 1.6]
style .cut [color: "#b23a48", line: dashed, weight: 2.8]

web "Web" [tech: react, class: ok, stereotype: "OK, 120 ms"]
api "Orders" [tech: nestjs, class: slow, stereotype: "SLOW, 2.4 s"]
db "Orders DB" [tech: postgres, class: ok, stereotype: "OK, 8 ms"]
bank "Bank" [icon: payment, class: down, stereotype: "DOWN since 10:42"]
mail "Mail" [icon: mail, class: off, stereotype: "OFF, by us"]

web -> api
api -> db
api -> bank : no answer [class: cut]
api -> mail
```

![Five services: two green, one amber that is slow, one red with a thick border that is down, and one grey with dashes that is off](../images/en/looks-status.svg)

The four states are based on `.state`: the form is written once, and each state only says its colours. In a scene, [`set`](scenes.md#the-actions-of-a-step) changes the colours of a box when its state changes.

## The critical path

Use it when one way in the diagram is the important one: what makes the date late, what a customer does, where the money goes. The trick is to make the rest quiet, not to shout more.

```oak
flow right format 4

color hot "#c65a1e"
style node [fill: "#ffffff", stroke: "#b8bec6", radius: 8, shadow: none, textColor: "#5f6773"]
style edge [color: "#b8bec6", weight: 1.4]
style .critical [fill: "#fff1e8", stroke: hot, weight: 2.6, textColor: "#431407", shadow: soft]
style .path [color: hot, weight: 3.4]

plan "Plans" [class: critical, sub: "4 days"]
walls "Walls" [class: critical, sub: "12 days"]
roof "Roof" [class: critical, sub: "6 days"]
paint "Paint" [class: critical, sub: "5 days"]
keys "Give the keys" [class: critical, sub: "day 27"]
permits "Permits" [sub: "2 days"]
garden "Garden" [sub: "3 days"]

plan -> walls -> roof -> paint -> keys [class: path]
plan -> permits -> roof
plan -> garden -> keys
```

![A plan of a house: five orange steps joined by a thick orange line, and two grey steps that stay behind](../images/en/looks-path.svg)

The whole way is one line of the text, because a [chain](format4.md#chains) gives its `class` to all its arrows. For tasks with dates, use [gantt](types/gantt.md).

## Today and tomorrow

Use it to ask for a change: what disappears and what appears, in one picture, with the same start and the same end. Grey dashes for the old thing and green for the new one.

```oak
architecture right format 4
iconColor brand

style node [radius: 10, shadow: none, weight: 1.6]
style .same [fill: "#ffffff", stroke: "#475569"]
style .old [fill: "#f3f4f6", stroke: "#8b93a0", line: dashed, textColor: "#5b6470"]
style .new [fill: "#e6f6ee", stroke: "#2f8a55", shadow: soft, weight: 2.4]
style .goes [color: "#8b93a0", line: dashed]
style .comes [color: "#2f8a55", weight: 2.8]

shop "Shops" [icon: store, stereotype: "40 of them", class: same]
zone before "Today"
  ftp "Night file" [tech: sftp, class: old]
  job "Night job" [tech: java, class: old]
zone after "From March"
  topic "Sales" [tech: kafka, class: new]
  svc "Stock service" [tech: go, class: new]
db "Stock" [tech: postgres, class: same]

shop -> ftp -> job [class: goes]
job -> db : 8 hours [class: goes]
shop -> topic -> svc [class: comes]
svc -> db : 2 seconds [class: comes]
```

![The shops and the stock joined by two ways: above, a grey one with dashes that takes 8 hours; below, a thick green one that takes 2 seconds](../images/en/looks-before-after.svg)

Write the number that changes on both ways, here the time. To make the old way disappear and the new one appear, see [Transitions](transitions.md).

## Glass

Use it for a cover or for the first picture of a page. The boxes are white with transparency and with two tones, over a large box with a strong gradient.

```oak
architecture right format 4
iconColor brand

color glass "#ffffff66"
color thin "#ffffff26"
color rim "#ffffffd9"
style node [fill: glass, fillTo: thin, stroke: rim, radius: 16, shadow: deep, textColor: "#ffffff"]
style .stage [fill: "#5b3df0", fillTo: "#0f7f90", fillAngle: 25, stroke: "#5b3df000", radius: 28, shadow: none]
style .hero [fill: "#ffffffe6", fillTo: "#ffffffb3", textColor: "#2a1c73"]
style shape [color: "#ffffff", weight: 2, headSize: 0.9]

stage "Voice notes" [w: 680, h: 250, z: -1, class: stage] @ 0,0
phone "Phone" [icon: mobile, stereotype: "you speak", w: 150] @ 40,105
voice "Assistant" [tech: ai, class: hero, w: 160] @ 260,105
notes "Notes" [icon: file, stereotype: "the text", w: 150] @ 490,55
tasks "Tasks" [icon: check, stereotype: "with a date", w: 150] @ 490,155

shape a1 arrow [from: phone, to: voice] @ 190,130 -> 260,130
shape a2 arrow [from: voice, to: notes, route: curved] @ 420,130 -> 490,80
shape a3 arrow [from: voice, to: tasks, route: curved] @ 420,130 -> 490,180
```

![Four glass boxes with white arrows over a large box that goes from violet to green blue](../images/en/looks-glass.svg)

- The connections go below all the boxes, so the large box would hide them. That is why the arrows here are [free arrows](shapes-and-comments.md#free-shapes), which go above.
- The boxes have a place written by hand, because the large one must be behind them.
- `textColor` is necessary: a box with transparency chooses its text for a white page, and here it is over violet.

## Tables by subject

Use it when a database has many tables and people ask “which part is this?”. Each subject has one colour, and only the top of the table takes it.

```oak
er right format 4

color people "#7a4fb0"
color sales "#2563a8"
color stock "#23805a"
style node [radius: 8, shadow: soft]
style .people [fill: people, stroke: people]
style .sales [fill: sales, stroke: sales]
style .stock [fill: stock, stroke: stock]
style edge [color: "#6b7785", weight: 1.6]

entity customer "Customer" [class: people]
  id int [pk]
  email text [uk]
entity orders "Order" [class: sales]
  id int [pk]
  customer_id int [fk]
  paid_at date
entity items "Item" [class: sales]
  order_id int [fk]
  product_id int [fk]
  units int
entity product "Product" [class: stock]
  id int [pk]
  name text

customer ||--o{ orders : places
orders ||--|{ items : has
product ||--o{ items : is in
```

![Four tables: the header of the customer is purple, those of the order and the item are blue, and the one of the product is green](../images/en/looks-tables.svg)

The same styles work in [class](types/class.md), where `fill` paints the name of the class.

## Put a look in a package

When a look is in three files, a change is made three times. A [package](packages.md) keeps it in one piece, with a name and a version. Three steps:

1. Write `package owner/name 1` and put the lines `color` and `style` under it, with two spaces more.
2. For the insides, change the hex colours for names of the palette, and say with `palette` the tone of each one on a light page and on a dark one.
3. Copy that block to the other files, or save it as a [`.oakpack`](packages.md#the-oakpack-file).

This is Corporate after the three steps, on a smaller diagram. The lines of the boxes and their classes did not change:

```oak
architecture right format 4
iconColor brand

package acme/sober 1 [title: "Sober look", author: "Acme", license: "CC0-1.0"]
  palette gray "#ffffff" "#1b2531"
  palette blue "#e8f1fc" "#17335f"
  palette amber "#f3f4f6" "#2a2d33"
  color line "#6b7785"
  color sky "#3b78c9"
  style node [fill: gray, stroke: line, radius: 8, shadow: soft]
  style .main [fill: sky, stroke: sky]
  style .data [fill: blue, stroke: sky]
  style .outside [fill: amber, line: dashed, shadow: none]
  style edge [color: line, weight: 1.6]
  style .key [color: sky, weight: 2.8]

shop "Web shop" [tech: react]
orders "Orders" [tech: nestjs, class: main]
bank "Bank" [icon: payment, stereotype: "outside", class: outside]
db "Orders DB" [tech: postgres, class: data]

shop -> orders -> bank [class: key]
orders -> db
```

![The corporate look on a light page: white and pale blue boxes with dark text](../images/en/looks-package-light.svg)

```oak theme=dark
architecture right format 4
iconColor brand

package acme/sober 1 [title: "Sober look", author: "Acme", license: "CC0-1.0"]
  palette gray "#ffffff" "#1b2531"
  palette blue "#e8f1fc" "#17335f"
  palette amber "#f3f4f6" "#2a2d33"
  color line "#6b7785"
  color sky "#3b78c9"
  style node [fill: gray, stroke: line, radius: 8, shadow: soft]
  style .main [fill: sky, stroke: sky]
  style .data [fill: blue, stroke: sky]
  style .outside [fill: amber, line: dashed, shadow: none]
  style edge [color: line, weight: 1.6]
  style .key [color: sky, weight: 2.8]

shop "Web shop" [tech: react]
orders "Orders" [tech: nestjs, class: main]
bank "Bank" [icon: payment, stereotype: "outside", class: outside]
db "Orders DB" [tech: postgres, class: data]

shop -> orders -> bank [class: key]
orders -> db
```

![The same look on a dark page: dark blue boxes with white text](../images/en/looks-package-dark.svg)

- The six names of the palette are only names: here `gray` is the paper of a box and `amber` is what is outside. Choose the ones that you do not use for another thing.
- `textColor` went away. Each box chooses its text, because its inside is now one colour by day and another one by night.
- The arrows and the borders have one `color` with [a middle tone](styles.md#colours-for-light-and-dark), which is seen on both.
