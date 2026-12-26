export const FLOW = `flow right
title "Orders"
take "Take the order"
pay "Charge the card"
take -> pay : next
`;

export const ARCHITECTURE = `architecture right
title "Online shop"
lead "How an order moves."
zone z "Shop"
  a "Orders" [tech: postgres]
  b "Paid" [status: prop]
c "Bank" [variant: ext]
a -> b : saves
b -> c : charges [async]
`;

export const PAGES = `pages "Shop"

page first "First"
  flow right
  a "One"

page second "Second"
  chart bar
  categories A, B
  series Done 1, 2
`;

export const FILE_PAGE = `pages "Shop"

page first "First"
  flow right
  a "One"

page other "Other" [file: "https://example.com/other.oak"]
`;

const withShapes = (text: string): string => `${text}
shape s1 rect "Look" [shadow: deep, rotate: 45] @ 0,200
shape s2 arrow [motion: glow, speed: slow] @ 0,300 -> 90,300
`;

/** Every type whose pieces take a shadow and a turn and whose connections move, with a free shape and a free arrow. */
export const EFFECTS: readonly (readonly [type: string, text: string])[] = [
  ['flow', withShapes('flow right\na "A" [shadow: hard, rotate: -30.5]\nb "B"\na -> b [motion: dot, speed: fast]')],
  ['architecture', withShapes('architecture right\na "A" [shadow: hard, rotate: -30.5]\nb "B"\na -> b [motion: dot, speed: fast]')],
  ['state', withShapes('state right\nstate a "A" [shadow: hard, rotate: -30.5]\nstate b "B"\na -> b [motion: dot, speed: fast]')],
  ['er', withShapes('er right\nentity a [shadow: hard, rotate: -30.5]\n  id uuid [pk]\nentity b\n  id uuid [pk]\na ||--o{ b [motion: dot, speed: fast]')],
  ['class', withShapes('class right\nclass A [shadow: hard, rotate: -30.5]\nclass B\nA --> B [motion: dot, speed: fast]')],
];

export const STEPS = `${FLOW}
animate build
  step take : "The order arrives" hold 2s
  step take -> pay : "The bank answers"
`;

/** A story with a packet, an own animation and an own icon. */
export const SCENE = `flow right format 2
packet order "Order" [icon: own:box]
motion beat 200ms
  at 0% [scale: 1]
  at 100% [scale: 1.1]
icon box "<svg viewBox='0 0 8 8'><path d='M1 1h6v6h-6z'/></svg>"
take "Take the order"
pay "Charge the card"
take -> pay : next
animate scene 1200ms once
  step : "The order arrives"
    send order take -> pay [over: 300ms]
      play beat on pay
      set take -> pay [color: green, weight: 4]
`;

