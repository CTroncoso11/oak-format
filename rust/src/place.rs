//! Puts the boxes of a drawing and its lines at the same time. The boxes go in layers, as in Sugiyama, Tagawa and Toda ("Methods for
//! Visual Understanding of Hierarchical System Structures", 1981), and each zone keeps its own together. Many orders are tried, and the
//! best of them get their real lines from `Tidy`: the one that stays has the least wrong in what a person sees, not in an estimate.
//!
//! Here `u` goes from one layer to the next one and `v` along a layer: x and y in a drawing that goes right, y and x in one that goes down.
use crate::geometry::*;
use crate::search::Room;
use crate::simplex::{ranks, settled, Arc, Pull};
use crate::tidy::{cost_of, MOST_POINTS, Dock, Edge, Faults, Node, Style, Tidy};

const NONE: usize = usize::MAX;
/// A long line has an item in each layer: more than these in all take more memory than a page can give.
const MOST_ITEMS: usize = 500_000;
const MARGIN: f64 = 10.0;
const PAD: f64 = 16.0;
const LAYER_GAP: f64 = 56.0;
const INNER_LAYER_GAP: f64 = 44.0;
const TRACK: f64 = 14.0;
/// From a box to the first run of a line beside it: the head of the line has to fit.
const TRACK_ROOM: f64 = 22.0;
const NODE_GAP: f64 = 34.0;
const INNER_NODE_GAP: f64 = 24.0;
const LINE_NODE_GAP: f64 = 22.0;
const LINE_GAP: f64 = 14.0;
const LABEL_GAP: f64 = 4.0;
const LOOP: f64 = 16.0;
const LOOP_STEP: f64 = 14.0;
const PIVOTS: usize = 4_000;
const MANY: usize = 250;
/// With more boxes than this only one order is drawn, to be quick.
const BIG: usize = 200;
/// The order of the runs between two layers is looked at when they are no more than these.
const MANY_RUNS: usize = 80;
/// With more pieces than this their places are only near the best ones, and this is how many times they move.
const HUGE: usize = 4_000;
const SETTLING: usize = 60;
/// The most that it costs to move the boxes: some crossings. Without an end, a diagram that is written line by line would keep all its tangles.
const MOVED: f64 = 4000.0;
/// The most that it costs not to be in the order of the text, and what one more crossing costs because of it.
const UNWRITTEN: f64 = 500.0;
/// How many drawings are finished to choose the best one.
const FINISHED: usize = 3;
/// A step of a line that is no longer than this goes away when a box can move, in a drawing with no more lines than these.
const LONG_STEP: f64 = 90.0;
const MOST_ALIGNED: usize = 60;
/// The rows stay when they are this much nearer to the shape that was asked for.
const FOLDED: f64 = 0.7;
/// A drawing is folded when it is this much longer than it should.
const TOO_LONG: f64 = 1.5;
/// Between two rows of a folded drawing, and at their sides, go the lines from one to the next.
const ROW_GAP: f64 = 64.0;
/// The shape that a drawing of parts that nothing joins goes for.
const ASPECT: f64 = 1.6;

pub struct Leaf {
    pub w: f64, pub h: f64, pub zone: usize, pub centered: bool,
    /// A line leaves it for what is before (under zero) or after the whole drawing along `v`, and that side of it should be free.
    pub pull: i32,
    /// Where its middle was in the drawing of before.
    pub before: Option<P>,
}
pub struct Zone { pub parent: usize, pub top: f64, pub bottom: f64, pub wide: f64 }
/// An end is the number of a leaf, or how many leaves there are and the number of a zone.
pub struct Link {
    pub from: usize, pub to: usize, pub label: Option<(f64, f64)>, pub loop_room: f64,
    /// Where its two ends have to be on their boxes: the side (left, right, top or bottom) and how far along it.
    pub ports: [Option<(usize, f64)>; 2],
}
pub struct Graph {
    pub down: bool, pub leaves: Vec<Leaf>, pub zones: Vec<Zone>, pub links: Vec<Link>,
    /// What the loops over the corner of a box take at its right and over it.
    pub corner: Option<(f64, f64)>,
    /// The zones are lanes: each one goes from the first layer to the last one, and they keep their order.
    pub lanes: bool,
    /// How many times as wide as high the drawing should be: a long one is folded into rows.
    pub aspect: Option<f64>,
}
#[derive(Clone, Default)]
pub struct Drawing { pub w: f64, pub h: f64, pub leaves: Vec<B>, pub zones: Vec<B>, pub lines: Vec<(Vec<P>, Option<B>)> }

/// How much is tried.
#[derive(Clone, Copy)]
pub struct Effort { pub starts: usize, pub sweeps: usize, pub routed: usize }

#[derive(Clone, Copy, PartialEq)]
enum Kind { Leaf(usize), Label(usize), Bend, Filler, Gate }
/// What takes a place in a layer. A gate is the end of a line on the border of a zone. `v` is its size there, with the room around the box, and `port` is where a line goes through it.
#[derive(Clone)]
struct Item { kind: Kind, zone: usize, layer: usize, u: f64, v: f64, port: f64 }

pub struct Random(pub u32);
impl Random {
    pub fn below(&mut self, n: usize) -> usize { self.0 = self.0.wrapping_mul(1664525).wrapping_add(1013904223); (self.0 >> 8) as usize % n }
}

/* ---------- What the graph is ---------- */

impl Graph {
    /// The zone of an end, when it is one.
    fn end_zone(&self, end: usize) -> Option<usize> { end.checked_sub(self.leaves.len()) }
    fn zone_of(&self, end: usize) -> usize { self.end_zone(end).unwrap_or_else(|| self.leaves[end].zone) }
    /// The box that stands for an end when the lines that go back are chosen.
    fn box_of(&self, end: usize) -> usize { self.end_zone(end).map_or(end, |z| (0..self.leaves.len()).find(|v| self.has(z, self.leaves[*v].zone)).unwrap_or(0)) }
    /// What the loops of a zone take before it.
    fn rim(&self, z: usize) -> f64 { self.loops_depth(self.leaves.len() + z) }
    fn is_loop(&self, e: usize) -> bool { self.links[e].from == self.links[e].to }
    fn chain(&self, zone: usize) -> impl Iterator<Item = usize> + '_ { std::iter::successors((zone != NONE).then_some(zone), |z| Some(self.zones[*z].parent).filter(|p| *p != NONE)) }
    fn has(&self, zone: usize, other: usize) -> bool { zone == NONE || self.chain(other).any(|z| z == zone) }
    fn common(&self, a: usize, b: usize) -> usize { self.chain(a).find(|z| self.has(*z, b)).unwrap_or(NONE) }
    /// What of `zone` has `other`, when it is not `zone` itself.
    fn child(&self, zone: usize, other: usize) -> usize { self.chain(other).find(|z| self.zones[*z].parent == zone).unwrap_or(NONE) }
    /// The room of a zone along a layer, before and after what it has.
    fn beside(&self, z: usize) -> (f64, f64) { if self.down { (PAD, PAD) } else { (self.zones[z].top, self.zones[z].bottom) } }
    fn ahead(&self, z: usize) -> (f64, f64) { if self.down { (self.zones[z].top, self.zones[z].bottom) } else { (PAD, PAD) } }

    /// The room that the loops of a leaf take: before and after it along `u`, and then along `v`.
    fn rooms(&self, leaf: usize) -> [f64; 4] {
        if !self.links.iter().any(|l| l.from == leaf && l.to == leaf) { return [0.0; 4]; }
        if let Some((right, up)) = self.corner { return if self.down { [up, 0.0, 0.0, right] } else { [0.0, right, up, 0.0] }; }
        [0.0, 0.0, self.loops_depth(leaf), 0.0]
    }
    fn loops_depth(&self, end: usize) -> f64 {
        let loops = self.links.iter().filter(|l| l.from == end && l.to == end);
        loops.enumerate().map(|(i, l)| self.loop_depth(i, l) + l.label.map_or(0.0, |s| self.uv(s.0, s.1).1 + LABEL_GAP)).fold(0.0, f64::max)
    }
    fn loop_depth(&self, nth: usize, l: &Link) -> f64 { LOOP.max(l.loop_room) + nth as f64 * LOOP_STEP }
    fn uv(&self, x: f64, y: f64) -> (f64, f64) { if self.down { (y, x) } else { (x, y) } }

    /// Whether enough is known of the drawing of before to stay near it.
    fn remembers(&self) -> bool { self.leaves.iter().filter(|l| l.before.is_some()).count() > 1 }

    /// Whether no way comes back to where it started, with these links the other way around.
    fn is_open(n: usize, ends: &[(usize, usize)], back: &[bool]) -> bool {
        let ways: Vec<(usize, usize)> = ends.iter().zip(back).filter(|(e, _)| e.0 != e.1).map(|(&(a, b), back)| if *back { (b, a) } else { (a, b) }).collect();
        let (mut into, mut next) = (vec![0; n], vec![Vec::new(); n]);
        for &(a, b) in &ways { into[b] += 1; next[a].push(b); }
        let mut free: Vec<usize> = (0..n).filter(|v| into[*v] == 0).collect();
        let mut seen = 0;
        while let Some(v) = free.pop() { seen += 1; for &w in &next[v] { into[w] -= 1; if into[w] == 0 { free.push(w); } } }
        seen == n
    }

