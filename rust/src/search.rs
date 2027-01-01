//! A* over the few lines that matter: the ends, the borders of the obstacles and lanes beside the other lines. The state holds the way it
//! comes from, so a turn has its price. The best way is the best one of this grid, not of the whole plane.
use crate::geometry::*;
use std::cmp::Reverse;
use std::collections::{BinaryHeap, HashMap};
use std::hash::{BuildHasherDefault, Hasher};

/// What each unit over another line or along the border of a zone costs.
const SHARED: f64 = 3.0;
const CROSSING: f64 = 80.0;
const NEAR: f64 = 10.0;
const LIMIT: u32 = 40_000;
/// The most lines of the grid in each way: with fewer, more lines of a drawing get their turn.
const MOST: usize = 45;
const WAYS: [(i32, i32); 4] = [(1, 0), (0, 1), (-1, 0), (0, -1)];

/// Where a line can start or end: the way out of its box, how far it goes straight before it can turn, and what it costs to use it.
#[derive(Clone, Copy)]
pub struct End { pub p: P, pub n: P, pub stub: f64, pub extra: f64 }

fn inside(b: &B, a: P, c: P) -> bool {
    a.x.min(c.x) < b.right() - 1e-6 && a.x.max(c.x) > b.x + 1e-6 && a.y.min(c.y) < b.bottom() - 1e-6 && a.y.max(c.y) > b.y + 1e-6
}
/// The least rank first; of two the same, the one that came first. Each one is one number: its rank, when it came and its value. The ones
/// for much later wait in their steps, without an order, so that only the few of the step of now are kept sorted.
#[derive(Default)]
struct Queue {
    now: BinaryHeap<Reverse<u128>>,
    /// The last one that waits in each step, and all of them, each with the one before it in its step; the ones that left give their place to others.
    later: Vec<usize>, items: Vec<(u128, usize)>, free: usize,
    step: usize, last: usize, made: u32,
}
/// How much rank a step has, and how many there are: the last one has all the rest.
const STEP: f64 = 2.0;
const STEPS: usize = 4_096;
const NONE: usize = usize::MAX;
impl Queue {
    fn clear(&mut self) {
        self.now.clear();
        self.items.clear();
        self.later.clear();
        self.later.resize(STEPS, NONE);
        (self.free, self.step, self.last, self.made) = (NONE, 0, 0, 0);
    }
    /// A rank is never under zero, so its bits grow with it.
    fn push(&mut self, rank: f64, value: u32) {
        let item = (rank.to_bits() as u128) << 64 | (self.made as u128) << 32 | value as u128;
        self.made += 1;
        let step = ((rank / STEP) as usize).min(STEPS - 1);
        if step <= self.step { self.now.push(Reverse(item)); return; }
        self.last = self.last.max(step);
        let next = (item, self.later[step]);
        if self.free == NONE { self.later[step] = self.items.len(); self.items.push(next); } else {
            self.later[step] = self.free;
            self.free = std::mem::replace(&mut self.items[self.free], next).1;
        }
    }
    fn pop(&mut self) -> Option<(f64, u32)> {
        while self.now.is_empty() {
            if self.step >= self.last { return None; }
            self.step += 1;
            let mut at = self.later[self.step];
            while at != NONE {
                let (item, before) = self.items[at];
                self.now.push(Reverse(item));
                self.items[at].1 = self.free;
                self.free = at;
                at = before;
            }
        }
        self.now.pop().map(|Reverse(item)| (f64::from_bits((item >> 64) as u64), item as u32))
    }
}

