//! The places of the boxes of a drawing and its lines, as WebAssembly. What goes in and out are numbers in one buffer: `numbersOf` of engine/src/render/tidy-rust.ts writes them.
mod geometry;
mod place;
mod search;
mod simplex;
mod tidy;

use geometry::{B, P};
use place::{Effort, Graph, Leaf, Link, Zone};
use std::cell::RefCell;
use tidy::{Dock, Edge, Node, Style, Tidy, Turn};

struct Reader<'a> { data: &'a [f64], at: usize }
impl Reader<'_> {
    fn n(&mut self) -> f64 { self.at += 1; self.data[self.at - 1] }
    fn is(&mut self) -> bool { self.n() != 0.0 }
    fn count(&mut self) -> usize { self.n() as usize }
    fn p(&mut self) -> P { P { x: self.n(), y: self.n() } }
    fn b(&mut self) -> B { B { x: self.n(), y: self.n(), w: self.n(), h: self.n() } }
    fn many<T>(&mut self, read: impl Fn(&mut Self) -> T) -> Vec<T> { let n = self.count(); (0..n).map(|_| read(self)).collect() }
    fn maybe<T>(&mut self, read: impl Fn(&mut Self) -> T) -> Option<T> { if self.is() { Some(read(self)) } else { None } }
    fn turn(&mut self) -> Box<Turn> { Box::new(Turn { back: (self.n(), self.n()), outline: self.maybe(|r| r.many(|r| r.many(Self::p))), figure: self.maybe(Self::b) }) }
    fn node(&mut self) -> Node { Node { body: self.b(), room: self.b(), centered: self.is(), turn: self.maybe(Self::turn), outline: self.maybe(Self::turn) } }
    fn dock(&mut self) -> Dock { Dock { side: self.count(), p: self.p(), port: self.n() } }
    fn edge(&mut self) -> Edge {
        Edge {
            from: self.count(), to: self.count(), fixed: self.is(),
            style: match self.count() { 0 => Style::Ortho, 1 => Style::Curved, _ => Style::Straight },
            side: self.n(), label_at: self.is(), clear: self.is(), exit_at: self.is(), enter_at: self.is(),
            size: self.maybe(|r| (r.n(), r.n())), docks: [self.maybe(Self::dock), self.maybe(Self::dock)],
        }
    }
}

#[derive(Default)]
struct State { buffer: Vec<f64>, room: Option<search::Room> }
thread_local!(static STATE: RefCell<State> = RefCell::default());

/// Where to write a drawing of this many numbers.
#[no_mangle]
pub extern "C" fn room(size: usize) -> *mut f64 {
    STATE.with_borrow_mut(|s| { s.buffer.clear(); s.buffer.resize(size, 0.0); s.buffer.as_mut_ptr() })
}
/// Where the answer is.
#[no_mangle]
pub extern "C" fn answer() -> *const f64 { STATE.with_borrow(|s| s.buffer.as_ptr()) }

/// How many numbers the answer has: for each line its text and its points, or none when they all stay.
#[no_mangle]
pub extern "C" fn tidy() -> usize {
    STATE.with_borrow_mut(|s| {
        let mut r = Reader { data: &s.buffer, at: 0 };
        let is_landed = r.is();
        let (nodes, frames, titles) = (r.many(Reader::node), r.many(Reader::b), r.many(Reader::b));
        let (edges, laid) = r.many(|r| (r.edge(), (r.many(Reader::p), r.maybe(Reader::b)))).into_iter().unzip();
        let mut tidy = Tidy::new(nodes, edges, frames, titles, laid, s.room.take().unwrap_or_default());
        let lines = tidy.run(is_landed);
        let mut room = tidy.into_room();
        // The searches of `place` were for this same drawing, and the next one starts without them.
        room.forget();
        s.room = Some(room);
        s.buffer.clear();
        for line in lines.iter().flatten() {
            let label = line.label.unwrap_or(B { x: f64::NAN, y: 0.0, w: 0.0, h: 0.0 });
            s.buffer.extend([label.x, label.y, label.w, label.h, line.way.p.len() as f64]);
            s.buffer.extend(line.way.p.iter().flat_map(|p| [p.x, p.y]));
        }
        s.buffer.len()
    })
}

/// Puts the boxes and the lines of a graph, which comes as `placed` of engine/src/render/place-rust.ts writes it. The answer has the size
/// of the drawing, the places of the boxes, the zones, and the lines as in `tidy`. None when it cannot.
#[no_mangle]
pub extern "C" fn place() -> usize {
    STATE.with_borrow_mut(|s| {
        let mut r = Reader { data: &s.buffer, at: 0 };
        let (down, lanes) = (r.is(), r.is());
        let corner = r.maybe(|r| (r.n(), r.n()));
        let aspect = r.maybe(Reader::n);
        // A zone is one more than its number, so that zero is none.
        let zone = |r: &mut Reader| r.count().wrapping_sub(1);
        let leaves = r.many(|r| Leaf { w: r.n(), h: r.n(), zone: zone(r), centered: false, pull: 0, before: r.maybe(Reader::p) });
        let zones = r.many(|r| Zone { parent: zone(r), top: r.n(), bottom: r.n(), wide: r.n() });
        let links = r.many(|r| Link { from: r.count(), to: r.count(), label: r.maybe(|r| (r.n(), r.n())), loop_room: r.n(), ports: [r.maybe(|r| (r.count(), r.n())), r.maybe(|r| (r.count(), r.n()))] });
        let effort = Effort { starts: r.count(), sweeps: r.count(), routed: r.count() };
        let mut room = s.room.take().unwrap_or_default();
        room.forget();
        let found = place::place(&Graph { down, leaves, zones, links, corner, lanes, aspect }, effort, &mut room);
        s.room = Some(room);
        s.buffer.clear();
        let Some(d) = found else { return 0 };
        s.buffer.extend([d.w, d.h]);
        for b in d.leaves.iter().chain(&d.zones) { s.buffer.extend([b.x, b.y, b.w, b.h]); }
        for (points, label) in &d.lines {
            let label = label.unwrap_or(B { x: f64::NAN, y: 0.0, w: 0.0, h: 0.0 });
            s.buffer.extend([label.x, label.y, label.w, label.h, points.len() as f64]);
            s.buffer.extend(points.iter().flat_map(|p| [p.x, p.y]));
        }
        s.buffer.len()
    })
}
