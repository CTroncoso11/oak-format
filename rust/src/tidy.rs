//! The last look at the lines of a drawing: `Tidy` of engine/src/render/tidy.ts, where each part has its reasons written. Both give the
//! same lines, to the last digit: change them together, and `tidy-rust.test.ts` tells when they are not the same.
use crate::geometry::*;
use crate::search::{find, End, Room, Task, FRAME_ROOM};
use std::collections::HashMap;
use std::hash::{BuildHasherDefault, Hasher};
use std::rc::Rc;

const BEND: f64 = 50.0;
const PORT: f64 = 14.0;
const CORNER_ROOM: f64 = 14.0;
const OFF_MIDDLE: f64 = 1.1;
const ALONE: f64 = 8.0;
const OWN_ROOM: f64 = 10.0;
const LOOSE: f64 = 1.5;
const SHARED: f64 = 8.0;
const MICRO: f64 = 8.0;
const HUG: f64 = 7.0;
const INNER: f64 = 16.0;
const TEXT_ROOM: f64 = 2.5;
const TITLE_ROOM: f64 = 8.0;
const BESIDE: f64 = 12.0;
const NUDGES: [f64; 3] = [BESIDE, BESIDE / 2.0, 2.0 * BESIDE];
const AROUND: f64 = 240.0;
const ROUNDS: usize = 5;
const MOST_TRIES: u32 = 700;
const MOST_WAYS: usize = 4;
const MOST_MOVES: usize = 4;
const MOST_LOOKS: usize = 150_000;
const MOST_TWICE: usize = 60;
const MOST_WORK: u32 = 200_000;
const LITTLE_WORK: u32 = 30_000;
const MOST_PAIRS: usize = 1_000_000;
const SMALL: f64 = 120.0;
const CROSSING: f64 = 360.0;
const BESIDE_COST: f64 = 30.0;
const TIGHT_COST: f64 = 4.0;
const ALMOST: f64 = 4.0;
const CLEARANCE: f64 = 10.0;
const STUB: f64 = 18.0;
const SIDE_END: f64 = 6.0;
const FIGURE_END: f64 = 0.15;
const LABEL_GAP: f64 = 4.0;
const OUTSIDE: f64 = 3.0;
const EVEN: f64 = 0.05;
const HEAD_LONG: f64 = 13.0;
const HEAD_HALF: f64 = 5.5;
const ROUNDING: f64 = 2.0;
const BOX_REACH: f64 = HUG + ROUNDING;
const LINE_REACH: f64 = PORT + ROUNDING;
const TEXT_REACH: f64 = HEAD_LONG + ROUNDING;

pub type Side = usize;
const BOTTOM: Side = 3;
/// Left, right, top and bottom.
const NORMAL: [P; 4] = [P { x: -1.0, y: 0.0 }, P { x: 1.0, y: 0.0 }, P { x: 0.0, y: -1.0 }, P { x: 0.0, y: 1.0 }];
const fn level(side: Side) -> bool { side < 2 }

/// What is wrong with a line: over, mixed, crossings, small, its cost and its ends that are alone off the middle.
pub type Faults = [f64; 6];
fn price(f: &Faults) -> f64 { CROSSING * f[2] + SMALL * f[3] + f[4] }
/// Whether two lines go to a same box.
fn touches(a: &Edge, b: &Edge) -> bool { a.from == b.from || a.to == b.to || a.from == b.to || a.to == b.from }
fn less(a: &Faults, b: &Faults) -> bool {
    if a[0] != b[0] { return a[0] < b[0]; }
    if a[1] != b[1] { return a[1] < b[1]; }
    let alone = if a[2] == b[2] { SMALL * (a[5] - b[5]) } else { 0.0 };
    price(a) + alone < price(b) - 1e-6
}

pub struct Turn {
    /// The cosine and the sine of the turn back, which come from who asks: they are not the same in each machine.
    pub back: (f64, f64),
    pub outline: Option<Vec<Vec<P>>>,
    pub figure: Option<B>,
}
pub struct Node { pub body: B, pub room: B, pub centered: bool, pub turn: Option<Turn>, pub outline: Option<Turn> }
#[derive(Clone, Copy)]
pub struct Dock { pub side: Side, pub p: P, pub port: f64 }
#[derive(Clone, Copy, PartialEq)]
pub enum Style { Ortho, Curved, Straight }
pub struct Edge {
    pub from: usize, pub to: usize, pub fixed: bool, pub style: Style, pub side: f64, pub label_at: bool, pub clear: bool,
    pub exit_at: bool, pub enter_at: bool, pub size: Option<(f64, f64)>, pub docks: [Option<Dock>; 2],
}

/// The points of a line. Another way is another one, with another number.
pub struct Way { id: u32, pub p: Vec<P>, around: B }
impl Way {
    fn first(&self) -> P { self.p[0] }
    fn last(&self) -> P { self.p[self.p.len() - 1] }
}
#[derive(Clone)]
pub struct Line { e: usize, pub way: Rc<Way>, pub label: Option<B> }

/// Two small numbers in one: nothing needs a better mix.
#[derive(Default)]
struct Mix(u64);
impl Hasher for Mix {
    fn finish(&self) -> u64 { self.0 }
    fn write(&mut self, _: &[u8]) { unreachable!() }
    fn write_u64(&mut self, v: u64) { let h = v.wrapping_mul(0x9E37_79B9_7F4A_7C15); self.0 = h ^ (h >> 29); }
}

pub fn cost_of(p: &[P]) -> f64 { length(p) + BEND * 0f64.max(p.len() as f64 - 2.0) }
fn passes(p: &[P], b: &B) -> bool { p.windows(2).any(|r| run_inside(r[0], r[1], b)) }
fn hugs(points: &[P], b: &B) -> bool {
    points.windows(2).any(|r| {
        let (p, q) = (r[0], r[1]);
        if p.x != q.x && p.y != q.y { return false; }
        let (at, lo, hi, near, far, from, to) = if p.y == q.y { (p.y, p.x.min(q.x), p.x.max(q.x), b.y, b.bottom(), b.x, b.right()) } else { (p.x, p.y.min(q.y), p.y.max(q.y), b.x, b.right(), b.y, b.bottom()) };
        let gap = if at < near { near - at } else { at - far };
        hi.min(to) - lo.max(from) >= 2.0 * SHARED && gap >= -1.0 && gap < HUG
    })
}
fn gap_to(points: &[P], b: &B) -> f64 {
    let mut best = INF;
    for r in points.windows(2) {
        if run_inside(r[0], r[1], b) { return 0.0; }
        let run = around([r[0], r[1]]);
        best = best.min(hypot(0f64.max(run.x - b.x - b.w).max(b.x - run.x - run.w), 0f64.max(run.y - b.y - b.h).max(b.y - run.y - run.h)));
    }
    best
}
fn is_end(line: &[P], p: P) -> bool { [line[0], line[line.len() - 1]].iter().any(|e| apart(*e, p) < 0.01) }

