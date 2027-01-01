//! The measures of engine/src/box.ts, geometry.ts and geometry-rotation.ts, with the same order of the sums: the last digit has to be the same.

use std::cmp::Ordering;

pub const INF: f64 = f64::INFINITY;

#[derive(Clone, Copy, PartialEq, Debug)]
pub struct P { pub x: f64, pub y: f64 }
#[derive(Clone, Copy, Debug)]
pub struct B { pub x: f64, pub y: f64, pub w: f64, pub h: f64 }

impl B {
    pub fn right(&self) -> f64 { self.x + self.w }
    pub fn bottom(&self) -> f64 { self.y + self.h }
    pub fn center(&self) -> P { P { x: self.x + self.w / 2.0, y: self.y + self.h / 2.0 } }
    pub fn grown(&self, by: f64) -> B { if by == 0.0 { *self } else { B { x: self.x - by, y: self.y - by, w: self.w + 2.0 * by, h: self.h + 2.0 * by } } }
    pub fn inner(&self, x: f64, y: f64) -> B { B { x: self.x + x, y: self.y + y, w: 0f64.max(self.w - 2.0 * x), h: 0f64.max(self.h - 2.0 * y) } }
    pub fn corners(&self) -> [P; 2] { [P { x: self.x, y: self.y }, P { x: self.right(), y: self.bottom() }] }
    pub fn overlaps(&self, b: &B) -> bool { self.x < b.x + b.w && self.x + self.w > b.x && self.y < b.y + b.h && self.y + self.h > b.y }
}

/// `Math.round`.
pub fn round(v: f64) -> f64 { (v + 0.5).floor() }

/// `Math.hypot` as V8 does it, which is not always the square root of the sum.
pub fn hypot(x: f64, y: f64) -> f64 {
    let (x, y) = (x.abs(), y.abs());
    if x == 0.0 { return y; }
    if y == 0.0 { return x; }
    let most = x.max(y);
    let (mut sum, mut rest) = (0.0, 0.0);
    for v in [x, y] {
        let n = v / most;
        let part = n * n - rest;
        let next = sum + part;
        rest = (next - sum) - part;
        sum = next;
    }
    sum.sqrt() * most
}

/// `sort_by` with the code of the library only once: it makes it again for each type and each order, and that was a third of the file.
pub fn sort<T>(list: &mut [T], order: impl Fn(&T, &T) -> Ordering) {
    if list.len() <= 20 {
        for i in 1..list.len() { for k in (1..=i).rev() { if order(&list[k - 1], &list[k]).is_le() { break; } list.swap(k - 1, k); } }
        return;
    }
    let mut from: Vec<usize> = (0..list.len()).collect();
    sort_places(&mut from, &|a, b| order(&list[a], &list[b]));
    for start in 0..from.len() {
        let mut at = start;
        loop {
            let next = std::mem::replace(&mut from[at], at);
            if next == start { break; }
            list.swap(at, next);
            at = next;
        }
    }
}
fn sort_places(places: &mut [usize], order: &dyn Fn(usize, usize) -> Ordering) { places.sort_by(|a, b| order(*a, *b)); }

pub fn sub(a: P, b: P) -> P { P { x: a.x - b.x, y: a.y - b.y } }
pub fn dot(a: P, b: P) -> f64 { a.x * b.x + a.y * b.y }
pub fn cross(a: P, b: P) -> f64 { a.x * b.y - a.y * b.x }
pub fn norm(a: P) -> f64 { hypot(a.x, a.y) }
pub fn apart(a: P, b: P) -> f64 { hypot(a.x - b.x, a.y - b.y) }
pub fn mix(a: P, b: P, t: f64) -> P { P { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t } }
fn unit(a: P) -> P { let n = norm(a); if n == 0.0 { P { x: 0.0, y: 0.0 } } else { P { x: a.x / n, y: a.y / n } } }

pub fn around(points: impl IntoIterator<Item = P>) -> B {
    let (mut x0, mut y0, mut x1, mut y1) = (INF, INF, -INF, -INF);
    for P { x, y } in points { x0 = x0.min(x); y0 = y0.min(y); x1 = x1.max(x); y1 = y1.max(y); }
    B { x: x0, y: y0, w: x1 - x0, h: y1 - y0 }
}