    /// The ends of each link so that no way closes a loop: three ways to choose which ones go back.
    fn directions(&self) -> Vec<Vec<bool>> {
        let n = self.leaves.len();
        let ends: Vec<(usize, usize)> = self.links.iter().map(|l| (self.box_of(l.from), self.box_of(l.to))).collect();
        let mut next: Vec<Vec<usize>> = vec![Vec::new(); n];
        let mut into = vec![0; n];
        for (e, (a, b)) in ends.iter().enumerate() { if a != b { next[*a].push(e); into[*b] += 1; } }
        // The ones that a walk from the first boxes finds going back.
        let mut walked = vec![false; self.links.len()];
        let mut state = vec![0u8; n];
        for root in (0..n).filter(|v| into[*v] == 0).chain(0..n) {
            if state[root] != 0 { continue; }
            state[root] = 1;
            let mut stack = vec![(root, 0)];
            while let Some((v, i)) = stack.pop() {
                let Some(&e) = next[v].get(i) else { state[v] = 2; continue };
                stack.push((v, i + 1));
                let to = ends[e].1;
                if state[to] == 1 { walked[e] = true; } else if state[to] == 0 { state[to] = 1; stack.push((to, 0)); }
            }
        }
        // The ones that go against the order of Eades, Lin and Smyth.
        let (mut ins, mut outs) = (into.clone(), next.iter().map(Vec::len).collect::<Vec<_>>());
        let (mut left, mut right, mut taken) = (Vec::new(), Vec::new(), vec![false; n]);
        for _ in 0..n {
            let free = || (0..n).filter(|v| !taken[*v]);
            let (v, first) = if let Some(v) = free().find(|v| ins[*v] == 0) { (v, true) } else if let Some(v) = free().find(|v| outs[*v] == 0) { (v, false) } else {
                (free().min_by_key(|v| (ins[*v] as i32 - outs[*v] as i32, *v)).unwrap_or(0), true)
            };
            taken[v] = true;
            if first { left.push(v) } else { right.push(v) }
            for &(a, b) in &ends { if a == v && b != v { ins[b] -= 1; } if b == v && a != v { outs[a] -= 1; } }
        }
        let mut at = vec![0; n];
        for (i, v) in left.into_iter().chain(right.into_iter().rev()).enumerate() { at[v] = i; }
        let greedy: Vec<bool> = ends.iter().map(|(a, b)| at[*b] < at[*a]).collect();
        // The ones that go against the order of the text, when they close a loop.
        let reaches = |from: usize, to: usize| {
            let (mut seen, mut stack) = (vec![false; n], vec![from]);
            while let Some(v) = stack.pop() { if v == to { return true; } if !std::mem::replace(&mut seen[v], true) { stack.extend(next[v].iter().map(|e| ends[*e].1)); } }
            false
        };
        let written: Vec<bool> = ends.iter().map(|&(a, b)| b < a && reaches(b, a)).collect();
        let mut all = vec![walked];
        for one in [greedy, written] { if !all.contains(&one) { all.push(one); } }
        // The ones of a zone first, and of the others the last ones: a box out of a zone can be before it, when its lines go in and out.
        if !self.zones.is_empty() && !self.lanes && n <= BIG && all[0].contains(&true) {
            let zone = |v: usize| self.leaves[v].zone;
            let is_inner = |e: &usize| zone(ends[*e].0) == zone(ends[*e].1);
            let (inner, outer): (Vec<usize>, Vec<usize>) = (0..ends.len()).partition(is_inner);
            let (mut ways, mut back) = (vec![Vec::new(); n], vec![false; ends.len()]);
            for e in inner.into_iter().chain(outer.into_iter().rev()) {
                let (a, b) = ends[e];
                let (mut seen, mut stack) = (vec![false; n], vec![b]);
                while let Some(v) = stack.pop() { if !std::mem::replace(&mut seen[v], true) { stack.extend(&ways[v]); } }
                if seen[a] && a != b { back[e] = true; ways[b].push(a); } else { ways[a].push(b); }
            }
            if !all.contains(&back) { all.push(back); }
        }
        // The loops as the drawing of before had them open.
        if self.remembers() {
            let along = |v: usize| self.leaves[v].before.map(|p| self.uv(p.x, p.y).0);
            let back: Vec<bool> = ends.iter().enumerate().map(|(e, &(a, b))| match (along(a), along(b)) {
                _ if a == b || !reaches(b, a) => false,
                (Some(u), Some(w)) if u != w => w < u,
                _ => all[0][e],
            }).collect();
            if let Some(k) = all.iter().position(|one| *one == back) { all.swap(0, k); } else if Self::is_open(n, &ends, &back) { all.insert(0, back); }
        }
        all
    }
}

/* ---------- The layers and the order in them ---------- */

struct Layered<'a> {
    g: &'a Graph,
    back: &'a [bool],
    items: Vec<Item>,
    /// The items that each link goes through, from the first layer on.
    ways: Vec<Vec<usize>>,
    prev: Vec<Vec<usize>>, next: Vec<Vec<usize>>,
    range: Vec<(usize, usize)>,
    count: usize,
}
type Order = Vec<Vec<usize>>;