/// Where two runs cross, when one is level, the other goes up and neither ends near there: most of them, without the whole calculation.
fn plain_cross(a: P, b: P, c: P, d: P) -> Option<P> {
    let between = |v: f64, p: f64, q: f64| v - p.min(q) > 0.1 && p.max(q) - v > 0.1;
    if a.y == b.y && c.x == d.x { return (between(c.x, a.x, b.x) && between(a.y, c.y, d.y)).then_some(P { x: c.x, y: a.y }); }
    if a.x == b.x && c.y == d.y { return (between(a.x, c.x, d.x) && between(c.y, a.y, b.y)).then_some(P { x: a.x, y: c.y }); }
    None
}

fn meetings(one: &Way, two: &Way, together: bool) -> (f64, f64) {
    if !one.around.grown(2.0).overlaps(&two.around.grown(2.0)) { return (0.0, 0.0); }
    let (mut crossings, mut along) = (0.0, 0.0);
    let mut seen: Vec<P> = Vec::new();
    for r in one.p.windows(2) {
        let (a, b) = (r[0], r[1]);
        if !around([a, b]).grown(4.0).overlaps(&two.around.grown(1.0)) { continue; }
        for s in two.p.windows(2) {
            let (c, d) = (s[0], s[1]);
            if a.x.min(b.x) - c.x.max(d.x) >= 4.0 || c.x.min(d.x) - a.x.max(b.x) >= 4.0 || a.y.min(b.y) - c.y.max(d.y) >= 4.0 || c.y.min(d.y) - a.y.max(b.y) >= 4.0 { continue; }
            let at = match plain_cross(a, b, c, d).map_or_else(|| segments(a, b, c, d), Meeting::Cross) {
                Meeting::Along(long) => { along += long; continue; }
                Meeting::Cross(at) => at,
                Meeting::Touch(at) if !together && !is_end(&one.p, at) && !is_end(&two.p, at) => at,
                Meeting::Parallel => {
                    let (r1, r2) = (around([a, b]), around([c, d]));
                    let flat = r1.h < 1e-6 && r2.h < 1e-6;
                    let common = if flat { r1.right().min(r2.right()) - r1.x.max(r2.x) } else { r1.bottom().min(r2.bottom()) - r1.y.max(r2.y) };
                    let gap = if flat { (r1.y - r2.y).abs() } else { (r1.x - r2.x).abs() };
                    if common >= INNER && gap < 4.0 && (flat || (r1.w < 1e-6 && r2.w < 1e-6)) { along += common; }
                    continue;
                }
                _ => continue,
            };
            if !seen.iter().any(|p| apart(*p, at) < 0.01) { seen.push(at); crossings += 1.0; }
        }
    }
    (crossings, if along >= SHARED - 1e-6 { 1.0 } else { 0.0 })
}

fn shorter(a: &[P], b: &[P]) -> bool { (a.len() < b.len() && length(a) <= 1.05 * length(b)) || (a.len() <= b.len() && length(a) <= 0.6 * length(b)) }
fn way_out(points: &[P], start: bool) -> Side {
    let (p, next) = if start { (points[0], points[1]) } else { (points[points.len() - 1], points[points.len() - 2]) };
    if (next.x - p.x).abs() > (next.y - p.y).abs() { if next.x > p.x { 1 } else { 0 } } else if next.y > p.y { 3 } else { 2 }
}
fn on_head(points: &[P], side: f64, ink: &B) -> bool {
    let (tip, before) = (points[points.len() - 1], points[points.len() - 2]);
    let mut long = hypot(tip.x - before.x, tip.y - before.y);
    if long == 0.0 { long = 1.0; }
    let back = P { x: tip.x - ((tip.x - before.x) / long) * HEAD_LONG, y: tip.y - ((tip.y - before.y) / long) * HEAD_LONG };
    let half = HEAD_HALF + side;
    let run = around([tip, back]);
    ink.overlaps(&if tip.x == back.x { B { x: run.x - half, w: 2.0 * half, ..run } } else { B { y: run.y - half, h: run.h + 2.0 * half, ..run } })
}
fn shares(one: &Edge, two: &Edge) -> bool { one.docks.iter().flatten().any(|a| two.docks.iter().flatten().any(|b| a.port == b.port)) }
fn port_rooms<'a>(line: &'a Edge, other: &'a Edge) -> impl Iterator<Item = B> + 'a {
    other.docks.iter().flatten().filter(|d| !line.docks.iter().flatten().any(|own| own.port == d.port)).map(|d| {
        around([d.p, P { x: d.p.x + NORMAL[d.side].x * HEAD_LONG, y: d.p.y + NORMAL[d.side].y * HEAD_LONG }]).grown(HEAD_HALF)
    })
}
fn runs_on(points: &[P], b: &B) -> bool {
    points.windows(2).any(|r| {
        let (p, q) = (r[0], r[1]);
        let flat = (p.y - q.y).abs() < 1e-6;
        let (at, lo, hi, sides, from, to) = if flat { (p.y, p.x.min(q.x), p.x.max(q.x), [b.y, b.bottom()], b.x, b.right()) } else { (p.x, p.y.min(q.y), p.y.max(q.y), [b.x, b.right()], b.y, b.bottom()) };
        (flat || (p.x - q.x).abs() < 1e-6) && hi.min(to) - lo.max(from) >= SHARED && sides.iter().any(|s| (s - at).abs() < FRAME_ROOM)
    })
}

/* ---------- The ends on a turned body: turn.ts ---------- */

