//! `findRoutes` of engine/src/routing.ts.
use crate::geometry::*;

const SHARED: f64 = 3.0;
const CROSSING: f64 = 80.0;
const NEAR: f64 = 10.0;
const LIMIT: u32 = 40_000;
const MOST: usize = 45;
const WAYS: [(i32, i32); 4] = [(1, 0), (0, 1), (-1, 0), (0, -1)];

#[derive(Clone, Copy)]
pub struct End { pub p: P, pub n: P, pub stub: f64, pub extra: f64 }

fn inside(b: &B, a: P, c: P) -> bool {
    a.x.min(c.x) < b.right() - 1e-6 && a.x.max(c.x) > b.x + 1e-6 && a.y.min(c.y) < b.bottom() - 1e-6 && a.y.max(c.y) > b.y + 1e-6
}
/// The least rank first; of two the same, the one that came first.
#[derive(Default)]
struct Heap { items: Vec<(f64, u32, i32)>, made: u32 }
impl Heap {
    fn clear(&mut self) { self.items.clear(); self.made = 0; }
    fn push(&mut self, rank: f64, value: i32) {
        let item = (rank, self.made, value);
        self.made += 1;
        self.items.push(item);
        let mut i = self.items.len() - 1;
        while i > 0 {
            let up = (i - 1) >> 1;
            if self.items[up].0 <= rank { break; }
            self.items[i] = self.items[up];
            i = up;
        }
        self.items[i] = item;
    }
    fn pop(&mut self) -> Option<(f64, i32)> {
        let last = self.items.pop()?;
        let size = self.items.len();
        if size == 0 { return Some((last.0, last.2)); }
        let top = self.items[0];
        let mut i = 0;
        loop {
            let mut next = 2 * i + 1;
            if next >= size { break; }
            let less = |a: &(f64, u32, i32), b: &(f64, u32, i32)| a.0 < b.0 || (a.0 == b.0 && a.1 < b.1);
            if next + 1 < size && less(&self.items[next + 1], &self.items[next]) { next += 1; }
            if less(&last, &self.items[next]) { break; }
            self.items[i] = self.items[next];
            i = next;
        }
        self.items[i] = last;
        Some((top.0, top.2))
    }
}

fn lanes(values: &[f64], must: &[f64]) -> Vec<f64> {
    let key = |v: f64| round(v * 100.0);
    let (mut low, mut high) = (INF, -INF);
    for &v in must { low = low.min(v); high = high.max(v); }
    let mut kept: Vec<(f64, f64)> = Vec::new();
    for &v in must { if !kept.iter().any(|k| k.0 == key(v)) { kept.push((key(v), v)); } }
    let mut free: Vec<f64> = values.iter().map(|&v| key(v)).filter(|k| !kept.iter().any(|o| o.0 == *k)).collect();
    free.sort_by(f64::total_cmp);
    free.dedup();
    let off = |v: f64| 0f64.max(low - v).max(v - high);
    let mut rest: Vec<f64> = free.iter().map(|k| k / 100.0).collect();
    rest.sort_by(|&a, &b| off(a).total_cmp(&off(b)).then(a.total_cmp(&b)));
    rest.truncate(MOST.saturating_sub(kept.len()));
    let mut all: Vec<f64> = kept.iter().map(|k| k.1).chain(rest).collect();
    all.sort_by(f64::total_cmp);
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
                if (c0 - at).abs() < 4.0 { add(lane, along, c1.min(d1), c1.max(d1), |l| s.shared * l); }
                continue;
            }
            if c0.min(d0) > at + 1e-6 || c0.max(d0) < at - 1e-6 { continue; }
            if (c0 - at).abs() < 1e-6 && (d0 - at).abs() < 1e-6 {
                add(lane, along, c1.min(d1), c1.max(d1), |l| SHARED * l + CROSSING / 4.0);
                continue;
            }
            let u = (at - c0) / (d0 - c0);
            if u <= 1e-6 || u >= 1.0 - 1e-6 { continue; }
            let place = c1 + (d1 - c1) * u;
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

#[derive(Default)]
pub struct Room { heap: Heap, best: Vec<f64>, back: Vec<i32>, guesses: Vec<f64>, rows: Vec<f64>, columns: Vec<f64>, turns: Vec<[u8; 36]> }

struct Goal { n: usize, last: usize, x: f64, y: f64, cell: usize, extra: f64 }