pub fn run_inside(a: P, b: P, q: &B) -> bool {
    if !(a.x.max(b.x) > q.x && a.x.min(b.x) < q.x + q.w && a.y.max(b.y) > q.y && a.y.min(b.y) < q.y + q.h) { return false; }
    if (a.x == b.x) != (a.y == b.y) { return true; }
    let side = |x: f64, y: f64| { let v = (b.x - a.x) * (y - a.y) - (b.y - a.y) * (x - a.x); if v > 0.0 { 1 } else if v < 0.0 { -1 } else { 0 } };
    let first = side(q.x, q.y);
    first != side(q.right(), q.y) || first != side(q.right(), q.bottom()) || first != side(q.x, q.bottom())
}

pub fn length(points: &[P]) -> f64 { points.windows(2).fold(0.0, |sum, p| sum + apart(p[0], p[1])) }

pub fn simplified(line: &[P]) -> Vec<P> {
    let mut out: Vec<P> = Vec::with_capacity(line.len());
    for &p in line {
        if let Some(&last) = out.last() {
            if apart(last, p) <= 1e-3 { continue; }
            if out.len() > 1 {
                let (a, b) = (sub(last, out[out.len() - 2]), sub(p, last));
                if cross(unit(a), unit(b)).abs() <= 1e-4 && dot(a, b) > 0.0 { out.pop(); }
            }
        }
        out.push(p);
    }
    out
}

fn foot(p: P, a: P, b: P) -> (f64, P) {
    let v = sub(b, a);
    let long = dot(v, v);
    if long <= 1e-7 * 1e-7 { return (apart(p, a), a); }
    let at = mix(a, b, 1f64.min(0f64.max(dot(sub(p, a), v) / long)));
    (apart(p, at), at)
}

pub enum Meeting { Apart, Parallel, Cross(P), Touch(P), Along(f64) }

pub fn segments(a: P, b: P, c: P, d: P) -> Meeting {
    let (r, s, q) = (sub(b, a), sub(d, c), sub(c, a));
    let (lr, ls) = (norm(r), norm(s));
    let size = a.x.abs().max(a.y.abs()).max(c.x.abs()).max(c.y.abs()).max(lr).max(ls);
    let eps = 1e-7f64.max(32.0 * f64::EPSILON * 1f64.max(size));
    if lr <= eps || ls <= eps {
        let (far, at) = if lr <= eps { foot(a, c, d) } else { foot(c, a, b) };
        return if far > eps { Meeting::Apart } else { Meeting::Touch(at) };
    }
    let turn = cross(r, s);
    if turn.abs() > 1e-12 * lr * ls && turn.abs() / lr.max(ls) > eps {
        let (t, u) = (cross(q, s) / turn, cross(q, r) / turn);
        let (et, eu) = (eps / lr, eps / ls);
        if t < -et || t > 1.0 + et || u < -eu || u > 1.0 + eu { return Meeting::Apart; }
        let at = mix(a, b, t);
        return if t > et && t < 1.0 - et && u > eu && u < 1.0 - eu { Meeting::Cross(at) } else { Meeting::Touch(at) };
    }
    if cross(q, r).abs() / lr > eps { return Meeting::Parallel; }
    let (i, j) = (dot(sub(c, a), r) / (lr * lr), dot(sub(d, a), r) / (lr * lr));
    let (from, to) = (0f64.max(i.min(j)), 1f64.min(i.max(j)));
    if to < from - eps / lr { return Meeting::Apart; }
    if (to - from) * lr <= eps { Meeting::Touch(mix(a, b, from)) } else { Meeting::Along((to - from) * lr) }
}

#[cfg(test)]
mod tests {
    #[test]
    fn sorts_as_the_library_does() {
        for n in [0, 1, 2, 20, 21, 500] {
            let list: Vec<(u32, u32)> = (0..n).map(|k: u32| (k.wrapping_mul(2_654_435_761) >> 28, k)).collect();
            let (mut wanted, mut found) = (list.clone(), list);
            wanted.sort_by_key(|v| v.0);
            super::sort(&mut found, |a, b| a.0.cmp(&b.0));
            assert!(found == wanted);
        }
    }
}