fn target_of(b: &B, turn: Option<&Turn>) -> B {
    match turn.and_then(|t| t.figure) { Some(f) => B { x: b.x + f.x * b.w, y: b.y + f.y * b.h, w: f.w * b.w, h: f.h * b.h }, None => *b }
}
fn turned(v: P, (cos, sin): (f64, f64)) -> P { P { x: v.x * cos - v.y * sin, y: v.x * sin + v.y * cos } }
fn rotated(p: P, c: P, turn: (f64, f64)) -> P { let v = turned(P { x: p.x - c.x, y: p.y - c.y }, turn); P { x: c.x + v.x, y: c.y + v.y } }
fn slab(from: f64, dir: f64, low: f64, high: f64) -> Option<(f64, f64)> {
    if dir.abs() < 1e-9 { return (from >= low - 1e-9 && from <= high + 1e-9).then_some((-INF, INF)); }
    let (a, b) = ((low - from) / dir, (high - from) / dir);
    Some(if a < b { (a, b) } else { (b, a) })
}
fn ray_hit(origin: P, way: P, b: &B, turn: &Turn) -> Option<P> {
    if norm(way) < 1e-9 { return None; }
    let (from, dir) = (rotated(origin, b.center(), turn.back), turned(way, turn.back));
    let (across, down) = (slab(from.x, dir.x, b.x, b.right())?, slab(from.y, dir.y, b.y, b.bottom())?);
    let (enter, leave) = (across.0.max(down.0), across.1.min(down.1));
    if enter > leave + 1e-9 || leave < 0.0 { return None; }
    let t = if enter >= 0.0 { enter } else { leave };
    Some(P { x: origin.x + t * way.x, y: origin.y + t * way.y })
}
fn body_hit(origin: P, dir: P, b: &B, turn: &Turn) -> Option<P> {
    let Some(outline) = &turn.outline else { return ray_hit(origin, dir, b, turn) };
    let c = b.center();
    let from = rotated(origin, c, turn.back);
    let way = sub(rotated(P { x: origin.x + dir.x, y: origin.y + dir.y }, c, turn.back), from);
    let mut best = INF;
    for line in outline {
        for r in line.windows(2) {
            let [p, q] = [r[0], r[1]].map(|p| P { x: b.x + p.x * b.w, y: b.y + p.y * b.h });
            let side = sub(q, p);
            let det = side.x * way.y - side.y * way.x;
            if det.abs() < 1e-6 { continue; }
            let gap = sub(p, from);
            let t = (side.x * gap.y - side.y * gap.x) / det;
            let u = (way.x * gap.y - way.y * gap.x) / det;
            if t >= 0.0 && u >= -1e-6 && u <= 1.0 + 1e-6 { best = best.min(t); }
        }
    }
    (best < INF).then_some(P { x: origin.x + best * dir.x, y: origin.y + best * dir.y })
}
fn land_start(points: Vec<P>, b: &B, turn: &Turn) -> Vec<P> {
    let (p, next) = (points[0], points[1]);
    let back = sub(p, next);
    let long = norm(back);
    if long == 0.0 { return points; }
    let dir = P { x: back.x / long, y: back.y / long };
    let start = P { x: p.x - dir.x * OUTSIDE, y: p.y - dir.y * OUTSIDE };
    let hit = body_hit(start, dir, b, turn).or_else(|| body_hit(p, sub(target_of(b, Some(turn)).center(), p), b, turn)).or_else(|| ray_hit(start, dir, b, turn));
    let tenth = |v: f64| round(v * 10.0) / 10.0;
    let hit = hit.map_or(p, |h| P { x: tenth(h.x), y: tenth(h.y) });
    let on = sub(hit, next);
    let mut out = points;
    if (on.x * back.y - on.y * back.x).abs() <= EVEN * long { out[0] = hit; } else { out.insert(0, hit); }
    out
}
fn land_ends(points: Vec<P>, from: (&B, Option<&Turn>), to: (&B, Option<&Turn>)) -> Vec<P> {
    let mut out = points;
    if let Some(turn) = from.1 { out = land_start(out, from.0, turn); }
    if let Some(turn) = to.1 { out.reverse(); out = land_start(out, to.0, turn); out.reverse(); }
    out
}

/* ---------- The places of a text: labelSpots of route.ts ---------- */

fn along(points: &[P], share: f64) -> P {
    let mut left = length(points) * share;
    for r in points.windows(2) {
        let (a, b) = (r[0], r[1]);
        let long = apart(b, a);
        if long >= left && long > 0.0 { return P { x: a.x + ((b.x - a.x) * left) / long, y: a.y + ((b.y - a.y) * left) / long }; }
        left -= long;
    }
    points[points.len() - 1]
}
fn taken_beside(line: &[P], at: P, vertical: bool, half: f64) -> (f64, f64) {
    let of = |p: P| if vertical { (p.y, p.x) } else { (p.x, p.y) };
    let at = of(at);
    let (mut before, mut after) = (0f64, 0f64);
    for r in line.windows(2) {
        let (p, q) = (of(r[0]), of(r[1]));
        let (from, to) = ((at.0 - half).max(p.0.min(q.0)), (at.0 + half).min(p.0.max(q.0)));
        if from > to { continue; }
        let span = q.0 - p.0;
        let found = if span == 0.0 { [p.1, q.1] } else { [from, to].map(|v| p.1 + ((q.1 - p.1) * (v - p.0)) / span) };
        for v in found { before = before.max(-(v - at.1)); after = after.max(v - at.1); }
    }
    (before, after)
}
/// Gives each place to `visit`, until it says that one is enough.
fn label_spots(points: &[P], (w, h): (f64, f64), style: Style, clear: bool, mut visit: impl FnMut(P) -> bool) {
    let mut runs: Vec<(P, P)> = if style == Style::Curved { vec![(along(points, 0.4), along(points, 0.6))] } else { points.windows(2).map(|r| (r[0], r[1])).collect() };
    let long = |(a, b): &(P, P)| (b.x - a.x).abs() + (b.y - a.y).abs();
    runs.sort_by(|x, y| long(y).total_cmp(&long(x)));
    for ring in 0..4 {
        for &(a, b) in &runs {
            for share in [0.5, 0.3, 0.7] {
                let at = mix(a, b, share);
                let (vertical, before, after) = if clear {
                    let own = [a, b];
                    let line = if style == Style::Curved { points } else { &own };
                    let (beside, over) = (taken_beside(line, at, true, h / 2.0), taken_beside(line, at, false, w / 2.0));
                    if beside.0 + beside.1 < over.0 + over.1 { (true, beside.0, beside.1) } else { (false, over.0, over.1) }
                } else { ((b.x - a.x).abs() < (b.y - a.y).abs(), 0.0, 0.0) };
                let step = ring as f64 * (if vertical { w } else { h } + LABEL_GAP);
                let spots = if vertical {
                    [P { x: at.x + LABEL_GAP + after + step, y: at.y - h / 2.0 }, P { x: at.x - LABEL_GAP - before - w - step, y: at.y - h / 2.0 }]
                } else {
                    [P { x: at.x - w / 2.0, y: at.y - h - LABEL_GAP - before - step }, P { x: at.x - w / 2.0, y: at.y + LABEL_GAP + after + step }]
                };
                for spot in spots { if visit(spot) { return; } }
            }
        }
    }
}