/// The sorted places without repeats; those nearest to the straight way stay when they are too many. The places of the ends stay exact,
/// or the line would arrive slanted.
fn lanes(values: &[f64], must: &[f64]) -> Vec<f64> {
    let key = |v: f64| round(v * 100.0);
    let (mut low, mut high) = (INF, -INF);
    for &v in must { low = low.min(v); high = high.max(v); }
    let mut kept: Vec<(f64, f64)> = Vec::new();
    for &v in must { if !kept.iter().any(|k| k.0 == key(v)) { kept.push((key(v), v)); } }
    let mut free: Vec<f64> = values.iter().map(|&v| key(v)).filter(|k| !kept.iter().any(|o| o.0 == *k)).collect();
    // Each search does this: the one of the library is worth its size here.
    free.sort_by(f64::total_cmp);
    free.dedup();
    let off = |k: f64| 0f64.max(low - k / 100.0).max(k / 100.0 - high);
    let (mut from, mut to) = (0, free.len());
    while to - from > MOST.saturating_sub(kept.len()) { if off(free[from]) > off(free[to - 1]) { from += 1 } else { to -= 1 } }
    let mut all: Vec<f64> = free[from..to].iter().map(|k| k / 100.0).collect();
    for (_, v) in kept { all.insert(all.partition_point(|o| *o < v), v); }
    all
}

struct Scene<'a> { walls: Vec<B>, others: &'a [Vec<P>], near: &'a [B], rails: &'a [(P, P)], crossing: f64, shared: f64, tight: &'a [B], tight_cost: f64 }

fn add(lane: &mut [f64], along: &[f64], from: f64, to: f64, price: impl Fn(f64) -> f64) {
    for n in 0..lane.len() {
        let (lo, hi) = (along[n], along[n + 1]);
        if hi <= from + 1e-6 { continue; }
        if lo >= to - 1e-6 { break; }
        lane[n] += price(hi.min(to) - lo.max(from));
    }
}

/// A line that goes along the border of a zone nearer than this is seen as part of it.
pub const FRAME_ROOM: f64 = 8.0;
fn beside(p: P, q: P, c: P, d: P) -> f64 {
    let level = (c.y - d.y).abs() < 1e-6;
    if if level { (p.y - q.y).abs() > 1e-6 || (p.y - c.y).abs() >= FRAME_ROOM } else { (p.x - q.x).abs() > 1e-6 || (p.x - c.x).abs() >= FRAME_ROOM } { return 0.0; }
    let (a, b, lo, hi) = if level { (p.x, q.x, c.x, d.x) } else { (p.y, q.y, c.y, d.y) };
    0f64.max(a.max(b).min(lo.max(hi)) - a.min(b).max(lo.min(hi)))
}

/// The price of each step of a lane of the grid, from one corner to the next one; infinite through a wall.
fn lane_at(row: bool, at: f64, along: &[f64], s: &Scene, lane: &mut [f64]) {
    for n in 0..lane.len() { lane[n] = along[n + 1] - along[n]; }
    let over = |lane: &mut [f64], boxes: &[B], price: &dyn Fn(f64) -> f64| {
        for b in boxes {
            let (lo, hi, start, end) = if row { (b.y, b.bottom(), b.x, b.right()) } else { (b.x, b.right(), b.y, b.bottom()) };
            if at > lo + 1e-6 && at < hi - 1e-6 { add(lane, along, start, end, price); }
        }
    };
    over(lane, &s.walls, &|_| INF);
    over(lane, s.near, &|_| NEAR);
    over(lane, s.tight, &|l| s.tight_cost * l);
    for line in s.others {
        for pair in line.windows(2) {
            let (c, d) = (pair[0], pair[1]);
            let (c0, d0, c1, d1) = if row { (c.y, d.y, c.x, d.x) } else { (c.x, d.x, c.y, d.y) };
            if (c0 - d0).abs() < 1e-6 {
                // Two lines this near are seen as one.
                if (c0 - at).abs() < 4.0 { add(lane, along, c1.min(d1), c1.max(d1), |l| s.shared * l); }
                continue;
            }
            if c0.min(d0) > at + 1e-6 || c0.max(d0) < at - 1e-6 { continue; }
            if (c0 - at).abs() < 1e-6 && (d0 - at).abs() < 1e-6 {
                add(lane, along, c1.min(d1), c1.max(d1), |l| SHARED * l + CROSSING / 4.0);
                continue;
            }
            let u = (at - c0) / (d0 - c0);
            // The very end of a run is a corner of its line or its end: it crosses nothing there.
            if u <= 1e-6 || u >= 1.0 - 1e-6 { continue; }
            let place = c1 + (d1 - c1) * u;
            // On a corner of the grid the crossing belongs to the step that starts there, so it is paid once.
            for n in 0..lane.len() {
                if place >= along[n] - 1e-6 && place < along[n + 1] - 1e-6 { lane[n] += s.crossing; break; }
            }
        }
    }
    let (first, last) = (along[0], along[along.len() - 1]);
    let (p, q) = if row { (P { x: first, y: at }, P { x: last, y: at }) } else { (P { x: at, y: first }, P { x: at, y: last }) };
    for &(c, d) in s.rails {
        if beside(p, q, c, d) <= 0.0 { continue; }
        let (lo, hi) = if row { (c.x, d.x) } else { (c.y, d.y) };
        add(lane, along, lo.min(hi), lo.max(hi), |l| SHARED * l);
    }
}