pub struct Task<'a> {
    pub froms: &'a [End], pub tos: &'a [End], pub obstacles: &'a [B], pub own: &'a [B], pub near: &'a [B], pub rails: &'a [(P, P)],
    /// Already simplified.
    pub others: &'a [Vec<P>],
    pub tight: &'a [B], pub tight_cost: f64, pub gap: f64, pub under: f64, pub crossing: f64, pub shared: f64, pub bend: f64, pub most: usize,
}

/// The cheapest ways from any of some ends to any of others, in one search; adds to `work` the corners it looks at.
pub fn find(room: &mut Room, task: &Task, work: &mut u32) -> Vec<Vec<P>> {
    let Room { heap, best, back, guesses, rows, columns, turns } = room;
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
    for (list, size, value) in [(&mut *best, total, INF), (&mut *guesses, total, -1.0), (&mut *rows, h * w, 0.0), (&mut *columns, w * h, 0.0)] { list.clear(); list.resize(size, value); }
    if back.len() < total { back.resize(total, 0); }
    let (mut row_made, mut column_made) = (vec![false; h], vec![false; w]);

    let way_of = |n: P| WAYS.iter().position(|d| d.0 as f64 == round(n.x) && d.1 as f64 == round(n.y));
    let place = |p: P| Some(gy.iter().position(|v| (v - p.y).abs() < 0.0101)? * w + gx.iter().position(|v| (v - p.x).abs() < 0.0101)?);
    let ends: Vec<Goal> = goals.iter().filter_map(|(e, at, n)| Some(Goal { n: *n, last: (way_of(e.n)? + 2) % 4, x: at.x, y: at.y, cell: place(*at)?, extra: e.extra + e.stub })).collect();
    let mut guess = |key: usize| -> f64 {
        if guesses[key] >= 0.0 { return guesses[key]; }
        let (way, cell) = (key & 3, key >> 2);
        let (x, y) = (gx[cell % w], gy[cell / w]);
        let mut least = INF;
        for g in &ends {
            let (dx, dy) = (x - g.x, y - g.y);
            let side = |d: f64| if d > 0.02 { 2 } else if d < -0.02 { 0 } else { 1 };
            least = least.min(dx.abs() + dy.abs() + bend * turns[g.last][(side(dy) * 3 + side(dx)) * 4 + way] as f64 + g.extra);
        }
        guesses[key] = least;
        least
    };
    heap.clear();
    macro_rules! reach { ($key:expr, $cost:expr, $before:expr) => {{
        let (key, cost): (usize, f64) = ($key, $cost);
        if cost < best[key] - 1e-9 {
            let rank = cost + guess(key);
            if rank < under { best[key] = cost; back[key] = $before; heap.push(rank, key as i32); }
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
                k = back[k as usize];
            }
            points.push(froms[(-1 - k) as usize].p);
            points.reverse();
            answer.push(simplified(&points));
            if done.len() >= most || done.len() == ends.len() { break; }
            continue;
        }
        let spent = best[value];
        if rank > spent + guess(value) + 1e-6 { continue; }
        let (way, cell) = (value & 3, value >> 2);
        let (i, j) = (cell % w, cell / w);
        *work += 1;
        looked += 1;
        if looked > LIMIT { break; }
        for (e, g) in ends.iter().enumerate() {
            if g.cell != cell { continue; }
            if way == g.last { heap.push(spent + g.extra, (total + e) as i32); } else if way != (g.last + 2) % 4 { reach!(cell * 4 + g.last, spent + bend, value as i32); }
        }
        for next in 0..4 {
            if next == (way + 2) % 4 { continue; }
            let (ni, nj) = (i as i32 + WAYS[next].0, j as i32 + WAYS[next].1);
            if ni < 0 || nj < 0 || ni >= w as i32 || nj >= h as i32 { continue; }
            let (ni, nj) = (ni as usize, nj as usize);
            let step = if next % 2 == 0 {
                let lane = &mut rows[j * w..j * w + w - 1];
                if !row_made[j] { row_made[j] = true; lane_at(true, gy[j], &gx, &scene, lane); }
                lane[i.min(ni)]
            } else {
                let lane = &mut columns[i * h..i * h + h - 1];
                if !column_made[i] { column_made[i] = true; lane_at(false, gx[i], &gy, &scene, lane); }
                lane[j.min(nj)]
            };
            if step != INF { reach!((nj * w + ni) * 4 + next, spent + if next == way { 0.0 } else { bend } + step, value as i32); }
        }
    }
    answer
}