pub struct Tidy {
    pub nodes: Vec<Node>,
    pub edges: Vec<Edge>,
    pub frames: Vec<B>,
    pub titles: Vec<B>,
    lines: Vec<Line>,
    /// The lines that are alone on a side go to its middle in the end.
    centering: bool,
    /// The faults of each line of the drawing as it is now, until one changes.
    known: Vec<Option<Faults>>,
    pairs: HashMap<u64, (f64, f64), BuildHasherDefault<Mix>>,
    ways: u32,
    tries: u32,
    looks: usize,
    work: u32,
    room: Room,
}

impl Tidy {
    pub fn new(nodes: Vec<Node>, edges: Vec<Edge>, frames: Vec<B>, titles: Vec<B>, laid: Vec<(Vec<P>, Option<B>)>, room: Room) -> Tidy {
        let mut tidy = Tidy { nodes, edges, frames, titles, lines: Vec::new(), centering: false, known: vec![None; laid.len()], pairs: HashMap::default(), ways: 0, tries: 0, looks: 0, work: 0, room };
        for (e, (p, label)) in laid.into_iter().enumerate() { let way = tidy.way(p); tidy.lines.push(Line { e, way, label }); }
        tidy
    }
    pub fn into_room(self) -> Room { self.room }

    fn way(&mut self, p: Vec<P>) -> Rc<Way> { self.ways += 1; Rc::new(Way { id: self.ways, around: around(p.iter().copied()), p }) }
    fn node(&self, n: usize) -> Option<&Node> { self.nodes.get(n) }
    fn is_spent(&self) -> bool { self.tries >= MOST_TRIES || self.work >= MOST_WORK }
    /// Puts a line in the drawing. What is known of the others is good yet, when they are far from it and go to other boxes.
    fn place(&mut self, line: Line) {
        let e = line.e;
        let before = std::mem::replace(&mut self.lines[e], line);
        for other in self.reached(&before, &self.lines[e]) { self.known[other] = None; }
        self.known[e] = None;
    }
    /// The other lines whose faults can change when one takes the place of another.
    fn reached(&self, before: &Line, next: &Line) -> Vec<usize> {
        let rooms = [before, next].map(|l| around(l.way.p.iter().copied().chain(l.label.iter().flat_map(B::corners))).grown(2.0 * HEAD_LONG + TEXT_REACH));
        let edge = &self.edges[next.e];
        self.lines.iter().filter(|l| {
            let e = &self.edges[l.e];
            l.e != next.e && (touches(e, edge) || rooms.iter().any(|r| r.overlaps(&l.way.around) || l.label.is_some_and(|b| r.overlaps(&b))))
        }).map(|l| l.e).collect()
    }

    fn met(&mut self, one: &Rc<Way>, two: &Rc<Way>, together: bool) -> (f64, f64) {
        if together { return meetings(one, two, true); }
        // They only save time, and a tangle of hundreds of lines would keep millions.
        if self.pairs.len() >= MOST_PAIRS { self.pairs.clear(); }
        *self.pairs.entry((one.id as u64) << 32 | two.id as u64).or_insert_with(|| meetings(one, two, false))
    }

    /// The line with its ends on the pieces, when a piece is not as wide as its box where they come.
    fn landed(&self, edge: &Edge, points: Vec<P>) -> Vec<P> {
        let (Some(a), Some(b)) = (self.node(edge.from), self.node(edge.to)) else { return points };
        let from = if a.turn.is_some() || edge.exit_at { None } else { a.outline.as_ref() };
        let to = if b.turn.is_some() || edge.enter_at { None } else { b.outline.as_ref() };
        if from.is_none() && to.is_none() { return points; }
        let next = land_ends(points.clone(), (&a.body, from), (&b.body, to));
        if apart(points[0], next[0]) > LOOSE || apart(points[points.len() - 1], next[next.len() - 1]) > LOOSE { next } else { points }
    }

    fn text_faults(&self, e: usize, points: &[P], label: &B) -> [f64; 3] {
        let edge = &self.edges[e];
        let ink = label.inner(2.0, 2.0);
        let [mut over, mut mixed, mut small] = [0.0; 3];
        for n in &self.nodes { if ink.overlaps(&n.room) { over += 1.0; } }
        for t in &self.titles { if ink.overlaps(t) { over += 1.0; } }
        for f in &self.frames { if ink.overlaps(f) && !(ink.x >= f.x && ink.y >= f.y && ink.right() <= f.right() && ink.bottom() <= f.bottom()) { small += 1.0; } }
        let own = gap_to(points, label);
        if own == 0.0 && edge.style != Style::Curved && passes(points, &ink) { mixed += 1.0; }
        if on_head(points, edge.side, &ink) { mixed += 1.0; }
        for other in &self.lines {
            if other.e == e { continue; }
            let text = self.text_by(label, own, other);
            over += text[0];
            mixed += text[1];
            small += text[2];
        }
        [over, mixed, small]
    }

    /// What is wrong with a text at `own` of its line because of another line.
    fn text_by(&self, label: &B, own: f64, other: &Line) -> [f64; 3] {
        let ink = label.inner(2.0, 2.0);
        let over = other.label.is_some_and(|l| ink.overlaps(&l.inner(1.0, 1.0))) as i32 as f64;
        let side = self.edges[other.e].side;
        if !label.grown((TEXT_REACH + side).max(own - 1.0 + ROUNDING).max(SHARED + ROUNDING)).overlaps(&other.way.around) { return [over, 0.0, 0.0]; }
        if passes(&other.way.p, &label.grown(TEXT_ROOM).grown(side)) || on_head(&other.way.p, side, &ink) { return [over, 1.0, 0.0]; }
        let gap = gap_to(&other.way.p, label);
        [over, 0.0, (gap < own - 1.0 || (gap <= SHARED && (gap - own).abs() <= 1.0)) as i32 as f64]
    }

    /// What is wrong with a line because of another one that goes to other boxes, without the crossings.
    fn apart_faults(&mut self, line: &Line, own: f64, other: &Line) -> [f64; 3] {
        let side = self.edges[line.e].side;
        let [mut over, mut mixed, mut small] = [0.0; 3];
        if let Some(l) = &other.label { if line.way.around.grown(TEXT_REACH + side).overlaps(l) && passes(&line.way.p, &l.grown(TEXT_ROOM + side)) { mixed += 1.0; } }
        if line.way.around.grown(LINE_REACH + side + self.edges[other.e].side).overlaps(&other.way.around) { mixed += self.met(&line.way, &other.way, false).1; }
        if let Some(label) = &line.label {
            let text = self.text_by(label, own, other);
            over += text[0];
            mixed += text[1];
            small += text[2];
        }
        [over, mixed, small]
    }