/// The least turns from each place around the goal (left, level or right of it; above, level or below) and each way, to arrive going `last`.
fn turns_to(last: usize) -> [u8; 36] {
    let (half, side) = (4i32, 9i32);
    let key = |x: i32, y: i32, way: usize| (((y + half) * side + x + half) * 4) as usize + way;
    let mut turns = [255u8; 324];
    let mut now = vec![(0i32, 0i32, last)];
    turns[key(0, 0, last)] = 0;
    let mut n = 0u8;
    while !now.is_empty() {
        let mut later = Vec::new();
        let mut k = 0;
        while k < now.len() {
            let (x, y, way) = now[k];
            k += 1;
            if turns[key(x, y, way)] != n { continue; }
            let (px, py) = (x - WAYS[way].0, y - WAYS[way].1);
            for before in 0..4 {
                if before == (way + 2) % 4 { continue; }
                let cost = u8::from(before != way);
                let mut visit = |qx: i32, qy: i32| {
                    let at = key(qx, qy, before);
                    if turns[at] <= n + cost { return; }
                    turns[at] = n + cost;
                    if cost == 0 { now.push((qx, qy, before)) } else { later.push((qx, qy, before)) }
                };
                if px.abs() <= half && py.abs() <= half { visit(px, py); }
                if x == 0 && y == 0 { visit(0, 0); }
            }
        }
        now = later;
        n += 1;
    }
    let mut table = [0u8; 36];
    for y in 0..3i32 { for x in 0..3i32 { for way in 0..4 { table[((y * 3 + x) * 4) as usize + way] = turns[key(2 * (x - 1), 2 * (y - 1), way)]; } } }
    table
}

/// What is kept from one search to the next: it saves time, and never changes an answer.
#[derive(Default)]
pub struct Room {
    known: HashMap<u128, Found, BuildHasherDefault<Same>>,
    heap: Queue, spots: Vec<Spot>, rows: Vec<f64>, columns: Vec<f64>, turns: Vec<[u8; 36]>,
}

impl Room {
    /// Another drawing starts: who writes two drawings can make two searches with the same key, so what one found is not for the next one.
    pub fn forget(&mut self) { self.known.clear(); }
}

/// A corner of the grid and the way that the line comes from: the least that it cost to get there, the least that is left, when it is known, and the spot of before.
#[derive(Clone, Copy)]
struct Spot { cost: f64, left: f64, back: i32 }

struct Goal { n: usize, last: usize, x: f64, y: f64, cell: usize, extra: f64 }

pub struct Task<'a> {
    /// `obstacles` are already grown by what the line must keep off them. `own` are its two boxes with some room: only the first and the last
    /// run go into them. `near` costs more, and `rails` can be crossed and not followed.
    pub froms: &'a [End], pub tos: &'a [End], pub obstacles: &'a [B], pub own: &'a [B], pub near: &'a [B], pub rails: &'a [(P, P)],
    /// Already simplified.
    pub others: &'a [Vec<P>],
    /// `tight` are places where a line can go and should not. Only ways that cost less than `under` are worth having.
    pub tight: &'a [B], pub tight_cost: f64, pub gap: f64, pub under: f64, pub crossing: f64, pub shared: f64, pub bend: f64, pub most: usize,
}

