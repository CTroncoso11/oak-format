//! The last look at the lines of a drawing, as WebAssembly. What goes in and out are numbers in one buffer: `numbersOf` of engine/src/render/tidy-rust.ts writes them.
mod geometry;
mod search;
mod tidy;

use geometry::{B, P};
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
    fn turn(&mut self) -> Turn { Turn { back: (self.n(), self.n()), outline: self.maybe(|r| r.many(|r| r.many(Self::p))), figure: self.maybe(Self::b) } }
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
        s.room = Some(tidy.into_room());
        s.buffer.clear();
        for line in lines.iter().flatten() {
            let label = line.label.unwrap_or(B { x: f64::NAN, y: 0.0, w: 0.0, h: 0.0 });
            s.buffer.extend([label.x, label.y, label.w, label.h, line.way.p.len() as f64]);
            s.buffer.extend(line.way.p.iter().flat_map(|p| [p.x, p.y]));
        }
        s.buffer.len()
    })
}