/** Texts that try to run a script or to load something from another place. */
export const HOSTILE: readonly (readonly [name: string, text: string])[] = [
  ['script in a label', 'flow right\na "<script>alert(1)</script>"\nb "</text></svg><img src=x onerror=alert(1)>"\na -> b : "<svg onload=alert(1)>"'],
  ['quotes in a label', 'flow right\na "\\" onmouseover=\\"alert(1)"\nb "\' onload=\'alert(1)"\na -> b'],
  ['script in the title', 'flow right\ntitle "<img src=x onerror=alert(1)>"\nlead "</div><script>alert(1)</script>"\nkicker "<iframe src=javascript:alert(1)>"\na "A"'],
  ['script in a sequence', 'sequence\nactor c "<script>alert(1)</script>"\nservice d "<foreignObject><body onload=alert(1)>"\nc -> d : "<a href=javascript:alert(1)>x</a>"\nnote over c, d : "<style>@import url(//example.com)</style>"'],
  ['script in a table', 'er right\nentity t "<script>alert(1)</script>"\n  id "x\\" onload=\\"alert(1)" [pk, note: "<img src=//example.com/x>"]'],
  ['script in a class', 'class down\nclass A "<script>alert(1)</script>"\n  +run(): <img src=x onerror=alert(1)>'],
  ['script in a mind map', 'mindmap\nroot "<script>alert(1)</script>"\n  "<image href=//example.com/x.png>"'],
  ['script in a gantt', 'gantt\nsection "<script>alert(1)</script>"\n  a "<img src=x onerror=alert(1)>" [start: 2027-01-04, duration: 1w, owner: "<b onclick=alert(1)>", label: "]]><script>"]'],
  ['script in a chart', 'chart pie\nunit "<script>"\ncategories "<script>alert(1)</script>", "b"\nseries "<img src=x onerror=alert(1)>" 1, 2'],
  ['script in a wireframe', 'wireframe\nscreen "<script>alert(1)</script>"\n  link "javascript:alert(1)"\n  input "\\" onfocus=\\"alert(1)" [value: "<img src=//example.com>"]'],
  ['script in a git graph', 'gitgraph\ncommit "<script>alert(1)</script>" [tag: "<img src=x onerror=alert(1)>"]'],
  ['script in a state', 'state down\nstate a "<script>alert(1)</script>" [entry: "<img src=x onerror=alert(1)>", note: "</foreignObject>"]'],
  ['shapes and comments', 'flow right\na "A"\nshape s1 rect "<script>alert(1)</script>" [width: 90, height: 40] @ 10,10\nshape s2 text "<img src=x onerror=alert(1)>" @ 10,90\ncomment c1 "<script>alert(1)</script>" [on: a, by: "<b>"] @ 5,5'],
  ['animation labels', 'flow right\na "A"\nb "B"\na -> b\nanimate walkthrough 4s loop\n  step a -> b : "</style><script>alert(1)</script>"'],
  ['remote colour', 'flow right\na "A" [fill: "url(//example.com/x)"]'],
  ['colour with a style', 'flow right\na "A" [fill: "#fff;background:url(//example.com/x)"]\nb "B"\na -> b [color: "red;}</style><script>alert(1)</script>"]'],
  ['remote icon', 'flow right\na "A" [icon: "https://example.com/x.svg"]\nb "B" [icon: "si:../../x"]\nc "C" [icon: "cloud:x\\"/><script>alert(1)</script>"]'],
  ['hostile ids', 'flow right\n"a\\"><script>alert(1)</script>" "A"\n"x);}</style>" "B"'],
  ['hostile theme field', 'flow right\nset theme: "\\"><script>alert(1)</script>"\nset style: "url(//example.com)"\nset __proto__: "x"\na "A"'],
  ['control characters', 'flow right\na "bad\\u0000\\u0008\\ufffe\\ud800 end"'],
];

/** What a person can do in a file with format 3: touch, open a body, choose a scenario and move the moment. */
export const TOUCH = `architecture right format 3
packet order "Order"
api "Orders API"
base "Database"
api -> base
on tap api [hint: hand]
  set api [fill: green, over: 100ms]
on tap base
  set base [fill: green, over: 100ms]
`;

export const SCENARIOS = `architecture right format 3
packet post "POST"
packet ok "201"
packet bad "500"
client "Client"
api "API"
client -> api
scenario good "It works" [expect: 201]
  data stock: 3
  step "Buy" hold 100ms
    send post client -> api [over: 60ms]
      send ok api -> client [over: 60ms]
scenario fails "It fails" [expect: 201]
  step "Buy" hold 100ms
    send post client -> api [over: 60ms]
      send bad api -> client [over: 60ms]
`.replaceAll('step "Buy"', 'step : "Buy"');

export const HEAT = `architecture right format 3
dataset day "A day"
  columns id number, service text, hour number, latency number
  row 1, api, 9, 111
  row 2, api, 13, 222
api "API"
web "Web"
web -> api
heat latency [data: day, on: service, time: hour, max: 900]
`;

/** The value that nobody can see before asking for it. */
export const SECRET = 'tok_9f2_private';

export const BODIES = `architecture right format 3
client "Client"
api "API"
  endpoint list GET /orders [status: 200, body: list]
client -> api : POST /orders [body: order]
body order json [type: "application/json", title: "New order"] """
{ "id": 7, "token": "${SECRET}", "lines": [{ "sku": "A1" }] }
"""
body list csv """
id,product,token
1,Shoes,${SECRET}
2,Shirt,${SECRET}
"""
`;