/// The ways that a search found and the corners that it looked at.
type Found = (Vec<Vec<P>>, u32);
/// The searches that are kept: many lines ask for the same one again, in another round or in the last look at the same drawing.
const MOST_KNOWN: usize = 500;

/// A key is already mixed.
#[derive(Default)]
pub struct Same(u64);
impl Hasher for Same {
    fn finish(&self) -> u64 { self.0 }
    fn write(&mut self, _: &[u8]) { unreachable!() }
    fn write_u128(&mut self, v: u128) { self.0 = v as u64; }
}

/// A number for all that a search depends on, so long that two searches never have the same one.
fn key_of(t: &Task) -> u128 {
    let (mut a, mut b) = (0x243F_6A88_85A3_08D3u64, 0x1319_8A2E_0370_7344u64);
    let mut add = |v: f64| {
        let v = v.to_bits();
        a = (a ^ v).wrapping_mul(0x9E37_79B9_7F4A_7C15).rotate_left(29);
        b = (b.rotate_left(23) ^ v).wrapping_mul(0xC2B2_AE3D_27D4_EB4F);
        b ^= b >> 31;
    };
    for ends in [t.froms, t.tos] {
        add(ends.len() as f64);
        for e in ends { for v in [e.p.x, e.p.y, e.n.x, e.n.y, e.stub, e.extra] { add(v); } }
    }
    for boxes in [t.obstacles, t.own, t.near, t.tight] {
        add(boxes.len() as f64);
        for b in boxes { for v in [b.x, b.y, b.w, b.h] { add(v); } }
    }
    add(t.rails.len() as f64);
    for (p, q) in t.rails { for v in [p.x, p.y, q.x, q.y] { add(v); } }
    for line in t.others {
        add(line.len() as f64);
        for p in line { add(p.x); add(p.y); }
    }
    for v in [t.tight_cost, t.gap, t.under, t.crossing, t.shared, t.bend, t.most as f64] { add(v); }
    (a as u128) << 64 | b as u128
}

/// The cheapest ways from any of some ends to any of others, in one search; adds to `work` the corners it looks at.
pub fn find(room: &mut Room, task: &Task, work: &mut u32) -> Vec<Vec<P>> {
    let key = key_of(task);
    if let Some((ways, looked)) = room.known.get(&key) { *work += looked; return ways.clone(); }
    let before = *work;
    let ways = search(room, task, work);
    if room.known.len() >= MOST_KNOWN { room.known.clear(); }
    room.known.insert(key, (ways.clone(), *work - before));
    ways
}