    fn faults_now(&mut self, e: usize) -> Faults {
        if let Some(f) = self.known[e] { return f; }
        let line = self.lines[e].clone();
        let f = self.faults(&line);
        self.known[e] = Some(f);
        f
    }

    fn faults(&mut self, line: &Line) -> Faults {
        let points = &line.way.p;
        let room = line.way.around;
        let [mut over, mut mixed, mut crossings, mut small] = [0.0; 4];
        let edge = &self.edges[line.e];
        let (from, to, fixed, side) = (edge.from, edge.to, edge.fixed, edge.side);
        let near = room.grown(BOX_REACH);
        for (n, node) in self.nodes.iter().enumerate() {
            if !near.overlaps(&node.room) { continue; }
            let body = node.room.inner(1.0, 1.0);
            if passes(if n == from || n == to { &points[1..points.len() - 1] } else { points }, &body) { over += 1.0; } else if !fixed && hugs(points, &node.room) { small += 1.0; }
        }
        for t in &self.titles { if passes(points, t) { mixed += 1.0; } }
        for f in &self.frames { if runs_on(points, f) { small += 1.0; } }
        for o in 0..self.lines.len() {
            if o == line.e { continue; }
            let (edge, other) = (&self.edges[line.e], &self.edges[o]);
            let together = shares(edge, other);
            if !together && (other.docks[0].is_some() || other.docks[1].is_some()) { mixed += port_rooms(edge, other).filter(|b| passes(points, b)).count() as f64; }
            if let Some(l) = &self.lines[o].label { if room.grown(TEXT_REACH + side).overlaps(l) && passes(points, &l.grown(TEXT_ROOM + side)) { mixed += 1.0; } }
            if room.grown(LINE_REACH + side + other.side).overlaps(&self.lines[o].way.around) {
                let two = self.lines[o].way.clone();
                let met = self.met(&line.way, &two, together);
                crossings += met.0;
                if !together { mixed += met.1 + self.crowded(line, o); }
            }
        }
        if !fixed {
            let last = points.len() - 1;
            for i in 1..=last {
                let long = apart(points[i], points[i - 1]);
                if long < MICRO || (long < INNER && i > 1 && i < last) { small += 1.0; }
            }
        }
        if let Some(label) = &line.label {
            let text = self.text_faults(line.e, points, label);
            over += text[0];
            mixed += text[1];
            small += text[2];
        }
        [over, mixed, crossings, small, cost_of(points) + OFF_MIDDLE * self.off_middle(line), self.alone_off(line)]
    }

    /// How far an end is from the middle of its side, along it, when it can be there.
    fn off_side(&self, n: usize, side: Side, p: P) -> f64 {
        let Some(node) = self.node(n).filter(|n| n.turn.is_none()) else { return 0.0 };
        let c = node.room.center();
        if level(side) { c.y - p.y } else { c.x - p.x }
    }
    /// Whether a side of a box has the end of any other line.
    fn is_shared(&self, e: usize, n: usize, side: Side) -> bool {
        self.lines.iter().any(|l| {
            let edge = &self.edges[l.e];
            l.e != e && ((edge.from == n && way_out(&l.way.p, true) == side) || (edge.to == n && way_out(&l.way.p, false) == side))
        })
    }
    fn is_alone_off(&self, line: &Line, start: bool) -> bool {
        let edge = &self.edges[line.e];
        if edge.docks[if start { 0 } else { 1 }].is_some() || edge.from == edge.to { return false; }
        let (n, side) = (if start { edge.from } else { edge.to }, way_out(&line.way.p, start));
        self.off_side(n, side, if start { line.way.first() } else { line.way.last() }).abs() > ALONE && !self.is_shared(line.e, n, side)
    }

    fn alone_off(&self, line: &Line) -> f64 {
        if self.edges[line.e].fixed || !self.centering { 0.0 } else { [true, false].iter().filter(|start| self.is_alone_off(line, **start)).count() as f64 }
    }

    fn off_middle(&self, line: &Line) -> f64 {
        let edge = &self.edges[line.e];
        let at = |n: usize, p: P| self.node(n).map_or(0.0, |n| { let c = n.room.center(); (p.x - c.x).abs().min((p.y - c.y).abs()) });
        (if edge.docks[0].is_some() { 0.0 } else { at(edge.from, line.way.first()) }) + if edge.docks[1].is_some() { 0.0 } else { at(edge.to, line.way.last()) }
    }

    fn crowded(&self, one: &Line, o: usize) -> f64 {
        let (a, b, two) = (&self.edges[one.e], &self.edges[o], &self.lines[o]);
        if a.from != b.from && a.from != b.to && a.to != b.from && a.to != b.to { return 0.0; }
        let mut count = 0.0;
        for (node, start) in [(a.from, true), (a.to, false)] {
            let p = if start { one.way.first() } else { one.way.last() };
            for (other, begin) in [(b.from, true), (b.to, false)] {
                if node != other { continue; }
                let gap = apart(p, if begin { two.way.first() } else { two.way.last() });
                if gap >= PORT - 2.0 + a.side + b.side { continue; }
                let side = way_out(&one.way.p, start);
                if side == way_out(&two.way.p, begin) && gap < self.fair_gap(node, side) { count += 1.0; }
            }
        }
        count
    }

    fn fair_gap(&self, n: usize, side: Side) -> f64 {
        let Some(node) = self.node(n) else { return INF };
        let target = target_of(&node.body, node.turn.as_ref());
        let mut count = 0;
        for l in &self.lines {
            let e = &self.edges[l.e];
            count += (e.from == n && way_out(&l.way.p, true) == side) as i32 + (e.to == n && way_out(&l.way.p, false) == side) as i32;
        }
        ((if level(side) { target.h } else { target.w }) / count.max(1) as f64) * 0.7
    }

    fn label_for(&self, line: &Line) -> Option<B> {
        let edge = &self.edges[line.e];
        let Some((w, h)) = edge.size.filter(|_| !edge.label_at) else { return line.label };
        let mut best: Option<(B, Faults)> = None;
        let mut nth = 0.0;
        label_spots(&line.way.p, (w, h), edge.style, edge.clear, |spot| {
            let label = B { x: round(spot.x), y: round(spot.y), w, h };
            let [over, mixed, small] = self.text_faults(line.e, &line.way.p, &label);
            let faults = [over, mixed, 0.0, small, nth, 0.0];
            nth += 1.0;
            if best.as_ref().is_none_or(|b| less(&faults, &b.1)) { best = Some((label, faults)); }
            over + mixed + small == 0.0
        });
        best.map(|b| b.0)
    }

