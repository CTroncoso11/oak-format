//! The network simplex of Gansner, Koutsofios, North and Vo ("A Technique for Drawing Directed Graphs", 1993): whole numbers for the
//! nodes that keep each arc at least as long as it says, with the least sum of weight by length. It gives the layers and the places.

use crate::geometry::sort;

#[derive(Clone, Copy, Debug)]
pub struct Arc { pub from: usize, pub to: usize, pub long: i32, pub weight: i32 }

const NONE: usize = usize::MAX;
/// How many bad arcs are seen before the worst of them goes out.
const SEEN: usize = 30;

struct Simplex<'a> {
    arcs: &'a [Arc],
    /// The arcs of each node, one after the other, and where the ones of each start.
    near: Vec<usize>, starts: Vec<usize>,
    rank: Vec<i32>,
    /// The arcs of the tree at each node, and the node at the other end of each one.
    tree: Vec<Vec<(usize, usize)>>,
    /// For each node: the arc to its parent, its parent, its place in the order, the first place of what hangs from it, and what its arcs pull.
    up: Vec<usize>, parent: Vec<usize>, place: Vec<usize>, low: Vec<usize>, order: Vec<usize>, net: Vec<i32>, pull: Vec<i32>,
}

impl Simplex<'_> {
    fn slack(&self, a: usize) -> i32 { let a = &self.arcs[a]; self.rank[a.to] - self.rank[a.from] - a.long }
    fn of(&self, n: usize) -> &[usize] { &self.near[self.starts[n]..self.starts[n + 1]] }

    /// The least ranks that hold, or nothing when the arcs close a loop.
    fn first(&mut self) -> Option<()> {
        let n = self.rank.len();
        let mut left = vec![0; n];
        for a in self.arcs { left[a.to] += 1; }
        let mut ready: Vec<usize> = (0..n).filter(|v| left[*v] == 0).collect();
        let mut at = 0;
        while at < ready.len() {
            let v = ready[at];
            at += 1;
            for i in self.starts[v]..self.starts[v + 1] {
                let a = self.arcs[self.near[i]];
                if a.from != v { continue; }
                self.rank[a.to] = self.rank[a.to].max(self.rank[v] + a.long);
                left[a.to] -= 1;
                if left[a.to] == 0 { ready.push(a.to); }
            }
        }
        (at == n).then_some(())
    }

    /// A tree of arcs with no slack that reaches every node.
    fn tighten(&mut self) -> Option<()> {
        let n = self.rank.len();
        let mut inside = vec![false; n];
        let (mut found, mut at) = (vec![0], 0);
        inside[0] = true;
        let mut left: Vec<usize> = (0..self.arcs.len()).collect();
        loop {
            while at < found.len() {
                let v = found[at];
                at += 1;
                for i in self.starts[v]..self.starts[v + 1] {
                    let a = self.near[i];
                    let other = self.arcs[a].from + self.arcs[a].to - v;
                    if inside[other] || self.slack(a) != 0 { continue; }
                    inside[other] = true;
                    found.push(other);
                    self.tree[v].push((a, other));
                    self.tree[other].push((a, v));
                }
            }
            if found.len() == n { return Some(()); }
            left.retain(|a| !(inside[self.arcs[*a].from] && inside[self.arcs[*a].to]));
            let next = left.iter().copied().filter(|a| inside[self.arcs[*a].from] != inside[self.arcs[*a].to]).min_by_key(|a| self.slack(*a))?;
            let by = if inside[self.arcs[next].from] { self.slack(next) } else { -self.slack(next) };
            for v in &found { self.rank[*v] += by; }
            // Only what the new arc touches has to be seen again.
            at = found.len();
            let a = self.arcs[next];
            let (own, other) = if inside[a.from] { (a.from, a.to) } else { (a.to, a.from) };
            inside[other] = true;
            found.push(other);
            self.tree[own].push((next, other));
            self.tree[other].push((next, own));
        }
    }

    /// Puts in order what hangs from `root`, in the places that it has: each node after all that hangs from it.
    fn number(&mut self, root: usize) {
        let (low, high) = (self.low[root], self.place[root]);
        let (mut stack, mut at) = (vec![root], high);
        while let Some(v) = stack.pop() {
            self.place[v] = at;
            self.low[v] = at;
            self.order[at] = v;
            self.pull[v] = self.net[v];
            at = at.wrapping_sub(1);
            for &(a, child) in &self.tree[v] {
                if a == self.up[v] { continue; }
                (self.up[child], self.parent[child]) = (a, v);
                stack.push(child);
            }
        }
        for i in low..high {
            let v = self.order[i];
            let p = self.parent[v];
            self.pull[p] += self.pull[v];
            self.low[p] = self.low[p].min(self.low[v]);
        }
    }
    fn under(&self, v: usize, root: usize) -> bool { self.low[root] <= self.place[v] && self.place[v] <= self.place[root] }
    /// What is won for each step that the arc over `v` gets longer, when it is under zero.
    fn cut(&self, v: usize) -> i32 { if self.arcs[self.up[v]].from == v { self.pull[v] } else { -self.pull[v] } }

    fn run(&mut self, most: usize) {
        let n = self.rank.len();
        self.place[0] = n - 1;
        self.number(0);
        let mut at = 0;
        for _ in 0..most {
            let (mut worst, mut seen, mut looked) = (None, 0, 0);
            while looked < n && seen < SEEN {
                let v = self.order[at];
                at = (at + 1) % n;
                looked += 1;
                if self.up[v] == NONE { continue; }
                let cut = self.cut(v);
                if cut >= 0 { continue; }
                seen += 1;
                if worst.is_none_or(|(c, _)| cut < c) { worst = Some((cut, v)); }
            }
            let Some((_, child)) = worst else { return };
            let out = self.up[child];
            // The arc that comes in goes the other way between the same two parts.
            let into = self.arcs[out].from == child;
            let (mut best, mut slack) = (NONE, i32::MAX);
            for i in self.low[child]..=self.place[child] {
                let v = self.order[i];
                for &a in self.of(v) {
                    let arc = &self.arcs[a];
                    if (arc.to == v) != into || self.under(if into { arc.from } else { arc.to }, child) { continue; }
                    let s = self.slack(a);
                    if s < slack || (s == slack && a < best) { (best, slack) = (a, s); }
                }
            }
            if best == NONE { return; }
            for i in self.low[child]..=self.place[child] { let v = self.order[i]; self.rank[v] += if into { -slack } else { slack }; }
            let (old, new) = (self.arcs[out], self.arcs[best]);
            for v in [old.from, old.to] { self.tree[v].retain(|a| a.0 != out); }
            for (v, other) in [(new.from, new.to), (new.to, new.from)] { self.tree[v].push((best, other)); }
            // Only what hangs from the node where both ways meet has another order.
            let mut top = self.parent[child];
            while !(self.under(new.from, top) && self.under(new.to, top)) { top = self.parent[top]; }
            let before = self.pull[top];
            self.number(top);
            debug_assert_eq!(before, self.pull[top]);
        }
    }
}