impl<'a> Layered<'a> {
    /// `level`: a line to another zone does not need another layer, so the two boxes may be one over the other. `tight`: the zones take few layers. `stay`: a line leaves the zone of its box at the far side of it, and not as soon as it can.
    fn new(g: &'a Graph, back: &'a [bool], tight: bool, stay: bool, level: bool) -> Option<Layered<'a>> {
        let (n, z) = (g.leaves.len(), g.zones.len());
        let mut count = n;
        let is_level = |l: &Link| level && g.zone_of(l.from) != g.zone_of(l.to);
        let labels: Vec<usize> = g.links.iter().enumerate().map(|(e, l)| if l.label.is_some() && !g.is_loop(e) && !is_level(l) { count += 1; count - 1 } else { NONE }).collect();
        // Each end of a line on a zone has its own gate there.
        let mut gates = vec![[NONE; 2]; g.links.len()];
        for (e, l) in g.links.iter().enumerate() {
            if g.is_loop(e) { continue; }
            for (k, end) in [l.from, l.to].into_iter().enumerate() { if g.end_zone(end).is_some() { gates[e][k] = count; count += 1; } }
        }
        let item = |e: usize, k: usize| if gates[e][k] == NONE { if k == 0 { g.links[e].from } else { g.links[e].to } } else { gates[e][k] };
        let first = count;
        let root = first + 2 * z;
        let mut arcs = Vec::new();
        for (e, l) in g.links.iter().enumerate() {
            if g.is_loop(e) { continue; }
            let (a, b) = if back[e] { (item(e, 1), item(e, 0)) } else { (item(e, 0), item(e, 1)) };
            if is_level(l) { arcs.push(Arc { from: a, to: b, long: 0, weight: 2 }); } else if labels[e] == NONE { arcs.push(Arc { from: a, to: b, long: 1, weight: 2 }); } else {
                arcs.extend([Arc { from: a, to: labels[e], long: 1, weight: 2 }, Arc { from: labels[e], to: b, long: 1, weight: 2 }]);
            }
        }
        for v in 0..root { arcs.push(Arc { from: root, to: v, long: 0, weight: 0 }); }
        for (v, leaf) in g.leaves.iter().enumerate() {
            if leaf.zone != NONE { arcs.extend([Arc { from: first + 2 * leaf.zone, to: v, long: 0, weight: 0 }, Arc { from: v, to: first + 2 * leaf.zone + 1, long: 0, weight: 0 }]); }
        }
        for (i, zone) in g.zones.iter().enumerate() {
            arcs.push(Arc { from: first + 2 * i, to: first + 2 * i + 1, long: 0, weight: if tight { 3 } else { 0 } });
            if zone.parent != NONE { arcs.extend([Arc { from: first + 2 * zone.parent, to: first + 2 * i, long: 0, weight: 0 }, Arc { from: first + 2 * i + 1, to: first + 2 * zone.parent + 1, long: 0, weight: 0 }]); }
        }
        // A line that comes to a zone finds it at its first layer, and one that leaves it goes out from the last one; the other way around when the
        // other end is inside. When that closes a loop, the gates go anywhere in their zones.
        let mut strict = Vec::new();
        for (e, l) in g.links.iter().enumerate() {
            for (k, end) in [l.from, l.to].into_iter().enumerate() {
                let (gate, Some(z)) = (gates[e][k], g.end_zone(end)) else { continue };
                if gate == NONE { continue; }
                arcs.extend([Arc { from: first + 2 * z, to: gate, long: 0, weight: 0 }, Arc { from: gate, to: first + 2 * z + 1, long: 0, weight: 0 }]);
                let is_last = (k == 0) != back[e];
                let is_inner = g.has(z, g.zone_of(if k == 0 { l.to } else { l.from }));
                for v in (0..n).filter(|v| g.has(z, g.leaves[*v].zone)) {
                    strict.push(if is_last != is_inner { Arc { from: v, to: gate, long: 0, weight: 0 } } else { Arc { from: gate, to: v, long: 0, weight: 0 } });
                }
            }
        }
        let held: Vec<Arc> = arcs.iter().chain(&strict).copied().collect();
        let rank = ranks(root + 1, &held, PIVOTS).or_else(|| ranks(root + 1, &arcs, PIVOTS))?;
        let mut used: Vec<i32> = rank[..first].to_vec();
        sort(&mut used, Ord::cmp);
        used.dedup();
        let layer = |v: usize| used.partition_point(|r| *r < rank[v]);
        let mut items: Vec<Item> = g.leaves.iter().enumerate().map(|(v, l)| {
            let ((u, size), room) = (g.uv(l.w, l.h), g.rooms(v));
            Item { kind: Kind::Leaf(v), zone: l.zone, layer: layer(v), u: u + room[0] + room[1], v: size + room[2] + room[3], port: 0.0 }
        }).collect();
        for (e, l) in g.links.iter().enumerate() {
            let (Some((w, h)), false) = (l.label, labels[e] == NONE) else { continue };
            // The text goes over the line, and at the right of one that goes down.
            let (u, v) = g.uv(w, h);
            items.push(Item { kind: Kind::Label(e), zone: NONE, layer: layer(labels[e]), u: u + 2.0 * LABEL_GAP, v: v + LABEL_GAP, port: if g.down { 0.0 } else { v + LABEL_GAP } });
        }
        for (e, l) in g.links.iter().enumerate() {
            for (k, end) in [l.from, l.to].into_iter().enumerate() {
                if let (true, Some(zone)) = (gates[e][k] != NONE, g.end_zone(end)) { items.push(Item { kind: Kind::Gate, zone, layer: layer(gates[e][k]), u: 0.0, v: 0.0, port: 0.0 }); }
            }
        }
        let mut range = vec![(usize::MAX, 0); z];
        for v in (0..n).chain(gates.iter().flatten().copied().filter(|v| *v != NONE)) { for zone in g.chain(items[v].zone) { let r: &mut (usize, usize) = &mut range[zone]; *r = (r.0.min(items[v].layer), r.1.max(items[v].layer)); } }
        if g.lanes { range.fill((0, used.len() - 1)); }
        let mut ways = vec![Vec::new(); g.links.len()];
        for e in 0..g.links.len() {
            if g.is_loop(e) { continue; }
            let (a, b) = if back[e] { (item(e, 1), item(e, 0)) } else { (item(e, 0), item(e, 1)) };
            let (za, zb) = (items[a].zone, items[b].zone);
            let common = g.common(za, zb);
            let zone_at = |at: usize| {
                let own = |zone: usize| g.chain(zone).take_while(|z| *z != common).find(|z| range[*z].0 <= at && at <= range[*z].1);
                if stay { own(za).or(own(zb)).unwrap_or(common) } else { common }
            };
            if items[a].layer == items[b].layer { continue; }
            let mut way = vec![a];
            for at in items[a].layer + 1..items[b].layer {
                if labels[e] != NONE && items[labels[e]].layer == at { items[labels[e]].zone = zone_at(at); way.push(labels[e]); continue; }
                items.push(Item { kind: Kind::Bend, zone: zone_at(at), layer: at, u: 0.0, v: 0.0, port: 0.0 });
                way.push(items.len() - 1);
            }
            way.push(b);
            ways[e] = way;
        }
        if items.len() > MOST_ITEMS { return None; }
        // A zone holds its place also in the layers where it has nothing.
        let mut held = vec![vec![false; used.len()]; z];
        for item in &items { for zone in g.chain(item.zone) { held[zone][item.layer] = true; } }
        for zone in 0..z { for at in range[zone].0..=range[zone].1 {
            if !held[zone][at] { items.push(Item { kind: Kind::Filler, zone, layer: at, u: 0.0, v: 0.0, port: 0.0 }); for up in g.chain(zone) { held[up][at] = true; } }
        } }
        let (mut prev, mut next) = (vec![Vec::new(); items.len()], vec![Vec::new(); items.len()]);
        for way in &ways { for p in way.windows(2) { next[p[0]].push(p[1]); prev[p[1]].push(p[0]); } }
        Some(Layered { g, back, items, ways, prev, next, range, count: used.len() })
    }

    /// The items of each layer in the order of a walk that starts at the first boxes, or in any order.
    fn start(&self, mut random: Option<&mut Random>) -> (Order, Vec<f64>) {
        let n = self.items.len();
        let mut key = vec![0.0; n];
        let mut zones: Vec<f64> = (0..self.g.zones.len()).map(|z| z as f64).collect();
        if let Some(random) = &mut random {
            for k in &mut key { *k = random.below(1 << 16) as f64; }
            if !self.g.lanes { for k in &mut zones { *k = random.below(1 << 16) as f64; } }
        } else { key = self.walk(); }
        (self.sorted(&key, &zones), zones)
    }

    /// The items in the order of the text: a walk that starts at the first boxes.
    fn walk(&self) -> Vec<f64> {
        let n = self.items.len();
        let (mut key, mut seen, mut at) = (vec![0.0; n], vec![false; n], 0.0);
        let mut roots: Vec<usize> = (0..n).collect();
        sort(&mut roots, |a, b| self.items[*a].layer.cmp(&self.items[*b].layer));
        for root in roots {
            let mut stack = vec![root];
            while let Some(v) = stack.pop() {
                if std::mem::replace(&mut seen[v], true) { continue; }
                key[v] = at;
                at += 1.0;
                stack.extend(self.next[v].iter().rev());
            }
        }
        key
    }

    fn sorted(&self, key: &[f64], zones: &[f64]) -> Order {
        let mut order = vec![Vec::new(); self.count];
        for (v, item) in self.items.iter().enumerate() { order[item.layer].push(v); }
        for layer in &mut order { self.sort(layer, key, zones); }
        order
    }

    fn known(&self, v: usize) -> Option<f64> {
        let Kind::Leaf(leaf) = self.items[v].kind else { return None };
        self.g.leaves[leaf].before.map(|p| self.g.uv(p.x, p.y).1)
    }

    /// The order of the drawing of before, with the new boxes beside the ones that they are joined to, and how many crossings it has.
    fn remembered(&self) -> (usize, Order) {
        let n = self.items.len();
        let mut at: Vec<Option<f64>> = (0..n).map(|v| self.known(v)).collect();
        for _ in 0..self.count {
            let mut found = Vec::new();
            for way in self.ways.iter().filter(|w| w.len() > 1) {
                let (a, b) = (way[0], way[way.len() - 1]);
                match (at[a], at[b]) { (Some(y), None) => found.push((b, y)), (None, Some(y)) => found.push((a, y)), _ => {} }
            }
            if found.is_empty() { break; }
            for (v, y) in found { at[v].get_or_insert(y + 0.5); }
        }
        let last = at.iter().flatten().copied().fold(0.0, f64::max) + 1.0;
        let mut key: Vec<f64> = at.iter().map(|y| y.unwrap_or(last)).collect();
        for way in &self.ways {
            let Some((a, b)) = way.first().zip(way.last()) else { continue };
            let (from, to, long) = (key[*a], key[*b], (way.len() - 1) as f64);
            for (i, v) in way.iter().enumerate().take(way.len() - 1).skip(1) { key[*v] = from + (to - from) * i as f64 / long; }
        }
        let zones: Vec<f64> = (0..self.g.zones.len()).map(|z| {
            let own: Vec<f64> = (0..n).filter(|v| matches!(self.items[*v].kind, Kind::Leaf(_)) && self.g.has(z, self.items[*v].zone)).map(|v| key[v]).collect();
            if self.g.lanes || own.is_empty() { z as f64 } else { own.iter().sum::<f64>() / own.len() as f64 }
        }).collect();
        let mut order = self.sorted(&key, &zones);
        let mut place = self.places(&order);
        self.swap(&mut order, &mut place, |a, b| self.known(a).is_some() && self.known(b).is_some());
        (self.crossings_of(&order, &place), order)
    }

    fn places(&self, order: &Order) -> Vec<usize> {
        let mut place = vec![0; self.items.len()];
        for layer in order { for (i, v) in layer.iter().enumerate() { place[*v] = i; } }
        place
    }

    /// How many neighbours are not in the order of the text.
    fn unwritten(order: &Order, walk: &[f64]) -> usize { order.iter().map(|l| l.windows(2).filter(|p| walk[p[0]] > walk[p[1]]).count()).sum() }

    /// Puts neighbours in the order of the text where that crosses nothing more, or all of them the other way around when that is nearer to it.
    fn as_written(&self, order: &mut Order, walk: &[f64]) {
        if !self.g.lanes {
            let turned: Order = order.iter().map(|l| l.iter().rev().copied().collect()).collect();
            if Self::unwritten(&turned, walk) < Self::unwritten(order, walk) { *order = turned; }
        }
        let mut place = self.places(order);
        for _ in 0..8 {
            let mut is_better = false;
            for layer in order.iter_mut() {
                for i in 1..layer.len() {
                    let (a, b) = (layer[i - 1], layer[i]);
                    if walk[a] < walk[b] || self.items[a].zone != self.items[b].zone { continue; }
                    let (now, then) = self.both_ways(a, b, &place);
                    if then <= now { layer.swap(i - 1, i); (place[a], place[b]) = (i, i - 1); is_better = true; }
                }
            }
            if !is_better { break; }
        }
    }

    /// The crossings of the lines of two neighbours, as they are and the other way around.
    fn both_ways(&self, a: usize, b: usize, place: &[usize]) -> (usize, usize) {
        let (mut now, mut then) = (0, 0);
        for side in [&self.prev, &self.next] {
            for x in &side[a] { for y in &side[b] { now += (place[*y] < place[*x]) as usize; then += (place[*x] < place[*y]) as usize; } }
        }
        (now, then)
    }

    /// Sorts a layer by the keys, with what each zone has together and the zones in their own order, which is the same in all the layers.
    fn sort(&self, layer: &mut Vec<usize>, key: &[f64], zones: &[f64]) {
        if self.g.zones.is_empty() { sort(layer, |a, b| key[*a].total_cmp(&key[*b])); return; }
        let all = std::mem::take(layer);
        self.sort_in(NONE, all, key, zones, layer);
    }
    fn sort_in(&self, zone: usize, mut items: Vec<usize>, key: &[f64], zones: &[f64], out: &mut Vec<usize>) {
        if items.iter().all(|v| self.items[*v].zone == zone) {
            sort(&mut items, |a, b| key[*a].total_cmp(&key[*b]));
            out.append(&mut items);
            return;
        }
        // An item by itself, or a zone with what it has.
        let mut own: Vec<(f64, usize, Vec<usize>)> = Vec::new();
        let mut parts: Vec<(usize, Vec<usize>)> = Vec::new();
        for v in items {
            if self.items[v].zone == zone { own.push((key[v], v, Vec::new())); continue; }
            let child = self.g.child(zone, self.items[v].zone);
            match parts.iter_mut().find(|p| p.0 == child) { Some(p) => p.1.push(v), None => parts.push((child, vec![v])) }
        }
        sort(&mut parts, |a, b| zones[a.0].total_cmp(&zones[b.0]).then(a.0.cmp(&b.0)));
        // The mean of each zone, made to grow in the order of the zones.
        let mut blocks: Vec<(f64, f64, usize)> = Vec::new();
        for (_, list) in &parts {
            blocks.push((list.iter().map(|v| key[*v]).sum::<f64>(), list.len() as f64, 1));
            while let [.., a, b] = blocks[..] {
                if a.0 / a.1 <= b.0 / b.1 { break; }
                blocks.pop();
                *blocks.last_mut().unwrap_or(&mut (0.0, 0.0, 0)) = (a.0 + b.0, a.1 + b.1, a.2 + b.2);
            }
        }
        let means = blocks.iter().flat_map(|b| std::iter::repeat_n(b.0 / b.1, b.2));
        let mut all: Vec<(f64, usize, Vec<usize>)> = parts.into_iter().zip(means).map(|((z, list), mean)| (mean, z, list)).collect();
        all.append(&mut own);
        sort(&mut all, |a, b| a.0.total_cmp(&b.0));
        for (_, one, list) in all { if list.is_empty() { out.push(one); } else { self.sort_in(one, list, key, zones, out); } }
    }

    fn crossings_of(&self, order: &Order, place: &[usize]) -> usize {
        let mut sum = 0;
        for (i, layer) in order.iter().enumerate().skip(1) {
            let (mut tree, mut count) = (vec![0usize; layer.len() + 1], 0);
            for v in &order[i - 1] {
                // The lines of one item do not cross, so they are added after all of them are looked at.
                for to in &self.next[*v] {
                    let mut at = place[*to] + 1;
                    sum += count;
                    while at > 0 { sum -= tree[at]; at &= at - 1; }
                }
                for to in &self.next[*v] {
                    let mut at = place[*to] + 1;
                    while at <= layer.len() { tree[at] += 1; at += at & at.wrapping_neg(); }
                }
                count += self.next[*v].len();
            }
        }
        sum
    }

    /// Goes through the layers many times, and keeps the order with the fewest crossings.
    fn sweep(&self, mut order: Order, mut zones: Vec<f64>, sweeps: usize) -> (usize, Order) {
        let n = self.items.len();
        let mut place = self.places(&order);
        let mut best = (self.crossings_of(&order, &place), order.clone());
        let mut key = vec![0.0; n];
        let mut idle = 0;
        for turn in 0..sweeps {
            if best.0 == 0 || idle >= 4 { break; }
            let ahead = turn % 2 == 0;
            if !self.g.zones.is_empty() && !self.g.lanes && turn > 0 && turn % 3 == 0 {
                // Where the lines pull each zone.
                let mut pull = vec![(0.0, 0.0); zones.len()];
                let middle = |v: usize| place[v] as f64 - order[self.items[v].layer].len() as f64 / 2.0;
                for v in 0..n {
                    for other in self.prev[v].iter().chain(&self.next[v]) { for z in self.g.chain(self.items[v].zone) { if !self.g.has(z, self.items[*other].zone) { pull[z].0 += middle(*other); pull[z].1 += 1.0; } } }
                }
                for (z, p) in pull.iter().enumerate() { if p.1 > 0.0 { zones[z] = p.0 / p.1; } }
                // In all the layers at once: two zones with another order in only one of them would leave no place for both.
                for (v, k) in key.iter_mut().enumerate() { *k = place[v] as f64; }
                for layer in &mut order { self.sort(layer, &key, &zones); for (i, v) in layer.iter().enumerate() { place[*v] = i; } }
            }
            for step in 1..self.count {
                let at = if ahead { step } else { self.count - 1 - step };
                for (i, v) in order[at].iter().enumerate() {
                    let near = if ahead { &self.prev[*v] } else { &self.next[*v] };
                    key[*v] = if near.is_empty() { i as f64 } else {
                        let other = order[if ahead { at - 1 } else { at + 1 }].len().max(1) as f64;
                        // In the measure of this layer, so that the ones with no line keep their place among the others.
                        (near.iter().map(|o| place[*o] as f64 + 0.5).sum::<f64>() / near.len() as f64) * order[at].len() as f64 / other - 0.5
                    };
                }
                let mut layer = std::mem::take(&mut order[at]);
                self.sort(&mut layer, &key, &zones);
                for (i, v) in layer.iter().enumerate() { place[*v] = i; }
                order[at] = layer;
            }
            self.swap(&mut order, &mut place, |_, _| false);
            let found = self.crossings_of(&order, &place);
            if found < best.0 { best = (found, order.clone()); idle = 0; } else { idle += 1; }
        }
        best
    }

    /// Two that are side by side change their places when that leaves fewer crossings.
    fn swap(&self, order: &mut Order, place: &mut [usize], is_held: impl Fn(usize, usize) -> bool) {
        for _ in 0..4 {
            let mut is_better = false;
            for layer in order.iter_mut() {
                for i in 1..layer.len() {
                    let (a, b) = (layer[i - 1], layer[i]);
                    if self.items[a].zone != self.items[b].zone || is_held(a, b) { continue; }
                    let (now, then) = self.both_ways(a, b, place);
                    if then < now { layer.swap(i - 1, i); (place[a], place[b]) = (i, i - 1); is_better = true; }
                }
            }
            if !is_better { break; }
        }
    }
}

