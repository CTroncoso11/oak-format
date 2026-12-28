# Effects, transitions and burst

Format 4 lets you name a movement of your own and use it in many steps. It also adds parts to the sparks of an animation: a colour, a figure, rings, a band of light, blur and glow.

- [Effects](#effects)
- [Transitions](#transitions)
- [Burst and its new parts](#burst-and-its-new-parts)

## Effects

```oak
architecture right format 4

motion alarm 600ms [burst: 8, burstColor: red, burstFigure: star, ripple: 2]
  at 0% [scale: 1]
  at 40% [scale: 1.08]
  at 100% [scale: 1]

effect alert target
  play alarm on target [times: 2]
    set target [stroke: red, glow: 8]

api "API"
db "Orders"
api -> db : SQL

animate scene
  step : "The call fails and the target glows"
    run alert on db [delay: 200ms]
```

![An API and a database; the database plays the alert effect with a red border and a glow](../images/en/effects-effects.svg)

An `effect name target` holds actions that stand for the piece. Write `target` where the piece goes, and use the effect in a step with `run name on piece`. The words `delay` and `then` work as in other actions. `then` starts when the last action of the effect ends, and `delay` moves all of the effect.

An effect can hold any action that points to `target` or to nothing, but not `run`: an effect cannot run another one, and its actions can only point to `target`. The limit of 200 actions counts after the effects are opened. More in [scenes](scenes.md#the-actions-of-a-step).

## Transitions

```oak animated
architecture right format 4

transition drop 520ms
  at 0% [y: -60, opacity: 0, blur: 4]
  at 100% [y: 0, opacity: 1, blur: 0]

transition calm 420ms
  at 0% [opacity: 0]

entry "Entry" [tech: lb]
v1 "Version 1" [tech: docker]
v2 "Version 2" [tech: docker]
entry -> v1
entry -> v2

animate scene
  step : "Version 2 appears"
    show v2 [with: calm]
    hide v1 [with: drop]
```

![An entry with two versions; version 2 appears with the calm transition and version 1 leaves with the drop transition](../images/en/effects-transitions.svg)

A `transition name time` has the points of an entrance, the same way as a motion. Use it in `show` and `hide` with `[with: name]`. `show` plays it forwards; `hide` plays it backwards. Its time is the one in the transition unless the action writes `over`.

The final state after the step is the same as with `fade`. With less motion asked, nothing moves and the final state is shown. The transitions of a file stay with the drawing, so a pages file can use them too.

## Burst and its new parts

```oak animated
architecture right format 4

motion spark 900ms [burst: 16, burstColor: amber, burstFigure: star, ripple: 3, shine]
  at 0% [scale: 1, blur: 2, glow: 0]
  at 50% [scale: 1.12, glow: 18]
  at 100% [scale: 1, blur: 0, glow: 0]

api "API" [tech: nestjs]
db "Orders" [tech: postgres]
api -> db : saves

animate scene
  step : "A star burst and a glow"
    play spark on api
    set db [blur: 3, glow: 6, over: 300ms]
```

![An API with a burst of amber stars, rings and a band of light, and a database with blur and glow](../images/en/effects-burst.svg)

The sparks of a motion already have `burst`. Format 4 adds:

| Field | Values | What it is |
|---|---|---|
| `burst` | 4 to 40 | how many sparks |
| `burstColor` | a colour of the palette, a name of a colour or `"#rrggbb"` | the colour of the sparks |
| `burstFigure` | `drop`, `circle`, `square`, `star`, `heart` | the figure of each spark |
| `ripple` | 1 to 5 | rings that grow around the piece |
| `shine` | `on` or `off` | a band of light across the piece |

Points of a motion and `set` also take `blur` (0 to 12) and `glow` (0 to 24). At most 20 pieces blur or shine at the same time; the rest give a notice and stay still. With less motion asked, nothing moves and the final state is shown. More in [scenes](scenes.md#your-own-animations).