fn search(room: &mut Room, task: &Task, work: &mut u32) -> Vec<Vec<P>> {
    let Room { heap, spots, rows, columns, turns, .. } = room;
    if turns.is_empty() { turns.extend((0..4).map(turns_to)); }
    let &Task { froms, tos, obstacles, own, near, rails, others, tight, tight_cost, gap, under, crossing, shared, bend, most } = task;
    let mut answer = Vec::new();
    let out = |e: &End| P { x: e.p.x + e.n.x * e.stub, y: e.p.y + e.n.y * e.stub };
    let open = |ends: &[End]| -> Vec<(End, P, usize)> { ends.iter().enumerate().map(|(n, e)| (*e, out(e), n)).filter(|(e, at, _)| !obstacles.iter().any(|o| inside(o, e.p, *at))).collect() };
    let (starts, goals) = (open(froms), open(tos));
    if starts.is_empty() || goals.is_empty() { return answer; }
    let mx: Vec<f64> = starts.iter().chain(&goals).map(|e| e.1.x).collect();
    let my: Vec<f64> = starts.iter().chain(&goals).map(|e| e.1.y).collect();
    let middle = |v: &[f64]| (v.iter().copied().fold(INF, f64::min) + v.iter().copied().fold(-INF, f64::max)) / 2.0;
    let mut walls = obstacles.to_vec();
    walls.extend(own);
    let (mut xs, mut ys) = (Vec::new(), Vec::new());
    for o in &walls { xs.extend([o.x, o.right()]); ys.extend([o.y, o.bottom()]); }
    let mut sides = |p: P, q: P| {
        if (p.x - q.x).abs() < 1e-6 { xs.extend([p.x - gap, p.x + gap]) } else if (p.y - q.y).abs() < 1e-6 { ys.extend([p.y - gap, p.y + gap]) }
    };
    for line in others { for pair in line.windows(2) { sides(pair[0], pair[1]); } }
    for &(p, q) in rails { sides(p, q); }
    xs.push(middle(&mx));
    ys.push(middle(&my));
    let (gx, gy) = (lanes(&xs, &mx), lanes(&ys, &my));
    let (w, h) = (gx.len(), gy.len());
    let scene = Scene { walls, others, near, rails, crossing, shared, tight, tight_cost };
    let total = w * h * 4;
    spots.clear();
    spots.resize(total, Spot { cost: INF, left: -1.0, back: 0 });
    for list in [&mut *rows, &mut *columns] { list.clear(); list.resize(w * h, 0.0); }
    let (mut row_made, mut column_made) = (vec![false; h], vec![false; w]);

    let way_of = |n: P| WAYS.iter().position(|d| d.0 as f64 == round(n.x) && d.1 as f64 == round(n.y));
    let place = |p: P| Some(gy.iter().position(|v| (v - p.y).abs() < 0.0101)? * w + gx.iter().position(|v| (v - p.x).abs() < 0.0101)?);
    let ends: Vec<Goal> = goals.iter().filter_map(|(e, at, n)| Some(Goal { n: *n, last: (way_of(e.n)? + 2) % 4, x: at.x, y: at.y, cell: place(*at)?, extra: e.extra + e.stub })).collect();
    // How far each column and each row is from each goal, and at which side of it: every corner needs them.
    let side = |d: f64| if d > 0.02 { 2 } else if d < -0.02 { 0 } else { 1 };
    let across: Vec<(f64, usize)> = gx.iter().flat_map(|x| ends.iter().map(move |g| ((x - g.x).abs(), side(x - g.x) * 4))).collect();
    let down: Vec<(f64, usize)> = gy.iter().flat_map(|y| ends.iter().map(move |g| ((y - g.y).abs(), side(y - g.y) * 12))).collect();
    let prices: Vec<[f64; 36]> = ends.iter().map(|g| turns[g.last].map(|t| bend * t as f64)).collect();
    let guess = |key: usize| -> f64 {
        let (way, cell, n) = (key & 3, key >> 2, ends.len());
        let (i, j) = (cell % w * n, cell / w * n);
        let mut least = INF;
        for (((g, x), y), price) in ends.iter().zip(&across[i..i + n]).zip(&down[j..j + n]).zip(&prices) { least = least.min(x.0 + y.0 + price[x.1 + y.1 + way] + g.extra); }
        least
    };
    let mut is_goal = vec![false; w * h];
    for g in &ends { is_goal[g.cell] = true; }
    heap.clear();
    macro_rules! reach { ($key:expr, $cost:expr, $before:expr) => {{
        let (key, cost): (usize, f64) = ($key, $cost);
        let spot = &mut spots[key];
        if cost < spot.cost - 1e-9 {
            if spot.left < 0.0 { spot.left = guess(key); }
            let rank = cost + spot.left;
            if rank < under { (spot.cost, spot.back) = (cost, $before); heap.push(rank, key as u32); }
        }
    }}; }
    for (e, at, n) in &starts { if let (Some(cell), Some(way)) = (place(*at), way_of(e.n)) { reach!(cell * 4 + way, e.extra + e.stub, -1 - *n as i32); } }
    let mut done: Vec<usize> = Vec::new();
    let mut looked = 0;
    while let Some((rank, value)) = heap.pop() {
        let value = value as usize;
        if value >= total {
            let g = &ends[value - total];
            if done.contains(&g.n) { continue; }
            done.push(g.n);
            let mut points = vec![tos[g.n].p];
            let mut k = (g.cell * 4 + g.last) as i32;
            while k >= 0 {
                let c = (k >> 2) as usize;
                points.push(P { x: gx[c % w], y: gy[c / w] });
                k = spots[k as usize].back;
            }
            points.push(froms[(-1 - k) as usize].p);
            points.reverse();
            answer.push(simplified(&points));
            if done.len() >= most || done.len() == ends.len() { break; }
            continue;
        }
        let Spot { cost: spent, left, .. } = spots[value];
        if rank > spent + left + 1e-6 { continue; }
        let (way, cell) = (value & 3, value >> 2);
        let (i, j) = (cell % w, cell / w);
        *work += 1;
        looked += 1;
        if looked > LIMIT { break; }
        if is_goal[cell] { for (e, g) in ends.iter().enumerate() {
            if g.cell != cell { continue; }
            if way == g.last { heap.push(spent + g.extra, (total + e) as u32); } else if way != (g.last + 2) % 4 { reach!(cell * 4 + g.last, spent + bend, value as i32); }
        } }
        for next in 0..4 {
            if next == (way + 2) % 4 { continue; }
            let (ni, nj) = (i as i32 + WAYS[next].0, j as i32 + WAYS[next].1);
            if ni < 0 || nj < 0 || ni >= w as i32 || nj >= h as i32 { continue; }
            let (ni, nj) = (ni as usize, nj as usize);
            let step = if next % 2 == 0 {
                if !row_made[j] { row_made[j] = true; lane_at(true, gy[j], &gx, &scene, &mut rows[j * w..j * w + w - 1]); }
                rows[j * w + i.min(ni)]
            } else {
                if !column_made[i] { column_made[i] = true; lane_at(false, gx[i], &gy, &scene, &mut columns[i * h..i * h + h - 1]); }
                columns[i * h + j.min(nj)]
            };
            if step != INF { reach!((nj * w + ni) * 4 + next, spent + if next == way { 0.0 } else { bend } + step, value as i32); }
        }
    }
    answer
}