    fn slots(&self, e: usize, n: usize, side: Side, toward: P, had: Option<P>) -> Vec<P> {
        let node = &self.nodes[n];
        let figure = node.turn.as_ref().and_then(|t| t.figure);
        let (mut base, mut free) = (node.body, SIDE_END);
        if figure.is_some() && side != BOTTOM {
            let f = target_of(&node.body, node.turn.as_ref());
            if level(side) { base.y = f.y; base.h = f.h; free = f.h * FIGURE_END; } else { base.x = f.x; base.w = f.w; free = f.w * FIGURE_END; }
        }
        if node.turn.is_some() && figure.is_none() { base = node.room; }
        let c = base.center();
        let middle = match side { 0 => P { x: base.x, y: c.y }, 1 => P { x: base.right(), y: c.y }, 2 => P { x: c.x, y: base.y }, _ => P { x: c.x, y: base.bottom() } };
        let of = |p: P| if level(side) { p.y } else { p.x };
        let at = |v: f64| if level(side) { P { x: middle.x, y: v } } else { P { x: v, y: middle.y } };
        if node.centered {
            let off = (of(toward) - of(middle)).abs();
            return if off > 0.0 && off <= ALMOST { vec![at(of(toward)), middle] } else { vec![middle] };
        }
        let (low, long) = if level(side) { (base.y, base.h) } else { (base.x, base.w) };
        let free = free.max(CORNER_ROOM.min(long / 4.0));
        let (lo, hi) = (low + free, low + long - free);
        if lo >= hi { return vec![middle]; }
        let mut taken: Vec<f64> = Vec::new();
        for other in &self.lines {
            if other.e == e { continue; }
            let o = &self.edges[other.e];
            for (id, p) in [(o.from, other.way.first()), (o.to, other.way.last())] {
                if id == n && (if level(side) { p.x - middle.x } else { p.y - middle.y }).abs() < node.room.w.min(node.room.h) / 2.0 { taken.push(of(p)); }
            }
        }
        let wide = PORT + 2.0 * self.edges[e].side;
        let aim = hi.min(lo.max(of(toward)));
        let mut open: Vec<f64> = Vec::new();
        let places = had.map(of).into_iter().chain([of(middle), aim]).chain(taken.iter().flat_map(|t| [t - wide, t + wide])).chain([lo, hi]);
        for v in places.map(round) {
            if v >= lo - 0.5 && v <= hi + 0.5 && !open.contains(&v) && taken.iter().all(|t| (t - v).abs() >= wide - 0.5) { open.push(v); if open.len() == 3 { break; } }
        }
        if open.is_empty() {
            let mut marks: Vec<f64> = [lo].into_iter().chain(taken.iter().copied().filter(|t| *t > lo && *t < hi)).chain([hi]).collect();
            marks.sort_by(f64::total_cmp);
            let (mut from, mut to) = (lo, lo);
            for m in marks.windows(2) { if m[1] - m[0] > to - from { (from, to) = (m[0], m[1]); } }
            open.push(round((from + to) / 2.0));
        }
        open.into_iter().map(at).collect()
    }

    /// What is wrong with a line, with what its new way changes in the others.
    fn with_others(&mut self, before: &Line, next: &Line, own: Faults) -> Faults {
        let mut change = [0.0; 3];
        // For a line to other boxes only what it has with this one changes, and there is no need to look at all the rest again.
        let (near, far): (Vec<usize>, Vec<usize>) = self.reached(before, next).into_iter().partition(|e| touches(&self.edges[*e], &self.edges[next.e]));
        for e in far {
            let line = self.lines[e].clone();
            let own = line.label.map_or(0.0, |l| gap_to(&line.way.p, &l));
            let (old, new) = (self.apart_faults(&line, own, before), self.apart_faults(&line, own, next));
            for k in 0..3 { change[k] += new[k] - old[k]; }
        }
        for &e in &near { let f = self.faults_now(e); change[0] -= f[0]; change[1] -= f[1]; change[2] -= f[3]; }
        let had = std::mem::replace(&mut self.lines[next.e], next.clone());
        for &e in &near { let line = self.lines[e].clone(); let f = self.faults(&line); change[0] += f[0]; change[1] += f[1]; change[2] += f[3]; }
        self.lines[next.e] = had;
        [own[0] + change[0], own[1] + change[1], own[2], own[3] + change[2], own[4], own[5]]
    }

    /// Keeps in `best` the line by this way, when it leaves less wrong.
    fn judge(&mut self, line: &Line, points: Vec<P>, had: Option<B>, best: &mut (Line, Faults)) {
        let mut next = Line { e: line.e, way: self.way(points), label: None };
        // A text only adds faults: without a better way there is no need to look for its place.
        if !less(&self.faults(&next), &best.1) { return; }
        next.label = had;
        next.label = self.label_for(&next).or(had);
        let mut faults = self.faults(&next);
        if less(&faults, &best.1) { faults = self.with_others(line, &next, faults); }
        if less(&faults, &best.1) { *best = (next, faults); }
    }

    fn ends(&self, line: &Line, start: bool, towards: &[P]) -> Vec<(Side, P)> {
        let edge = &self.edges[line.e];
        if let Some(d) = edge.docks[if start { 0 } else { 1 }] { return vec![(d.side, d.p)]; }
        let (n, had) = if start { (edge.from, line.way.first()) } else { (edge.to, line.way.last()) };
        let now = way_out(&line.way.p, start);
        let figure = self.nodes[n].turn.as_ref().is_some_and(|t| t.figure.is_some());
        let mut out: Vec<(Side, P)> = Vec::new();
        for side in 0..4 {
            if side == BOTTOM && now != side && figure { continue; }
            for &toward in towards {
                for p in self.slots(line.e, n, side, toward, (side == now).then_some(had)) { if !out.contains(&(side, p)) { out.push((side, p)); } }
            }
        }
        out
    }