/* ---------- The places ---------- */

/// A line between two layers: the items that it joins and where it ends at each one.
struct Hop { link: usize, a: usize, b: usize, at: [f64; 2], track: f64 }

impl Layered<'_> {
    fn gap(&self, a: usize, b: usize, zone: usize) -> f64 {
        let soft = |k: Kind| !matches!(k, Kind::Leaf(_));
        let (a, b) = (self.items[a].kind, self.items[b].kind);
        if a == Kind::Filler || b == Kind::Filler { 0.0 }
        else if matches!((a, b), (Kind::Label(_), Kind::Label(_))) { 8.0 }
        else if soft(a) && soft(b) { LINE_GAP }
        else if soft(a) || soft(b) { LINE_NODE_GAP }
        else if zone == NONE { NODE_GAP } else { INNER_NODE_GAP }
    }

    /// Where each item starts along its layer, and each zone starts and ends.
    fn along(&self, order: &Order, hops: &[Hop]) -> Option<(Vec<f64>, Vec<(f64, f64)>)> {
        let (g, n, z) = (self.g, self.items.len(), self.g.zones.len());
        let root = n + 2 * z;
        let (top, bottom) = (|z: usize| n + 2 * z, |z: usize| n + 2 * z + 1);
        let mut arcs: Vec<Arc> = (0..root).map(|v| Arc { from: root, to: v, long: 0, weight: 0 }).collect();
        let whole = |v: f64| v.ceil() as i32;
        for (i, zone) in g.zones.iter().enumerate() {
            arcs.push(Arc { from: top(i), to: bottom(i), long: if g.down { whole(zone.wide) } else { 0 }, weight: 1 });
            if zone.parent != NONE {
                let (before, after) = g.beside(zone.parent);
                arcs.extend([Arc { from: top(zone.parent), to: top(i), long: whole(before + g.rim(i)), weight: 0 }, Arc { from: bottom(i), to: bottom(zone.parent), long: whole(after), weight: 0 }]);
            }
        }
        for layer in order {
            for (i, &v) in layer.iter().enumerate() {
                let item = &self.items[v];
                let (before, after) = if item.zone == NONE { (0.0, 0.0) } else { g.beside(item.zone) };
                let last = i.checked_sub(1).map(|i| layer[i]);
                if item.zone != NONE {
                    if last.is_none_or(|o| self.items[o].zone != item.zone) { arcs.push(Arc { from: top(item.zone), to: v, long: whole(before), weight: 0 }); }
                    if layer.get(i + 1).is_none_or(|o| self.items[*o].zone != item.zone) { arcs.push(Arc { from: v, to: bottom(item.zone), long: whole(item.v + after), weight: 0 }); }
                }
                let Some(o) = last else { continue };
                let other = &self.items[o];
                let common = g.common(other.zone, item.zone);
                if other.zone == item.zone { arcs.push(Arc { from: o, to: v, long: whole(other.v + self.gap(o, v, common)), weight: 0 }); continue; }
                let (za, zb) = (g.child(common, other.zone), g.child(common, item.zone));
                let (from, long) = if za == NONE { (o, other.v) } else { (bottom(za), 0.0) };
                let to = if zb == NONE { v } else { top(zb) };
                let line = |z: usize, k: Kind| z == NONE && !matches!(k, Kind::Leaf(_));
                let gap = if line(za, other.kind) || line(zb, item.kind) { LINE_GAP } else { NODE_GAP };
                arcs.push(Arc { from, to, long: whole(long + gap + if zb == NONE { 0.0 } else { g.rim(zb) }), weight: 0 });
            }
        }
        let (is_huge, mut pulls) = (n > HUGE, Vec::new());
        for (i, h) in hops.iter().enumerate() {
            let is_leaf = |v: usize| matches!(self.items[v].kind, Kind::Leaf(_));
            let weight = match (is_leaf(h.a), is_leaf(h.b)) {
                (false, false) => 8,
                (true, true) if self.next[h.a].len() == 1 && self.prev[h.b].len() == 1 => 4,
                (true, true) => 2,
                _ => 3,
            };
            let apart = (h.at[1] - h.at[0]) as i32;
            if is_huge { pulls.push(Pull { a: h.a, b: h.b, apart: -apart, weight }); continue; }
            arcs.extend([Arc { from: root + 1 + i, to: h.a, long: apart.max(0), weight }, Arc { from: root + 1 + i, to: h.b, long: apart.max(0) - apart, weight }]);
        }
        let rank = if is_huge {
            settled(root + 1, &arcs, &pulls, |v| if v < n || v == root { 0 } else if (v - n) % 2 == 0 { 1 } else { -1 }, SETTLING)?
        } else { ranks(root + 1 + hops.len(), &arcs, PIVOTS)? };
        Some((rank[..n].iter().map(|r| *r as f64).collect(), (0..z).map(|i| (rank[top(i)] as f64, rank[bottom(i)] as f64)).collect()))
    }

    /// The hops between each layer and the next one, with the ends of the ones of a box spread along its side.
    fn hops(&self, order: &Order) -> Vec<Hop> {
        let place = self.places(order);
        let mut hops: Vec<Hop> = self.ways.iter().enumerate().flat_map(|(link, way)| way.windows(2).map(move |p| Hop { link, a: p[0], b: p[1], at: [0.0; 2], track: 0.0 })).collect();
        let mut sides: Vec<[Vec<usize>; 2]> = vec![[Vec::new(), Vec::new()]; self.items.len()];
        for (i, h) in hops.iter().enumerate() { sides[h.a][0].push(i); sides[h.b][1].push(i); }
        for (v, item) in self.items.iter().enumerate() {
            for (end, list) in sides[v].iter_mut().enumerate() {
                let Kind::Leaf(leaf) = item.kind else { for i in list { hops[*i].at[end] = item.port; } continue };
                let to = |i: usize| place[if end == 0 { hops[i].b } else { hops[i].a }];
                sort(list, |a, b| to(*a).cmp(&to(*b)));
                let room = self.g.rooms(leaf);
                let size = item.v - room[2] - room[3];
                for (k, i) in list.iter().enumerate() { hops[*i].at[end] = room[2] + round(self.port(hops[*i].link, end).unwrap_or(size * (k + 1) as f64 / (list.len() + 1) as f64)); }
            }
        }
        hops
    }

    /// How far along its box a line has to end, when it is at a port of the side that looks at the other layer.
    fn port(&self, link: usize, end: usize) -> Option<f64> {
        let (side, along) = self.g.links[link].ports[if self.back[link] { 1 - end } else { end }]?;
        let facing = match (self.g.down, end) { (false, 0) => 1, (false, _) => 0, (true, 0) => 3, _ => 2 };
        (side == facing).then_some(along)
    }

    /// Moves the ends along their boxes when that makes a line straight.
    fn straighten(&self, hops: &mut [Hop], at: &[f64]) {
        let mut sides: Vec<[Vec<usize>; 2]> = vec![[Vec::new(), Vec::new()]; self.items.len()];
        for (i, h) in hops.iter().enumerate() { sides[h.a][0].push(i); sides[h.b][1].push(i); }
        for (v, item) in self.items.iter().enumerate() {
            let Kind::Leaf(leaf) = item.kind else { continue };
            if self.g.leaves[leaf].centered { continue; }
            let room = self.g.rooms(leaf);
            let (low, high) = (room[2], item.v - room[3]);
            let corner = TRACK.min((high - low) / 4.0);
            for (end, list) in sides[v].iter_mut().enumerate() {
                // One that is alone stays in the middle.
                if list.len() == 1 { continue; }
                sort(list, |a, b| hops[*a].at[end].total_cmp(&hops[*b].at[end]));
                for k in 0..list.len() {
                    let h = &hops[list[k]];
                    if self.port(h.link, end).is_some() { continue; }
                    let other = if end == 0 { h.b } else { h.a };
                    let want = at[other] + h.at[1 - end] - at[v];
                    let before = if k == 0 { low + corner } else { hops[list[k - 1]].at[end] + LINE_GAP };
                    let after = list.get(k + 1).map_or(high - corner, |n| hops[*n].at[end] - LINE_GAP);
                    if want >= before && want <= after { hops[list[k]].at[end] = want; }
                }
            }
        }
    }

    /// Gives a track to each run between two layers, so that they cross the least. How many tracks there are.
    fn tracks(hops: &mut [Hop], list: &[usize], at: &[f64]) -> usize {
        let ends = |h: &Hop| (at[h.a] + h.at[0], at[h.b] + h.at[1]);
        let runs: Vec<(usize, f64, f64)> = list.iter().map(|i| { let (a, b) = ends(&hops[*i]); (*i, a, b) }).filter(|r| (r.1 - r.2).abs() > 0.5).collect();
        let n = runs.len();
        if n > MANY_RUNS {
            // The first track that is free where the run starts: as many as the runs that are side by side.
            let mut all: Vec<(f64, f64, usize)> = runs.iter().map(|r| (r.1.min(r.2), r.1.max(r.2) + LINE_GAP, r.0)).collect();
            sort(&mut all, |a, b| a.0.total_cmp(&b.0).then(a.2.cmp(&b.2)));
            let mut ends: Vec<f64> = Vec::new();
            for (low, high, hop) in all {
                let track = ends.iter().position(|end| *end <= low).unwrap_or_else(|| { ends.push(0.0); ends.len() - 1 });
                ends[track] = high;
                hops[hop].track = (track + 1) as f64;
            }
            return ends.len();
        }
        let meets = |s: &(usize, f64, f64), t: &(usize, f64, f64)| s.1.min(s.2) < t.1.max(t.2) + LINE_GAP && t.1.min(t.2) < s.1.max(s.2) + LINE_GAP;
        let within = |v: f64, r: &(usize, f64, f64)| v > r.1.min(r.2) && v < r.1.max(r.2);
        // What it costs that `s` has its track before the one of `t`.
        let cost = |s: &(usize, f64, f64), t: &(usize, f64, f64)| within(t.1, s) as i32 + within(s.2, t) as i32 + if (s.2 - t.1).abs() < 4.0 { 50 } else { 0 };
        let mut wins = vec![vec![0; n]; n];
        for i in 0..n { for j in 0..n { if i != j && meets(&runs[i], &runs[j]) { wins[i][j] = cost(&runs[j], &runs[i]) - cost(&runs[i], &runs[j]); } } }
        let (mut left, mut track, mut most): (Vec<usize>, Vec<usize>, usize) = ((0..n).collect(), vec![0; n], 0);
        let mut done: Vec<usize> = Vec::new();
        while !left.is_empty() {
            let score = |i: usize| (left.iter().map(|j| wins[i][*j].min(0)).sum::<i32>(), left.iter().map(|j| wins[i][*j]).sum::<i32>());
            let k = (0..left.len()).max_by_key(|k| (score(left[*k]), std::cmp::Reverse(*k))).unwrap_or(0);
            let i = left.remove(k);
            track[i] = done.iter().filter(|j| meets(&runs[i], &runs[**j])).map(|j| track[*j]).max().unwrap_or(0) + 1;
            most = most.max(track[i]);
            hops[runs[i].0].track = track[i] as f64;
            done.push(i);
        }
        most
    }

    fn draw(&self, order: &Order) -> Option<Drawing> {
        let g = self.g;
        let mut hops = self.hops(order);
        let (at, zones_v) = self.along(order, &hops)?;
        self.straighten(&mut hops, &at);
        let mut between = vec![Vec::new(); self.count];
        for (i, h) in hops.iter().enumerate() { between[self.items[h.a].layer].push(i); }
        let size: Vec<f64> = order.iter().map(|l| l.iter().map(|v| self.items[*v].u).fold(0.0, f64::max)).collect();
        // The zones that start or end at each layer, the ones inside first.
        let depth = |z: usize| g.chain(z).count();
        let mut zones: Vec<usize> = (0..g.zones.len()).filter(|z| self.range[*z].0 != usize::MAX).collect();
        sort(&mut zones, |a, b| depth(*b).cmp(&depth(*a)));
        let mut starts = vec![0.0; self.count];
        let mut zones_u = vec![(0.0, 0.0); g.zones.len()];
        let mut u = 0.0;
        let (mut first, mut last) = (vec![0.0; g.zones.len()], vec![0.0; g.zones.len()]);
        for &z in &zones {
            let own = |list: &[f64], end: fn(&(usize, usize)) -> usize| zones.iter().filter(|c| g.zones[**c].parent == z && end(&self.range[**c]) == end(&self.range[z])).map(|c| list[*c]).fold(0.0, f64::max);
            first[z] = g.ahead(z).0 + own(&first, |r| r.0);
            last[z] = g.ahead(z).1 + own(&last, |r| r.1);
        }
        for at_layer in 0..self.count {
            let opens = zones.iter().filter(|z| self.range[**z].0 == at_layer).map(|z| first[*z]).fold(0.0, f64::max);
            starts[at_layer] = u + opens;
            for &z in &zones { if self.range[z].0 == at_layer { zones_u[z].0 = starts[at_layer] - first[z]; } }
            let end = starts[at_layer] + size[at_layer];
            let mut closes: f64 = 0.0;
            for &z in &zones {
                if self.range[z].1 != at_layer { continue; }
                let inside = zones.iter().filter(|c| g.zones[**c].parent == z).map(|c| zones_u[*c].1).fold(end, f64::max);
                let wide = if g.down { 0.0 } else { g.zones[z].wide };
                zones_u[z].1 = (inside + g.ahead(z).1).max(end + last[z]).max(zones_u[z].0 + wide);
                closes = closes.max(zones_u[z].1 - end);
            }
            let count = Self::tracks(&mut hops, &between[at_layer], &at);
            if at_layer + 1 == self.count { break; }
            let next_opens = zones.iter().filter(|z| self.range[**z].0 == at_layer + 1).map(|z| first[*z]).fold(0.0, f64::max);
            let room = if count == 0 { 0.0 } else { 2.0 * TRACK_ROOM + (count - 1) as f64 * TRACK };
            let is_inner = closes == 0.0 && next_opens == 0.0 && !g.zones.is_empty();
            let soft = |l: usize| order[l].iter().all(|v| !matches!(self.items[*v].kind, Kind::Leaf(_)));
            // Between a layer of texts and the next one there is no box to keep apart.
            let least = if soft(at_layer) || soft(at_layer + 1) { TRACK_ROOM } else if is_inner { INNER_LAYER_GAP } else { LAYER_GAP };
            let free = room.max(least - closes - next_opens).max(if closes > 0.0 && next_opens > 0.0 { TRACK_ROOM } else { 0.0 });
            let from = end + closes + (free - (count.max(1) - 1) as f64 * TRACK) / 2.0;
            for i in &between[at_layer] { if hops[*i].track > 0.0 { hops[*i].track = from + (hops[*i].track - 1.0) * TRACK; } }
            u = end + closes + free;
        }
        let point = |u: f64, v: f64| if g.down { P { x: round(v), y: round(u) } } else { P { x: round(u), y: round(v) } };
        let boxed = |u: f64, v: f64, us: f64, vs: f64| { let p = point(u, v); let (w, h) = if g.down { (vs, us) } else { (us, vs) }; B { x: p.x, y: p.y, w, h } };
        let middle = |v: usize| starts[self.items[v].layer] + (size[self.items[v].layer] - self.items[v].u) / 2.0;
        let leaves: Vec<B> = g.leaves.iter().enumerate().map(|(v, l)| { let (room, (us, vs)) = (g.rooms(v), g.uv(l.w, l.h)); boxed(middle(v) + room[0], at[v] + room[2], us, vs) }).collect();
        let mut lines: Vec<(Vec<P>, Option<B>)> = vec![(Vec::new(), None); g.links.len()];
        let side = |v: usize, far: bool| {
            let Kind::Leaf(leaf) = self.items[v].kind else { return middle(v) };
            let b = leaves[leaf];
            match (g.down, far) { (false, false) => b.x, (false, true) => b.right(), (true, false) => b.y, (true, true) => b.bottom() }
        };
        for h in &hops {
            let (va, vb) = (at[h.a] + h.at[0], at[h.b] + h.at[1]);
            let line = &mut lines[h.link].0;
            if line.is_empty() { line.push(point(side(h.a, true), va)); }
            if h.track > 0.0 { line.extend([point(h.track, va), point(h.track, vb)]); }
            if let Kind::Leaf(_) | Kind::Gate = self.items[h.b].kind { line.push(point(side(h.b, false), vb)); }
        }
        let zones: Vec<B> = (0..g.zones.len()).map(|z| boxed(zones_u[z].0, zones_v[z].0, zones_u[z].1 - zones_u[z].0, zones_v[z].1 - zones_v[z].0)).collect();
        for (e, l) in g.links.iter().enumerate() {
            if g.is_loop(e) { continue; }
            if self.ways[e].is_empty() { if let (Some(a), Some(b)) = (leaves.get(l.from), leaves.get(l.to)) { lines[e].0 = between_lanes(a, b, &[]); } } else {
                lines[e].0 = simplified(&lines[e].0);
                if self.back[e] { lines[e].0.reverse(); }
                for (start, end, other) in [(true, l.from, l.to), (false, l.to, l.from)] {
                    let Some(z) = g.end_zone(end) else { continue };
                    let is_inner = g.has(z, g.zone_of(other));
                    to_border(&mut lines[e].0, start, &zones[z], if is_inner { Some((g.down, start == self.back[e])) } else { None });
                }
            }
            let Some((w, h)) = l.label else { continue };
            let Some(v) = self.items.iter().position(|i| i.kind == Kind::Label(e)) else {
                lines[e].1 = Some(beside(&lines[e].0, (w, h)));
                continue;
            };
            let p = point(middle(v) + LABEL_GAP, at[v] + if g.down { LABEL_GAP } else { 0.0 });
            lines[e].1 = Some(B { x: p.x, y: p.y, w, h });
        }
        self.loops(leaves.iter().chain(&zones), &mut lines);
        let mut out = Drawing { w: 0.0, h: 0.0, leaves, zones, lines };
        out.frame();
        Some(out)
    }

    fn loops<'b>(&self, boxes: impl Iterator<Item = &'b B>, lines: &mut [(Vec<P>, Option<B>)]) {
        let g = self.g;
        for (v, b) in boxes.enumerate() {
            for (nth, (e, l)) in g.links.iter().enumerate().filter(|(_, l)| l.from == v && l.to == v).enumerate() {
                if g.corner.is_some() {
                    let far = LOOP + nth as f64 * LOOP_STEP;
                    let (sx, ey) = (b.right() - 40f64.min(b.w / 2.0), b.y + LOOP.min(b.h / 2.0));
                    lines[e] = (vec![P { x: sx, y: b.y }, P { x: sx, y: b.y - far }, P { x: b.right() + far, y: b.y - far }, P { x: b.right() + far, y: ey }, P { x: b.right(), y: ey }], l.label.map(|(w, h)| B { x: b.right() - w / 2.0, y: b.y - far - LABEL_GAP - h, w, h }));
                    continue;
                }
                let deep = g.loop_depth(nth, l);
                let long = if g.down { b.h } else { b.w };
                let half = (long / 2.0 - 4.0).min(LOOP_STEP + nth as f64 * LOOP_STEP / 2.0);
                let c = b.center();
                lines[e] = if g.down {
                    (vec![P { x: b.x, y: c.y - half }, P { x: b.x - deep, y: c.y - half }, P { x: b.x - deep, y: c.y + half }, P { x: b.x, y: c.y + half }], l.label.map(|(w, h)| B { x: b.x - deep - LABEL_GAP - w, y: round(c.y - h / 2.0), w, h }))
                } else {
                    (vec![P { x: c.x - half, y: b.y }, P { x: c.x - half, y: b.y - deep }, P { x: c.x + half, y: b.y - deep }, P { x: c.x + half, y: b.y }], l.label.map(|(w, h)| B { x: round(c.x - w / 2.0), y: b.y - deep - LABEL_GAP - h, w, h }))
                };
            }
        }
    }
}