/// The ranks of `n` nodes, from zero on. Every node has to be reached by the arcs. Nothing when they close a loop.
pub fn ranks(n: usize, arcs: &[Arc], most: usize) -> Option<Vec<i32>> {
    let mut starts = vec![0; n + 1];
    let mut net = vec![0; n];
    for a in arcs { starts[a.from + 1] += 1; starts[a.to + 1] += 1; net[a.from] += a.weight; net[a.to] -= a.weight; }
    for v in 0..n { starts[v + 1] += starts[v]; }
    let (mut at, mut near) = (starts.clone(), vec![0; arcs.len() * 2]);
    for (i, a) in arcs.iter().enumerate() { for v in [a.from, a.to] { near[at[v]] = i; at[v] += 1; } }
    let mut s = Simplex { arcs, near, starts, rank: vec![0; n], tree: vec![Vec::new(); n], up: vec![NONE; n], parent: vec![0; n], place: vec![0; n], low: vec![0; n], order: vec![0; n], net, pull: vec![0; n] };
    s.first()?;
    s.tighten()?;
    s.run(most);
    let least = *s.rank.iter().min()?;
    Some(s.rank.iter().map(|r| r - least).collect())
}

/// What pulls two nodes: `b` wants to be `apart` after `a`.
pub struct Pull { pub a: usize, pub b: usize, pub apart: i32, pub weight: i32 }