    /// The line with a better way, or the same one: one search looks at all the places of both boxes.
    fn better(&mut self, line: &Line) -> Line {
        let (from, to) = (self.edges[line.e].from, self.edges[line.e].to);
        let (Some(s), Some(t)) = (self.node(from).map(|n| n.room), self.node(to).map(|n| n.room)) else { return line.clone() };
        let mut best = (line.clone(), self.faults(line));
        let edge = &self.edges[line.e];
        let docks = edge.docks;
        let froms = self.ends(line, true, &[t.center()]);
        let towards: Vec<P> = [s.center()].into_iter().chain(froms.iter().map(|f| f.1)).collect();
        let tos = self.ends(line, false, &towards);
        let area = around(froms.iter().chain(&tos).map(|e| e.1)).grown(AROUND);
        let boxes: Vec<B> = self.nodes.iter().enumerate().filter(|(n, b)| *n != from && *n != to && area.overlaps(&b.room)).map(|(_, b)| b.room).collect();
        let others = || self.lines.iter().filter(|o| o.e != line.e);
        let lines: Vec<Vec<P>> = others().filter(|o| !shares(edge, &self.edges[o.e]) && area.overlaps(&o.way.around.grown(1.0))).map(|o| simplified(&o.way.p)).collect();
        let ports: Vec<B> = others().flat_map(|o| port_rooms(edge, &self.edges[o.e])).collect();
        let texts: Vec<B> = self.titles.iter().map(|b| b.grown(TITLE_ROOM)).chain(others().filter_map(|o| o.label.map(|l| l.grown(TEXT_ROOM + 0.5)))).filter(|b| area.overlaps(b)).collect();
        let rails: Vec<(P, P)> = self.frames.iter().filter(|f| area.overlaps(f)).flat_map(|b| {
            let [a, c] = b.corners();
            let (e, g) = (P { x: c.x, y: a.y }, P { x: a.x, y: c.y });
            [(a, e), (e, c), (c, g), (g, a)]
        }).collect();
        let free = [from, to].map(|n| [0, 1, 2, 3].map(|side| best.1[2] == 0.0 && from != to && !self.is_shared(line.e, n, side)));
        let can = [from, to].map(|n| self.node(n).is_some_and(|n| n.turn.is_none()));
        let ends = |list: &[(Side, P)], start: bool, b: &B, dock: Option<Dock>, stub: f64| -> Vec<End> {
            let c = b.center();
            let (can, free) = if start { (can[0], free[0]) } else { (can[1], free[1]) };
            let off = |side: Side, p: P| if level(side) { p.y - c.y } else { p.x - c.x };
            list.iter().map(|&(side, p)| End { p, n: NORMAL[side], stub, extra: if dock.is_some() { 0.0 } else { OFF_MIDDLE * (p.x - c.x).abs().min((p.y - c.y).abs()) + if can && free[side] && off(side, p).abs() > ALONE { SMALL } else { 0.0 } } }).collect()
        };
        let tight: Vec<B> = boxes.iter().chain([&s, &t]).map(|b| b.grown(CLEARANCE)).collect();
        for (clear, stub, strict) in [(CLEARANCE, STUB, true), (CLEARANCE, STUB, false), (4.0, MICRO, false)] {
            if self.is_spent() { break; }
            if !strict && clear == CLEARANCE && texts.is_empty() { continue; }
            self.tries += 1;
            let under = if best.1[0] + best.1[1] == 0.0 { price(&best.1) + if best.1[2] == 0.0 { SMALL * best.1[5] } else { 0.0 } } else { INF };
            let mut obstacles: Vec<B> = boxes.iter().map(|b| b.grown(clear)).chain(ports.iter().copied()).collect();
            if strict { obstacles.extend(&texts); }
            let task = Task {
                froms: &ends(&froms, true, &s, docks[0], stub), tos: &ends(&tos, false, &t, docks[1], stub), obstacles: &obstacles, own: &[s, t].map(|b| b.grown(stub.min(OWN_ROOM))),
                near: if strict { &[] } else { &texts }, rails: &rails, others: &lines, tight: &tight, tight_cost: TIGHT_COST, gap: BESIDE, under, crossing: CROSSING, shared: BESIDE_COST, bend: BEND, most: MOST_WAYS,
            };
            for way in find(&mut self.room, &task, &mut self.work) {
                let (a, b) = (&self.nodes[from], &self.nodes[to]);
                let way = land_ends(way, (&a.body, a.turn.as_ref().filter(|_| docks[0].is_none())), (&b.body, b.turn.as_ref().filter(|_| docks[1].is_none())));
                let way = self.landed(&self.edges[line.e], way);
                self.judge(line, way, line.label, &mut best);
            }
            if best.0.way.id != line.way.id { break; }
        }
        best.0
    }

    fn can_slide(&self, line: &Line, start: bool, p: P, side: Side) -> bool {
        let edge = &self.edges[line.e];
        let Some(node) = self.node(if start { edge.from } else { edge.to }) else { return false };
        if edge.docks[if start { 0 } else { 1 }].is_some() || node.centered || node.turn.is_some() || node.outline.is_some() { return false; }
        let (at, low, long) = if level(side) { (p.y, node.body.y, node.body.h) } else { (p.x, node.body.x, node.body.w) };
        let free = CORNER_ROOM.min(long / 4.0);
        at >= low + free && at <= low + long - free
    }

    fn shifted(&self, line: &Line) -> Vec<Vec<P>> {
        let points = &line.way.p;
        let last = points.len() - 1;
        let mut ways = Vec::new();
        let mut shift = |run: usize, by: f64| {
            let (a, b) = (points[run - 1], points[run]);
            let flat = (a.y - b.y).abs() < 1e-6;
            if !flat && (a.x - b.x).abs() > 1e-6 { return; }
            let mut next = points.clone();
            for p in &mut next[run - 1..=run] { if flat { p.y += by } else { p.x += by } }
            if run == 1 && !self.can_slide(line, true, next[0], way_out(points, true)) { return; }
            if run == last && !self.can_slide(line, false, next[last], way_out(points, false)) { return; }
            ways.push(simplified(&next));
        };
        for i in 2..last {
            let d = sub(points[i], points[i - 1]);
            if norm(d) >= INNER || (d.x.abs() > 1e-6 && d.y.abs() > 1e-6) { continue; }
            let by = if d.x.abs() > 1e-6 { d.x } else { d.y };
            shift(i - 1, by);
            shift(i + 1, -by);
        }
        for (start, p) in [(true, points[0]), (false, points[last])] {
            let by = self.off_side(if start { self.edges[line.e].from } else { self.edges[line.e].to }, way_out(points, start), p);
            if by.abs() > ALONE { shift(if start { 1 } else { last }, by); }
        }
        for far in NUDGES { for i in 1..=last { shift(i, far); shift(i, -far); } }
        ways
    }