/// Ends a line on the border of a zone: where it comes in, or at the far side when it is from inside (`inner`: whether it goes down, and far).
fn to_border(line: &mut Vec<P>, start: bool, zone: &B, inner: Option<(bool, bool)>) {
    if line.len() < 2 { return; }
    if start { line.reverse(); }
    if let Some((down, far)) = inner {
        let last = line.len() - 1;
        let edge = match (down, far) { (false, true) => zone.right(), (false, false) => zone.x, (true, true) => zone.bottom(), (true, false) => zone.y };
        if down { line[last].y = edge; } else { line[last].x = edge; }
    } else {
        let inside = |p: P| p.x > zone.x && p.x < zone.right() && p.y > zone.y && p.y < zone.bottom();
        for i in 1..line.len() {
            let (a, b) = (line[i - 1], line[i]);
            if inside(a) || !run_inside(a, b, zone) { continue; }
            let clip = |v: f64, from: f64, lo: f64, hi: f64| if from <= lo { lo } else if from >= hi { hi } else { v };
            line[i] = if a.y == b.y { P { x: clip(b.x, a.x, zone.x, zone.right()), y: a.y } } else { P { x: a.x, y: clip(b.y, a.y, zone.y, zone.bottom()) } };
            line.truncate(i + 1);
            break;
        }
    }
    if start { line.reverse(); }
}

/// The line of two boxes in the same layer of a drawing with lanes, which go one over the other.
fn between_lanes(a: &B, b: &B, tops: &[f64]) -> Vec<P> {
    let (up, low) = if a.y < b.y { (a, b) } else { (b, a) };
    let (x0, x1, middle) = (round(up.center().x), round(low.center().x), round((up.bottom() + low.y) / 2.0));
    // One to the first row of its lane goes under the title, in the room that there is for it.
    let middle = tops.iter().find(|t| low.y >= **t && low.y < **t + TRACK_ROOM).map_or(middle, |t| t - LINE_GAP);
    let mut line = simplified(&[P { x: x0, y: up.bottom() }, P { x: x0, y: middle }, P { x: x1, y: middle }, P { x: x1, y: low.y }]);
    if a.y >= b.y { line.reverse(); }
    line
}

