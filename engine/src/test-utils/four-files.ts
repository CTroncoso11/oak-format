const ICON = `icon logo "<svg viewBox='0 0 8 8'><path d='M0 0h8v8z'/></svg>"`;

const PACKAGE = `package acme/brand 2 [title: "Acme", license: MIT]
  palette teal "#0b4f59" "#7fd1de"
  color ink "#c33c00"
  style .critical [stroke: ink, weight: 3]
  style .worse [class: critical, opacity: 0.8]
  value build "42"
  template backend [tech: nestjs, class: critical]
  transition fall 400ms
    at 0% [y: -20, blur: 4]
  effect flash target
    play bounce on target [times: 2]
    set target [opacity: 0.5, glow: 8]
      show target [with: fall]
  motion bounce 600ms [burst: 12, burstColor: ink, burstFigure: star, ripple: 3, shine]
    at 50% [scale: 1.1]
  packet parcel "Parcel"
  ${ICON}
`;

/** Whole files of format 4, with all its words, for the tests that go through every place of a text. */
export const FOUR_TEXTS: readonly [name: string, text: string][] = [
  [
    'four-architecture',
    `architecture right format 4
title "Shop {{version}}"
value version "2.1"
template service [as: backend, w: 200]
transition drop 500ms
  at 0% [y: -60, opacity: 0]
effect alert target
  set target [stroke: red]
  camera target [zoom: 1.5]
style .soft [class: brand.critical, opacity: 0.5]
motion beat 600ms
  at 50% [scale: 1.1]
packet order "Order"
${PACKAGE}zone core "Core"
  api "API {{build}}" [as: service, class: soft]
  db "DB" [as: brand.backend, icon: brand.logo]
web "Web" [icon: own:logo, fill: brand.ink]
web -> api -> db : reads {{version}} [weight: thick, carry: brand.parcel]
animate scene
  step api : "Hello {{version}}"
    run alert on api [delay: 200ms]
    run brand.flash on db
    show web [with: drop]
    hide db [with: brand.fall]
    play brand.bounce on web
    send parcel web -> api
`,
  ],
  ['four-flow', 'flow right format 4\ntemplate step [w: 200, fill: teal]\neffect alert target\n  show target\nstart a "A"\ndecision b "B" [as: step]\nlane l "L"\n  c "C"\na -> b -> c -> a : go\non tap a\n  run alert on b\n'],
  ['four-state', `state right format 4\n${PACKAGE}template calm [w: 160]\nstate a "A" [as: calm]\nstate b "B" [as: backend]\na -> b -> a : back\n`],
  ['four-class', 'class down format 4\ntemplate base [w: 200]\nclass A [as: base]\n  id: int\nclass B\nclass C\nA --|> B --|> C\nA "1" --> "*" C : has\n'],
  ['four-er', 'er right format 4\ntemplate base [w: 200]\nentity a "A" [as: base]\n  id int [pk]\nentity b "B"\n  a_id int [fk]\nentity c "C"\na ||--o{ b ||--o{ c : has\n'],
  ['four-sequence', 'sequence format 4\nvalue who "User"\ntemplate person [icon: user]\nactor u "{{who}}" [as: person]\nservice s "S"\nu -> s : hi {{who}}\nloop "{{who}}"\n  s --> u : bye\nend\n'],
  ['four-mindmap', 'mindmap format 4\nvalue plan "Plan"\nroot "{{plan}}"\n  "One"\n    "Two"\n'],
  ['four-pages', `pages "Many" [format: 4]\n${PACKAGE}template shared [w: 200]\nvalue version "2"\npage one "One"\n  flow right\n  template mine [as: shared, h: 80]\n  a "A {{version}}" [as: mine]\n  b "B"\n  a -> b -> a\npage two "Two"\n  sequence\n  participant p "P" [as: brand.backend]\n`],
];