    /// The line put right without a search, by moving its runs a little, or the same one.
    fn eased(&mut self, line: &Line) -> Line {
        if self.looks >= MOST_LOOKS { return line.clone(); }
        let mut best = (line.clone(), self.faults(line));
        for _ in 0..MOST_MOVES {
            if best.1[0] + best.1[1] + best.1[3] + best.1[5] == 0.0 { break; }
            let now = best.0.clone();
            for points in self.shifted(&now) {
                if self.looks >= MOST_LOOKS { break; }
                self.looks += self.lines.len();
                self.judge(line, points, now.label, &mut best);
            }
            if best.0.way.id == now.way.id { break; }
        }
        best.0
    }

    /// The same for a way that the drawing does not have yet.
    fn eased_in(&mut self, line: &Line, way: Line) -> Line {
        if way.way.id == line.way.id { return self.eased(line); }
        self.place(way.clone());
        let next = self.eased(&way);
        self.place(line.clone());
        next
    }

    fn is_long(&self, line: &Line) -> bool {
        let (edge, p) = (&self.edges[line.e], &line.way.p);
        let (a, z) = (line.way.first(), line.way.last());
        edge.from != edge.to && p.len() > 4 && (p.len() > 6 || length(p) > 1.35 * ((z.x - a.x).abs() + (z.y - a.y).abs()))
    }
    fn is_dirty(&mut self, e: usize) -> bool { let f = self.faults_now(e); if self.centering { f[5] > 0.0 } else { f[..4].iter().any(|v| *v > 0.0) } }

    /// The lines put right, or nothing when they all stay.
    pub fn run(&mut self, is_landed: bool) -> Option<Vec<Line>> {
        let before = self.lines.clone();
        let start = self.sum();
        let first = self.attempt(&before, false);
        let [over, mixed, crossings, small, ..] = first.2;
        let enough = over + mixed + small == 0.0 && (crossings == 0.0 || self.work >= LITTLE_WORK);
        let mut best = first;
        if !(enough || before.len() > MOST_TWICE || self.work as f64 > MOST_WORK as f64 / 3.0) {
            let second = self.attempt(&before, true);
            if less(&second.2, &best.2) { best = second; }
        }
        // Each line looks for its own way, and all of them together can end up worse than they were.
        if !less(&best.2, &start) { best = (before, false, start); }
        self.centering = true;
        let middle = self.attempt(&best.0, false);
        self.centering = false;
        if middle.1 && (0..3).all(|k| middle.2[k] <= best.2[k]) { best = middle; }
        (best.1 || is_landed).then_some(best.0)
    }

    /// The same with only one order and without the middles, to compare drawings.
    pub fn run_once(&mut self) -> Vec<Line> {
        let before = self.lines.clone();
        let start = self.sum();
        let first = self.attempt(&before, false);
        if less(&first.2, &start) { first.0 } else { before }
    }

    fn attempt(&mut self, before: &[Line], up: bool) -> (Vec<Line>, bool, Faults) {
        self.lines = before.to_vec();
        self.known.fill(None);
        (self.tries, self.looks, self.work) = (0, 0, 0);
        let changed = self.improve(up);
        (self.lines.clone(), changed, self.sum())
    }

    /// What is wrong with all the lines as they are now.
    pub fn sum(&mut self) -> Faults {
        let mut sum = [0.0; 6];
        for e in 0..self.lines.len() { let f = self.faults_now(e); for k in 0..6 { sum[k] += f[k]; } }
        sum
    }

    fn improve(&mut self, up: bool) -> bool {
        let movable: Vec<usize> = (0..self.lines.len()).filter(|e| !self.edges[*e].fixed).collect();
        let mut changed = false;
        let mut moved = vec![false; self.nodes.len()];
        let mut settled: Vec<Option<B>> = vec![None; self.lines.len()];
        for _ in 0..ROUNDS {
            let mut is_better = false;
            for e in 0..self.lines.len() {
                let line = self.lines[e].clone();
                let Some(label) = line.label.filter(|_| !self.edges[e].label_at) else { continue };
                if !self.text_faults(e, &line.way.p, &label).iter().any(|v| *v > 0.0) { continue; }
                let next = Line { label: self.label_for(&line).or(line.label), ..line.clone() };
                if less(&self.faults(&next), &self.faults(&line)) { self.keep(next, &line, &mut moved, &mut settled); is_better = true; }
            }
            let mut dirty: Vec<(usize, f64)> = Vec::new();
            for &e in &movable {
                let line = self.lines[e].clone();
                if self.is_dirty(e) || self.is_long(&line) || self.is_beside(&line, &moved) { dirty.push((e, cost_of(&line.way.p))); }
            }
            dirty.sort_by(|a, b| if up { a.1.total_cmp(&b.1) } else { b.1.total_cmp(&a.1) });
            for (e, _) in dirty {
                if settled[e].is_some() { continue; }
                let line = self.lines[e].clone();
                let is_dirty = self.is_dirty(e);
                if !is_dirty && !self.is_long(&line) && !self.is_beside(&line, &moved) { continue; }
                let way = self.better(&line);
                let next = self.eased_in(&line, way);
                let is_kept = next.way.id != line.way.id && ((is_dirty && {
                    let (mut a, mut b) = (self.faults(&next), self.faults(&line));
                    (a[4], b[4]) = (0.0, 0.0);
                    less(&a, &b)
                }) || (shorter(&next.way.p, &line.way.p) && self.faults(&next)[2] <= self.faults(&line)[2]));
                if is_kept { self.keep(next, &line, &mut moved, &mut settled); is_better = true; } else { settled[e] = Some(line.way.around.grown(AROUND)); }
            }
            changed |= is_better;
            if !is_better || self.is_spent() { break; }
        }
        for e in movable {
            if !self.is_dirty(e) { continue; }
            let line = self.lines[e].clone();
            let next = self.eased(&line);
            if next.way.id == line.way.id { continue; }
            self.place(next);
            changed = true;
        }
        changed
    }

    fn is_beside(&self, line: &Line, moved: &[bool]) -> bool {
        let has = |n: usize| moved.get(n).copied().unwrap_or(false);
        line.way.p.len() > 3 && (has(self.edges[line.e].from) || has(self.edges[line.e].to))
    }

    fn keep(&mut self, next: Line, before: &Line, moved: &mut [bool], settled: &mut [Option<B>]) {
        let edge = &self.edges[next.e];
        if next.way.id != before.way.id { for n in [edge.from, edge.to] { if let Some(m) = moved.get_mut(n) { *m = true; } } }
        let area = around(next.way.p.iter().chain(&before.way.p).copied().chain([next.label, before.label].iter().flatten().flat_map(B::corners)));
        for s in settled { if s.is_some_and(|room| room.overlaps(&area)) { *s = None; } }
        self.place(next);
    }
}