impl Drawing {
    fn moved(&mut self, x: f64, y: f64) {
        for b in self.leaves.iter_mut().chain(&mut self.zones) { b.x += x; b.y += y; }
        for (p, label) in &mut self.lines { for p in p { p.x += x; p.y += y; } if let Some(b) = label { b.x += x; b.y += y; } }
    }
    fn around(&self) -> B {
        around(self.leaves.iter().chain(&self.zones).chain(self.lines.iter().filter_map(|l| l.1.as_ref())).flat_map(B::corners).chain(self.lines.iter().flat_map(|l| l.0.iter().copied())))
    }
    /// Puts everything from the margin on.
    fn frame(&mut self) {
        let b = self.around();
        self.moved(MARGIN - b.x, MARGIN - b.y);
        (self.w, self.h) = ((b.w + 2.0 * MARGIN).ceil(), (b.h + 2.0 * MARGIN).ceil());
    }
}

/* ---------- The choice ---------- */

/// The port where a line ends, when it got there: it cannot go to another place of its box.
fn dock_of(l: &Link, end: usize, leaves: &[B], line: &[P]) -> Option<Dock> {
    let n = [l.from, l.to][end];
    let ((side, along), b) = (l.ports[end]?, leaves.get(n)?);
    let p = *if end == 0 { line.first() } else { line.last() }?;
    let at = match side { 0 => P { x: b.x, y: b.y + along }, 1 => P { x: b.right(), y: b.y + along }, 2 => P { x: b.x + along, y: b.y }, _ => P { x: b.x + along, y: b.bottom() } };
    ((p.x - at.x).abs() <= 1.0 && (p.y - at.y).abs() <= 1.0).then_some(Dock { side, p, port: (4 * n + side) as f64 * 1e5 + round(along) })
}

fn tidy_of(g: &Graph, d: &Drawing, room: Room) -> Tidy {
    let mut nodes: Vec<Node> = g.leaves.iter().zip(&d.leaves).map(|(l, b)| Node { body: *b, room: *b, centered: l.centered, turn: None, outline: None }).collect();
    // The head of a zone that has lines of its own is a box for the others.
    for (z, b) in d.zones.iter().enumerate() {
        let end = g.leaves.len() + z;
        let has_lines = g.links.iter().any(|l| l.from == end || l.to == end);
        let body = if has_lines { B { h: (g.zones[z].top - 8.0).max(0.0), ..*b } } else { B { x: -1e6, y: -1e6, w: 0.0, h: 0.0 } };
        nodes.push(Node { body, room: body, centered: false, turn: None, outline: None });
    }
    let edges = g.links.iter().enumerate().map(|(e, l)| Edge { from: l.from, to: l.to, fixed: false, style: Style::Ortho, side: 0.0, label_at: false, clear: false, exit_at: false, enter_at: false, size: l.label, docks: [0, 1].map(|end| dock_of(l, end, &d.leaves, &d.lines[e].0)) }).collect();
    let titles = g.zones.iter().zip(&d.zones).map(|(z, b)| B { x: b.x + 8.0, y: b.y + 6.0, w: (z.wide - 16.0).max(0.0), h: (z.top - 16.0).max(0.0) }).collect();
    Tidy::new(nodes, edges, d.zones.clone(), titles, d.lines.clone(), room)
}

/// What it costs without what is wrong.
fn plain(d: &Drawing) -> f64 { d.lines.iter().map(|l| cost_of(&l.0)).sum::<f64>() + d.w + d.h }

/// What a drawing costs: what is wrong with its lines, how long they are and the room that it takes.
fn cost(f: &Faults, d: &Drawing) -> f64 {
    3_000.0 * (f[0] + f[1]) + 250.0 * f[2] + 120.0 * f[3] + f[4] + 1.0 * (d.w + d.h)
}

/// What it costs that a drawing is not in the order of the text, or that its boxes are not where they were.
fn unlike(g: &Graph, f: &Faults, d: &Drawing) -> f64 {
    let n = g.leaves.len();
    let of = |v: usize| { let c = d.leaves[v].center(); g.uv(c.x, c.y) };
    if g.remembers() {
        let moved: Vec<(f64, f64)> = g.leaves.iter().enumerate().filter_map(|(v, l)| l.before.map(|p| { let c = d.leaves[v].center(); (c.x - p.x, c.y - p.y) })).collect();
        let off = |mut list: Vec<f64>| { sort(&mut list, f64::total_cmp); let middle = list[list.len() / 2]; list.iter().map(|v| (v - middle).abs()).sum::<f64>() };
        let far = off(moved.iter().map(|m| m.0).collect()) + off(moved.iter().map(|m| m.1).collect());
        return MOVED * far / (far + MOVED);
    }
    let mut wrong = 0.0;
    let mut sides = vec![[Vec::new(), Vec::new()]; n];
    for l in &g.links { if l.from < n && l.to < n && l.from != l.to { sides[l.from][0].push(l.to); sides[l.to][1].push(l.from); } }
    for list in sides.iter().flatten() {
        for p in list.windows(2) {
            let (a, b) = (&d.leaves[p[0]], &d.leaves[p[1]]);
            let is_level = if g.down { a.y < b.bottom() && b.y < a.bottom() } else { a.x < b.right() && b.x < a.right() };
            if p[0] != p[1] && is_level && of(p[0]).1 > of(p[1]).1 { wrong += 1.0; }
        }
    }
    // Each crossing is there twice, once for each line: one is worth more than all the text.
    UNWRITTEN * (wrong / (wrong + 0.25) + f[2] / 2.0)
}

/// How many boxes are in the way of the ones that should have a side free.
fn shut(g: &Graph, d: &Drawing) -> f64 {
    let mut count = 0;
    for (v, leaf) in g.leaves.iter().enumerate() {
        if leaf.pull == 0 { continue; }
        let (b, c) = (&d.leaves[v], d.leaves[v].center());
        count += d.leaves.iter().enumerate().filter(|(o, other)| *o != v && if g.down {
            other.y < c.y && other.bottom() > c.y && (other.x > b.x) == (leaf.pull > 0)
        } else { other.x < c.x && other.right() > c.x && (other.y > b.y) == (leaf.pull > 0) }).count();
    }
    count as f64
}

/// Moves a box a little when that takes a step out of one of its lines and leaves nothing worse.
fn aligned(g: &Graph, mut d: Drawing, room: &mut Room) -> Drawing {
    if g.links.len() > MOST_ALIGNED { return d; }
    let mut tidy = tidy_of(g, &d, std::mem::take(room));
    let mut now = cost(&tidy.sum(), &d);
    *room = tidy.into_room();
    for e in 0..g.links.len() {
        let link = &g.links[e];
        let p = &d.lines[e].0;
        if p.len() != 4 || g.is_loop(e) { continue; }
        let is_flat = p[0].y == p[1].y;
        let by = if is_flat { p[3].y - p[0].y } else { p[3].x - p[0].x };
        if by.abs() > LONG_STEP || (p[3].y == p[2].y) != is_flat { continue; }
        let mut best: Option<(f64, Drawing)> = None;
        for (v, by) in [(link.to, -by), (link.from, by)] {
            if v >= g.leaves.len() { continue; }
            let Some(next) = slid(g, &d, v, is_flat, by) else { continue };
            let mut tidy = tidy_of(g, &next, std::mem::take(room));
            let found = cost(&tidy.sum(), &next);
            *room = tidy.into_room();
            if found < best.as_ref().map_or(now, |b| b.0) - 1.0 { best = Some((found, next)); }
        }
        if let Some((found, next)) = best { (now, d) = (found, next); }
    }
    d
}

/// The drawing with a box in another place, up or down when `flat`, and its lines after it. Nothing when it does not fit there.
fn slid(g: &Graph, d: &Drawing, v: usize, flat: bool, by: f64) -> Option<Drawing> {
    let mut out = d.clone();
    let shift = |p: &mut P| if flat { p.y += by } else { p.x += by };
    let b = &mut out.leaves[v];
    if flat { b.y += by } else { b.x += by }
    let b = *b;
    let zone = g.leaves[v].zone;
    if zone != NONE {
        let (z, r, room) = (&g.zones[zone], &d.zones[zone], g.rooms(v));
        let over = if g.down { 0.0 } else { room[2] };
        if b.x < r.x + PAD || b.y < r.y + z.top + over || b.right() > r.right() - PAD || b.bottom() > r.bottom() - z.bottom { return None; }
    }
    let wide = b.grown(INNER_NODE_GAP - 1.0);
    if d.leaves.iter().enumerate().any(|(o, other)| o != v && wide.overlaps(other)) { return None; }
    if d.zones.iter().enumerate().any(|(z, other)| !g.has(z, zone) && wide.overlaps(other)) { return None; }
    for (e, l) in g.links.iter().enumerate() {
        if l.from != v && l.to != v { continue; }
        let (line, label) = &mut out.lines[e];
        if l.from == l.to { for p in line.iter_mut() { shift(p); } if let Some(b) = label { if flat { b.y += by } else { b.x += by } } continue; }
        if l.to == v { line.reverse(); }
        let runs_along = |a: P, b: P| if flat { a.x == b.x } else { a.y == b.y };
        if line.len() == 2 && !runs_along(line[0], line[1]) {
            // A straight line gets a step in its middle.
            let c = mix(line[0], line[1], 0.5);
            let c = P { x: round(c.x), y: round(c.y) };
            line.splice(1..1, [c, c]);
        }
        if !runs_along(line[0], line[1]) { shift(&mut line[1]); }
        shift(&mut line[0]);
        *line = simplified(line);
        if l.to == v { line.reverse(); }
        if let Some(b) = label { *label = Some(beside(line, (b.w, b.h))); }
    }
    Some(out)
}