/// Ranks that keep every arc and are near the best ones, for a graph so big that `ranks` would take seconds: each node goes again and
/// again to the middle of the ones that pull it, as far as the arcs let it. One that nothing pulls goes to the side that it is asked to.
pub fn settled(n: usize, arcs: &[Arc], pulls: &[Pull], side: impl Fn(usize) -> i32, turns: usize) -> Option<Vec<i32>> {
    let (mut out, mut into, mut near, mut left) = (vec![Vec::new(); n], vec![Vec::new(); n], vec![Vec::new(); n], vec![0; n]);
    for a in arcs { out[a.from].push((a.to, a.long)); into[a.to].push((a.from, a.long)); left[a.to] += 1; }
    for p in pulls { near[p.a].push((p.b, -p.apart, p.weight)); near[p.b].push((p.a, p.apart, p.weight)); }
    let mut order: Vec<usize> = (0..n).filter(|v| left[*v] == 0).collect();
    let mut rank = vec![0; n];
    let mut at = 0;
    while let Some(&v) = order.get(at) {
        at += 1;
        for &(to, long) in &out[v] { rank[to] = rank[to].max(rank[v] + long); left[to] -= 1; if left[to] == 0 { order.push(to); } }
    }
    if order.len() < n { return None; }
    let mut wants: Vec<(i32, i32)> = Vec::new();
    for turn in 0..turns {
        // The last ones first and then the other way around, so that the ones in front have left their place.
        let mut is_still = true;
        for i in 0..n {
            let v = order[if turn % 2 == 0 { n - 1 - i } else { i }];
            let low = into[v].iter().map(|(from, long)| rank[*from] + long).max();
            let high = out[v].iter().map(|(to, long)| rank[*to] - long).min();
            let want = if near[v].is_empty() {
                match side(v) { 0 => continue, s if s < 0 => low, _ => high }.unwrap_or(rank[v])
            } else {
                wants.clear();
                wants.extend(near[v].iter().map(|(other, by, weight)| (rank[*other] + by, *weight)));
                sort(&mut wants, Ord::cmp);
                let (all, mut sum) = (wants.iter().map(|w| w.1).sum::<i32>(), 0);
                wants.iter().find(|w| { sum += w.1; 2 * sum >= all }).map_or(rank[v], |w| w.0)
            };
            let next = want.min(high.unwrap_or(i32::MAX)).max(low.unwrap_or(i32::MIN));
            is_still &= next == rank[v];
            rank[v] = next;
        }
        if is_still { break; }
    }
    let least = *rank.iter().min()?;
    Some(rank.iter().map(|r| r - least).collect())
}

#[cfg(test)]
mod tests {
    use super::*;
    fn cost(arcs: &[Arc], r: &[i32]) -> i32 { arcs.iter().map(|a| a.weight * (r[a.to] - r[a.from])).sum() }

    #[test]
    fn keeps_every_arc_and_goes_to_the_middle() {
        let arcs = [Arc { from: 0, to: 1, long: 5, weight: 0 }, Arc { from: 1, to: 2, long: 5, weight: 0 }];
        // Two rows: the one that is alone goes in front of the last of the others.
        let rank = settled(4, &arcs, &[Pull { a: 2, b: 3, apart: 1, weight: 1 }], |_| 0, 10).unwrap();
        assert!(rank[1] - rank[0] >= 5 && rank[2] - rank[1] >= 5);
        assert_eq!(rank[3], rank[2] + 1);
        assert!(settled(2, &[Arc { from: 0, to: 1, long: 1, weight: 0 }, Arc { from: 1, to: 0, long: 1, weight: 0 }], &[], |_| 0, 1).is_none());
    }

    #[test]
    fn has_the_least_cost_of_all_the_ranks() {
        let mut seed = 7u32;
        let mut rnd = |n: u32| { seed = seed.wrapping_mul(1664525).wrapping_add(1013904223); (seed >> 8) % n };
        for _ in 0..300 {
            let n = 5;
            let mut arcs: Vec<Arc> = (1..n).map(|v| Arc { from: rnd(v as u32) as usize, to: v, long: rnd(3) as i32, weight: rnd(4) as i32 }).collect();
            for _ in 0..4 { let b = 1 + rnd(4) as usize; arcs.push(Arc { from: rnd(b as u32) as usize, to: b, long: rnd(3) as i32, weight: rnd(4) as i32 }); }
            let found = ranks(n, &arcs, 1000).unwrap();
            assert!(arcs.iter().all(|a| found[a.to] - found[a.from] >= a.long));
            let mut best = i32::MAX;
            for code in 0..9i32.pow(4) {
                let r = [0, code % 9, code / 9 % 9, code / 81 % 9, code / 729];
                if arcs.iter().all(|a| r[a.to] - r[a.from] >= a.long) { best = best.min(cost(&arcs, &r)); }
            }
            assert_eq!(cost(&arcs, &found), best);
        }
    }
    #[test]
    fn has_nothing_for_a_loop() {
        let arc = |from, to| Arc { from, to, long: 1, weight: 1 };
        assert!(ranks(2, &[arc(0, 1), arc(1, 0)], 9).is_none());
    }
}