#[cfg(test)]
mod tests {
    use super::*;

    fn end(x: f64, y: f64, nx: f64, ny: f64, extra: f64) -> End { End { p: P { x, y }, n: P { x: nx, y: ny }, stub: 10.0, extra } }
    fn froms() -> Vec<End> { vec![end(0.0, 50.0, 1.0, 0.0, 0.0), end(-20.0, 30.0, 0.0, -1.0, 0.0), end(-20.0, 70.0, 0.0, 1.0, 5.0)] }
    fn tos() -> Vec<End> { vec![end(200.0, 50.0, -1.0, 0.0, 0.0), end(220.0, 30.0, 0.0, -1.0, 15.0), end(220.0, 70.0, 0.0, 1.0, 0.0)] }
    const WALL: B = B { x: 80.0, y: 20.0, w: 40.0, h: 60.0 };
    fn task<'a>(froms: &'a [End], tos: &'a [End], obstacles: &'a [B]) -> Task<'a> {
        Task { froms, tos, obstacles, own: &[], near: &[], rails: &[], others: &[], tight: &[], tight_cost: 0.0, gap: 10.0, under: INF, crossing: CROSSING, shared: 30.0, bend: 20.0, most: 3 }
    }
    fn ways(task: &Task) -> Vec<Vec<P>> { find(&mut Room::default(), task, &mut 0) }
    /// What a way between two of the ends costs, when nothing else is near.
    fn cost(way: &[P], froms: &[End], tos: &[End]) -> f64 {
        let extra = |ends: &[End], p: P| ends.iter().find(|e| e.p == p).unwrap().extra;
        length(way) + 20.0 * (way.len() - 2) as f64 + extra(froms, way[0]) + extra(tos, way[way.len() - 1])
    }

    #[test]
    fn the_first_way_is_the_cheapest_of_all_the_pairs() {
        let (froms, tos) = (froms(), tos());
        for obstacles in [vec![], vec![WALL], vec![WALL, B { x: 130.0, y: -40.0, w: 20.0, h: 100.0 }]] {
            let pairs = froms.iter().flat_map(|f| tos.iter().map(move |t| (*f, *t)));
            let least = pairs.filter_map(|(f, t)| ways(&task(&[f], &[t], &obstacles)).first().map(|w| cost(w, &[f], &[t]))).fold(INF, f64::min);
            assert!((cost(&ways(&task(&froms, &tos, &obstacles))[0], &froms, &tos) - least).abs() < 1e-6);
        }
    }

    #[test]
    fn each_way_goes_to_another_end_the_cheapest_first() {
        let (froms, tos) = (froms(), tos());
        let found = ways(&task(&froms, &tos, &[WALL]));
        assert!(found.len() == 3);
        let costs: Vec<f64> = found.iter().map(|w| cost(w, &froms, &tos)).collect();
        assert!(costs.windows(2).all(|c| c[0] <= c[1] + 1e-6), "{costs:?}");
        assert!(tos.iter().all(|t| found.iter().filter(|w| w[w.len() - 1] == t.p).count() == 1));
    }

    #[test]
    fn nothing_when_all_cost_too_much_are_closed_or_are_not_numbers() {
        let (froms, tos) = (froms(), tos());
        assert!(ways(&Task { under: 50.0, ..task(&froms, &tos, &[]) }).is_empty());
        assert!(ways(&task(&froms[..1], &tos, &[B { x: 5.0, y: 40.0, w: 30.0, h: 20.0 }])).is_empty());
        for wrong in [end(f64::NAN, 50.0, 1.0, 0.0, 0.0), end(0.0, INF, 1.0, 0.0, 0.0), end(0.0, 50.0, 0.0, 0.0, 0.0), end(0.0, 50.0, 1.0, 0.0, f64::NAN)] {
            assert!(ways(&task(&[wrong], &tos, &[WALL])).is_empty() && ways(&task(&froms, &[wrong], &[WALL])).is_empty());
        }
    }

    #[test]
    fn keeps_off_a_line_and_off_a_tight_place() {
        let (froms, tos) = (froms(), tos());
        let plain = task(&froms[..1], &tos[..1], &[]);
        assert!(ways(&plain)[0].len() == 2);
        let along = [vec![P { x: 20.0, y: 50.0 }, P { x: 180.0, y: 50.0 }]];
        assert!(ways(&Task { others: &along, ..task(&froms[..1], &tos[..1], &[]) })[0].len() > 2);
        let own = [B { x: 60.0, y: 46.0, w: 80.0, h: 0.0 }, B { x: 60.0, y: 30.0, w: 1.0, h: 1.0 }];
        assert!(ways(&Task { own: &own, tight: &[B { x: 60.0, y: 45.0, w: 80.0, h: 10.0 }], tight_cost: 40.0, ..task(&froms[..1], &tos[..1], &[]) })[0].len() > 2);
    }

    #[test]
    fn a_search_that_was_made_gives_the_same_ways_and_the_same_work() {
        let (froms, tos) = (froms(), tos());
        let mut room = Room::default();
        let mut ask = |obstacles: &[B]| { let mut work = 7; let found = find(&mut room, &task(&froms, &tos, obstacles), &mut work); (found, work) };
        let first = ask(&[WALL]);
        let other = ask(&[]);
        assert!(ask(&[WALL]) == first && first.1 > 7 && other != first);
    }

    #[test]
    fn the_queue_gives_the_least_first_and_of_two_the_same_the_first_one() {
        let mut queue = Queue::default();
        for _ in 0..2 {
            queue.clear();
            let mut wanted: Vec<(f64, u32)> = Vec::new();
            for k in 0..3_000u32 { let rank = (k.wrapping_mul(2_654_435_761) >> 7) as f64 / if k % 50 == 0 { 50.0 } else { 20_000.0 }; let rank = rank.floor(); wanted.push((rank, k)); queue.push(rank, k); }
            wanted.sort_by(|a, b| a.0.total_cmp(&b.0));
            let found: Vec<(f64, u32)> = std::iter::from_fn(|| queue.pop()).collect();
            assert!(found == wanted);
        }
    }
}