fn whole(g: &Graph, effort: Effort, room: &mut Room) -> Option<Drawing> {
    let (directions, mut effort) = (g.directions(), effort);
    let is_big = g.leaves.len() > BIG;
    if is_big { effort = Effort { starts: 0, sweeps: effort.sweeps.min(8), routed: directions.len() * if g.remembers() { 2 } else { 1 } }; }
    let has_zones = !g.zones.is_empty() && !is_big;
    let mut kinds: Vec<Layered> = Vec::new();
    for back in &directions { for tight in if has_zones && !g.lanes { &[true, false][..] } else { &[false] } { for stay in if has_zones { &[false, true][..] } else { &[false] } { kinds.extend(Layered::new(g, back, *tight, *stay, false)); } } }
    // The same with the boxes of two lanes one over the other.
    let steps = kinds.len();
    if g.lanes && !is_big { for back in &directions { kinds.extend(Layered::new(g, back, false, false, true)); } }
    let mut random = Random(2463);
    // The crossings of each order, and how far it is from the one of the text.
    let mut found: Vec<((usize, usize), usize, Order)> = Vec::new();
    for (k, layered) in kinds.iter().enumerate() {
        let walk = layered.walk();
        let mut add = |(crossings, mut order): (usize, Order), is_known: bool| {
            if !is_known { layered.as_written(&mut order, &walk); }
            let rank = if is_known { (0, 0) } else { (crossings, Layered::unwritten(&order, &walk)) };
            if !found.iter().any(|f| f.1 == k && f.2 == order) { found.push((rank, k, order)); }
        };
        if g.remembers() { add(layered.remembered(), true); }
        let (order, zones) = layered.start(None);
        add(layered.sweep(order, zones, effort.sweeps), false);
        for _ in 0..effort.starts.div_ceil(kinds.len()) {
            let (order, zones) = layered.start(Some(&mut random));
            add(layered.sweep(order, zones, effort.sweeps), false);
        }
    }
    // With a side that should be free, each order is also good the other way around.
    if g.zones.is_empty() && g.leaves.iter().any(|l| l.pull != 0) {
        for (c, k, order) in found.clone() { found.push((c, k, order.into_iter().map(|layer| layer.into_iter().rev().collect()).collect())); }
    }
    // The best of each kind first, and then the next ones.
    sort(&mut found, |a, b| a.0.cmp(&b.0));
    let mut seen = vec![0; kinds.len()];
    let mut ranked: Vec<(usize, (usize, usize), usize, Order)> = found.into_iter().map(|(c, k, order)| { seen[k] += 1; (seen[k], c, k, order) }).collect();
    sort(&mut ranked, |a, b| (a.0, a.1).cmp(&(b.0, b.1)));
    let (mut drawn, mut least): (Vec<(f64, bool, Drawing)>, f64) = (Vec::new(), INF);
    // The places of a big tangle take long, and its orders are much alike.
    let pulled = if g.leaves.iter().any(|l| l.pull != 0) { 2 } else { 1 };
    let most = pulled * if is_big { effort.routed } else if kinds.iter().any(|k| k.items.len() > MANY) { effort.routed.div_ceil(2) } else { effort.routed };
    let (over, ahead): (Vec<_>, Vec<_>) = ranked.into_iter().partition(|r| r.2 >= steps);
    for (_, _, k, order) in ahead.into_iter().take(most).chain(over.into_iter().take(most)) {
        let Some(d) = kinds[k].draw(&order) else { continue };
        let mut tidy = tidy_of(g, &d, std::mem::take(room));
        // Only to choose between them, and in a huge one that takes minutes.
        let faults = if d.lines.iter().map(|l| l.0.len()).sum::<usize>() > MOST_POINTS { [0.0, 0.0, Layered::crossings_of(&kinds[k], &order, &kinds[k].places(&order)) as f64, 0.0, plain(&d), 0.0] } else { tidy.sum() };
        least = least.min(faults[2]);
        drawn.push((cost(&faults, &d) + 1_000.0 * shut(g, &d) + unlike(g, &faults, &d), k >= steps, d));
        *room = tidy.into_room();
    }
    sort(&mut drawn, |a, b| a.0.total_cmp(&b.0));
    // The short lines between two lanes are only a first try, so the two ways are compared with the real ones.
    let (over, ahead): (Vec<_>, Vec<_>) = drawn.into_iter().partition(|d| d.1);
    // What is wrong in a first drawing says little of how it ends, so the best ones are compared finished. Not in a tangle: it takes long,
    // and there the crossings say it.
    let is_clean = ahead.first().is_some_and(|d| d.0 < 3_000.0 + plain(&d.2));
    let most = if g.links.len() > MOST_ALIGNED { 0 } else if is_clean || least > 0.0 { 1 } else { FINISHED };
    let most = if over.is_empty() { most } else { most.max(1) };
    if most == 0 {
        let mut d = ahead.into_iter().next()?.2;
        d.frame();
        return Some(d);
    }
    let mut ahead = ahead;
    ahead.dedup_by(|a, b| a.2.leaves.iter().zip(&b.2.leaves).all(|(a, b)| a.x == b.x && a.y == b.y));
    let mut best: Option<(f64, Drawing)> = None;
    for (_, _, mut d) in ahead.into_iter().take(most).chain(over.into_iter().take(most)) {
        let mut tidy = tidy_of(g, &d, std::mem::take(room));
        d.lines = tidy.run_once().iter().map(|l| (l.way.p.clone(), l.label)).collect();
        let mut tidy = tidy_of(g, &d, tidy.into_room());
        let faults = tidy.sum();
        let now = cost(&faults, &d) + unlike(g, &faults, &d);
        *room = tidy.into_room();
        if best.as_ref().is_none_or(|b| now < b.0) { best = Some((now, d)); }
    }
    best.map(|(_, d)| { let mut d = aligned(g, d, room); d.frame(); d })
}

/// The drawing of a graph without zones, in rows when it is much longer than it should be.
fn folded(g: &Graph, effort: Effort, room: &mut Room) -> Option<Drawing> {
    let d = whole(g, effort, room)?;
    let Some(aspect) = g.aspect else { return Some(d) };
    let (long, short, wanted) = if g.down { (d.h, d.w, 1.0 / aspect) } else { (d.w, d.h, aspect) };
    if long <= short * wanted * TOO_LONG { return Some(d); }
    let span = |b: &B| if g.down { (b.y, b.bottom()) } else { (b.x, b.right()) };
    // The layers that can be seen, as the boxes that share some of their way.
    let mut boxes: Vec<usize> = (0..g.leaves.len()).collect();
    sort(&mut boxes, |a, b| span(&d.leaves[*a]).0.total_cmp(&span(&d.leaves[*b]).0));
    let mut layers: Vec<(f64, Vec<usize>)> = Vec::new();
    for v in boxes {
        let (from, to) = span(&d.leaves[v]);
        match layers.last_mut() { Some(l) if from < l.0 => { l.0 = l.0.max(to); l.1.push(v); } _ => layers.push((to, vec![v])) }
    }
    let count = (long / ((short + ROW_GAP) * wanted)).sqrt().ceil().max(2.0) as usize;
    if layers.len() < 2 { return Some(d); }
    let each = long / count.min(layers.len()) as f64;
    let mut row = vec![0; g.leaves.len()];
    let (mut rows, mut is_first) = (0, true);
    for (end, list) in &layers {
        let at = ((end - MARGIN - 1.0) / each) as usize;
        // The first layer can be longer than a row, and the first row is never empty.
        rows = if at > rows && !is_first { rows + 1 } else { rows };
        is_first = false;
        for v in list { row[*v] = rows; }
    }
    let mut out = Drawing { leaves: vec![B { x: 0.0, y: 0.0, w: 0.0, h: 0.0 }; g.leaves.len()], lines: vec![(Vec::new(), None); g.links.len()], ..Drawing::default() };
    let (mut at, mut ends) = (0.0, Vec::new());
    for r in 0..=rows {
        let own: Vec<usize> = (0..g.leaves.len()).filter(|v| row[*v] == r).collect();
        let links: Vec<usize> = (0..g.links.len()).filter(|e| row[g.links[*e].from] == r && row[g.links[*e].to] == r).collect();
        let mut one = place(&part_of(g, &own, &links, None), effort, room)?;
        if g.down { one.moved(at, 0.0); at += one.w - 2.0 * MARGIN + ROW_GAP; } else { one.moved(0.0, at); at += one.h - 2.0 * MARGIN + ROW_GAP; }
        ends.push(at - ROW_GAP / 2.0 + MARGIN);
        for (v, b) in own.into_iter().zip(one.leaves) { out.leaves[v] = b; }
        for (e, l) in links.into_iter().zip(one.lines) { out.lines[e] = l; }
    }
    let mut crossed = vec![0.0; rows + 1];
    for (e, l) in g.links.iter().enumerate() {
        if !out.lines[e].0.is_empty() { continue; }
        let (a, b) = (out.leaves[l.from], out.leaves[l.to]);
        // Out of its box to the next layer, along the room before the row where it goes, and in from the layer before. One that goes back
        // gets there beside all the rows.
        let is_back = row[l.to] < row[l.from];
        let before = row[l.to];
        let middle = if before == 0 { MARGIN - TRACK_ROOM } else { ends[before - 1] - ROW_GAP / 4.0 } + (crossed[before] % 4.0) * TRACK * if before == 0 { -1.0 } else { 0.75 };
        crossed[before] += 1.0;
        let far = if is_back { out.leaves.iter().map(|b| if g.down { b.bottom() } else { b.right() }).fold(0.0, f64::max) + TRACK_ROOM + crossed[before] * TRACK } else if g.down { a.bottom() + TRACK_ROOM } else { a.right() + TRACK_ROOM };
        let line = if g.down {
            vec![P { x: a.center().x, y: a.bottom() }, P { x: a.center().x, y: far }, P { x: middle, y: far }, P { x: middle, y: b.y - TRACK_ROOM }, P { x: b.center().x, y: b.y - TRACK_ROOM }, P { x: b.center().x, y: b.y }]
        } else {
            vec![P { x: a.right(), y: a.center().y }, P { x: far, y: a.center().y }, P { x: far, y: middle }, P { x: b.x - TRACK_ROOM, y: middle }, P { x: b.x - TRACK_ROOM, y: b.center().y }, P { x: b.x, y: b.center().y }]
        };
        let line = simplified(&line.into_iter().map(|p| P { x: round(p.x), y: round(p.y) }).collect::<Vec<_>>());
        let label = l.label.map(|size| beside(&line, size));
        out.lines[e] = (line, label);
    }
    put_right(g, &mut out, room);
    // Two or three boxes one under another are as far from that shape as in a row, and harder to read.
    let off = |d: &Drawing| (d.w / d.h / aspect).ln().abs();
    Some(if off(&out) < FOLDED * off(&d) { out } else { d })
}

/// The lanes of a drawing that goes right, each one in rows by itself, and one under the other.
fn stacked(g: &Graph, effort: Effort, room: &mut Room) -> Option<Drawing> {
    let full = |z: usize| (0..g.leaves.len()).any(|v| g.leaves[v].zone == z);
    let aspect = g.aspect? * (0..g.zones.len()).filter(|z| full(*z)).count() as f64;
    let mut out = Drawing { leaves: vec![B { x: 0.0, y: 0.0, w: 0.0, h: 0.0 }; g.leaves.len()], lines: vec![(Vec::new(), None); g.links.len()], ..Drawing::default() };
    let (mut y, mut wide, mut tops) = (0.0, 0f64, Vec::new());
    for (z, zone) in g.zones.iter().enumerate() {
        let from_above = g.links.iter().any(|l| { let (a, b) = (g.zone_of(l.from), g.zone_of(l.to)); (a == z && b < z) || (b == z && a < z) });
        let top = zone.top + if from_above { TRACK_ROOM } else { 0.0 };
        if from_above { tops.push(y + top); }
        let own: Vec<usize> = (0..g.leaves.len()).filter(|v| g.leaves[*v].zone == z).collect();
        let links: Vec<usize> = (0..g.links.len()).filter(|e| g.zone_of(g.links[*e].from) == z && g.zone_of(g.links[*e].to) == z).collect();
        let (mut w, mut h) = (0.0, 0.0);
        if !own.is_empty() {
            let mut part = part_of(g, &own, &links, Some(aspect));
            for (leaf, v) in part.leaves.iter_mut().zip(&own) {
                let lanes = g.links.iter().filter_map(|l| if l.from == *v { Some(g.zone_of(l.to)) } else if l.to == *v { Some(g.zone_of(l.from)) } else { None });
                leaf.pull = lanes.map(|other| (other > z) as i32 - (other < z) as i32).sum::<i32>().signum();
            }
            let mut one = place(&part, effort, room)?;
            one.moved(PAD - MARGIN, y + top - MARGIN);
            (w, h) = (one.w - 2.0 * MARGIN, one.h - 2.0 * MARGIN);
            for (v, b) in own.into_iter().zip(one.leaves) { out.leaves[v] = b; }
            for (e, l) in links.into_iter().zip(one.lines) { out.lines[e] = l; }
        }
        out.zones.push(B { x: 0.0, y, w: 0.0, h: top + h + zone.bottom });
        wide = wide.max(w + 2.0 * PAD).max(zone.wide);
        y += top + h + zone.bottom + NODE_GAP;
    }
    for zone in &mut out.zones { zone.w = wide; }
    for (e, l) in g.links.iter().enumerate() {
        if g.zone_of(l.from) == g.zone_of(l.to) { continue; }
        out.lines[e].0 = between_lanes(out.leaves.get(l.from)?, out.leaves.get(l.to)?, &tops);
        out.lines[e].1 = l.label.map(|size| beside(&out.lines[e].0, size));
    }
    put_right(g, &mut out, room);
    Some(out)
}

/// The last look at a drawing that was joined from parts.
fn put_right(g: &Graph, out: &mut Drawing, room: &mut Room) {
    let mut tidy = tidy_of(g, out, std::mem::take(room));
    if let Some(lines) = tidy.run(false) { out.lines = lines.iter().map(|l| (l.way.p.clone(), l.label)).collect(); }
    *room = tidy.into_room();
    out.frame();
}

/// A first place for a text beside the longest run of its line: `Tidy` looks for a better one when something is there.
fn beside(line: &[P], (w, h): (f64, f64)) -> B {
    let run = line.windows(2).max_by(|a, b| apart(a[0], a[1]).total_cmp(&apart(b[0], b[1]))).unwrap_or(line);
    let c = mix(run[0], run[run.len() - 1], 0.5);
    if run[0].x == run[run.len() - 1].x { B { x: c.x + LABEL_GAP, y: round(c.y - h / 2.0), w, h } } else { B { x: round(c.x - w / 2.0), y: c.y - LABEL_GAP - h, w, h } }
}

/// Some of the boxes of a graph without zones, and some of its links.
fn part_of(g: &Graph, own: &[usize], links: &[usize], aspect: Option<f64>) -> Graph {
    let at = |v: usize| own.iter().position(|o| *o == v).unwrap_or(0);
    Graph {
        down: g.down, zones: Vec::new(), corner: g.corner, lanes: false, aspect,
        leaves: own.iter().map(|v| { let l = &g.leaves[*v]; Leaf { w: l.w, h: l.h, zone: NONE, centered: l.centered, pull: l.pull, before: l.before } }).collect(),
        links: links.iter().map(|e| { let l = &g.links[*e]; Link { from: at(l.from), to: at(l.to), label: l.label, loop_room: l.loop_room, ports: l.ports } }).collect(),
    }
}

/// The boxes of the graph in their places, with their lines.
pub fn place(g: &Graph, effort: Effort, room: &mut Room) -> Option<Drawing> {
    let n = g.leaves.len();
    if n == 0 { return None; }
    if !g.zones.is_empty() {
        let d = whole(g, effort, room)?;
        let is_long = g.lanes && !g.down && g.aspect.is_some_and(|aspect| d.w > d.h * aspect * TOO_LONG);
        return if is_long { stacked(g, effort, room).or(Some(d)) } else { Some(d) };
    }
    // The parts that no line joins go apart, in rows.
    let mut part: Vec<usize> = (0..n).collect();
    fn head(part: &mut [usize], mut v: usize) -> usize { while part[v] != v { part[v] = part[part[v]]; v = part[v]; } v }
    for l in &g.links { let (a, b) = (head(&mut part, l.from), head(&mut part, l.to)); part[a.max(b)] = a.min(b); }
    let heads: Vec<usize> = (0..n).map(|v| head(&mut part, v)).collect();
    let mut roots = heads.clone();
    sort(&mut roots, Ord::cmp);
    roots.dedup();
    if roots.len() == 1 { return folded(g, effort, room); }
    let mut parts = Vec::new();
    for root in roots {
        let own: Vec<usize> = (0..n).filter(|v| heads[*v] == root).collect();
        let links: Vec<usize> = (0..g.links.len()).filter(|e| heads[g.links[*e].from] == root).collect();
        let one = part_of(g, &own, &links, g.aspect);
        parts.push((folded(&one, effort, room)?, own, links));
    }
    let area: f64 = parts.iter().map(|(d, ..)| (d.w + NODE_GAP) * (d.h + NODE_GAP)).sum();
    let wide = (area * g.aspect.unwrap_or(ASPECT)).sqrt().max(parts.iter().map(|(d, ..)| d.w).fold(0.0, f64::max));
    let mut out = Drawing { leaves: vec![B { x: 0.0, y: 0.0, w: 0.0, h: 0.0 }; n], lines: vec![(Vec::new(), None); g.links.len()], ..Drawing::default() };
    let (mut x, mut y, mut row) = (0.0, 0.0, 0f64);
    for (mut d, own, links) in parts {
        let (w, h) = (d.w - 2.0 * MARGIN, d.h - 2.0 * MARGIN);
        if x > 0.0 && x + w > wide { (x, y, row) = (0.0, y + row + NODE_GAP, 0.0); }
        d.moved(x, y);
        for (v, b) in own.into_iter().zip(d.leaves) { out.leaves[v] = b; }
        for (e, l) in links.into_iter().zip(d.lines) { out.lines[e] = l; }
        x += w + NODE_GAP;
        row = row.max(h);
    }
    out.frame();
    Some(out)
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::time::Instant;

    fn graph(n: usize, extra: usize, zones: usize, down: bool, labels: bool, seed: u32) -> Graph {
        let mut r = Random(seed);
        let mut links: Vec<Link> = Vec::new();
        for v in 1..n { links.push(Link { from: (v - 1).saturating_sub(r.below(3)), to: v, label: None, loop_room: 0.0, ports: [None; 2] }); }
        for _ in 0..extra { links.push(Link { from: r.below(n), to: r.below(n), label: None, loop_room: 0.0, ports: [None; 2] }); }
        if labels { for l in &mut links { if r.below(3) == 0 { l.label = Some((90.0, 14.0)); } } }
        Graph {
            down, corner: None, lanes: false, aspect: None, links,
            leaves: (0..n).map(|v| Leaf { w: 80.0 + 10.0 * r.below(9) as f64, h: 36.0 + 8.0 * r.below(9) as f64, zone: if zones == 0 || v % 7 == 0 { NONE } else { v % zones }, centered: false, pull: 0, before: (zones % 2 == 1 && v % 3 > 0).then(|| P { x: 50.0 * r.below(20) as f64, y: 50.0 * r.below(20) as f64 }) }).collect(),
            zones: (0..zones).map(|z| Zone { parent: if z > 1 && z % 2 == 0 { z - 2 } else { NONE }, top: 34.0, bottom: 16.0, wide: 120.0 }).collect(),
        }
    }
    const QUICK: Effort = Effort { starts: 24, sweeps: 12, routed: 6 };

    /// Each box in its zone and off all the others, each line from its box to the other one, and the same drawing each time.
    #[test]
    fn keeps_every_box_in_its_place() {
        for seed in 0..240u32 {
            let n = 2 + seed as usize % 23;
            let g = graph(n, seed as usize % 11, [0, 2, 5][seed as usize % 3], seed % 2 == 0, seed % 4 < 2, seed * 7919 + 1);
            let d = place(&g, QUICK, &mut Room::default()).unwrap();
            for a in 0..n {
                for b in 0..a { assert!(!d.leaves[a].overlaps(&d.leaves[b]), "seed {seed}: {a} over {b}"); }
                for (z, zone) in d.zones.iter().enumerate() {
                    if zone.w <= 0.0 || !(0..n).any(|v| g.has(z, g.leaves[v].zone)) { continue; }
                    let b = &d.leaves[a];
                    if g.has(z, g.leaves[a].zone) { assert!(b.x >= zone.x && b.y >= zone.y && b.right() <= zone.right() && b.bottom() <= zone.bottom(), "seed {seed}: {a} out of {z}"); } else { assert!(!b.overlaps(zone), "seed {seed}: {a} in {z}"); }
                }
            }
            for (l, (p, label)) in g.links.iter().zip(&d.lines) {
                assert!(p.len() > 1 && label.is_some() == l.label.is_some());
                for r in p.windows(2) { assert!(r[0].x == r[1].x || r[0].y == r[1].y, "seed {seed}: a slanted run"); }
                for (at, v) in [(p[0], l.from), (p[p.len() - 1], l.to)] { assert!(d.leaves[v].grown(0.5).overlaps(&B { x: at.x, y: at.y, w: 0.01, h: 0.01 }), "seed {seed}: a loose end"); }
            }
            let again = place(&g, QUICK, &mut Room::default()).unwrap();
            assert!(d.leaves.iter().zip(&again.leaves).all(|(a, b)| a.x == b.x && a.y == b.y));
        }
    }

    #[test]
    fn folds_a_drawing_whose_first_box_is_longer_than_a_row() {
        for down in [false, true] {
            let mut g = graph(4, 0, 0, down, false, 3);
            g.aspect = Some(1.0);
            (g.leaves[0].w, g.leaves[0].h) = (300.0, 300.0);
            assert!(place(&g, QUICK, &mut Room::default()).is_some());
        }
    }

    #[test]
    fn finds_a_place_with_any_order_of_the_zones() {
        for seed in 0..400u32 {
            let g = graph(6 + seed as usize % 12, 6, 2 + seed as usize % 4, seed % 2 == 0, false, seed * 104_729 + 3);
            for back in g.directions() {
                let layered = Layered::new(&g, &back, false, seed % 4 < 2, false).unwrap();
                let mut random = Random(seed);
                for _ in 0..4 {
                    let (order, zones) = layered.start(Some(&mut random));
                    assert!(layered.draw(&layered.sweep(order, zones, 12).1).is_some(), "seed {seed}");
                }
            }
        }
    }

    #[test]
    #[ignore]
    fn time() {
        for (n, extra, zones, down) in [(500, 400, 0, false), (500, 300, 12, false), (40, 48, 0, false), (40, 48, 0, true), (40, 48, 3, false), (25, 15, 0, false)] {
            for labels in [false, true] {
                let g = graph(n, extra, zones, down, labels, 5);
                let back = g.directions();
                let t = Instant::now();
                let l = Layered::new(&g, &back[0], false, false, false).unwrap();
                let made = t.elapsed();
                let (o, z) = l.start(None);
                let t = Instant::now();
                let (c, o) = l.sweep(o, z, 12);
                let sweep = t.elapsed();
                let hops = l.hops(&o);
                let t = Instant::now();
                l.along(&o, &hops);
                let along = t.elapsed();
                let t = Instant::now();
                let d = l.draw(&o).unwrap();
                let draw = t.elapsed();
                let t = Instant::now();
                tidy_of(&g, &d, Room::default()).sum();
                let look = t.elapsed();
                let t = Instant::now();
                place(&g, QUICK, &mut Room::default());
                println!("{n}+{extra} zones {zones} down {down} labels {labels}: {} items, {c} crossings, ways {} | layers {made:?} sweep {sweep:?} along {along:?} draw {draw:?} look {look:?} all {:?}", l.items.len(), back.len(), t.elapsed());
            }
        }
    }
}
