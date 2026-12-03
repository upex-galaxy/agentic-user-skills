// Orthogonal link routing around boxes, and placement of the labels of those links. Shared by `erd` and `archDiff`.
// Nothing here is a piece: it is pure geometry, so tests can prove that no line enters or runs along a box.
import { clamp } from '../math.js';
import { inflate } from './diagram-kit.js';

const SIDES = {
  left: { n: [-1, 0], dir: 1 },
  right: { n: [1, 0], dir: 0 },
  top: { n: [0, -1], dir: 3 },
  bottom: { n: [0, 1], dir: 2 },
};
const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1]]; // right, left, down, up
const OPPOSITE = [1, 0, 3, 2];
const EPS = 0.01;

/** Segments of a polyline as { horiz, c (the fixed coordinate), a, b (the range, a <= b) }. */
export function segmentsOf(pts) {
  return pts.slice(1).map((q, i) => {
    const p = pts[i];
    const horiz = Math.abs(q[1] - p[1]) < Math.abs(q[0] - p[0]);
    const [u, v] = horiz ? [p[0], q[0]] : [p[1], q[1]];
    return { horiz, c: horiz ? p[1] : p[0], a: Math.min(u, v), b: Math.max(u, v) };
  });
}

/** True when the segment passes through the inside of the rect (touching its border does not count). */
export function segmentHits(seg, r) {
  const [c0, c1, a0, a1] = seg.horiz ? [r.y, r.y + r.h, r.x, r.x + r.w] : [r.x, r.x + r.w, r.y, r.y + r.h];
  return seg.c > c0 + EPS && seg.c < c1 - EPS && Math.min(seg.b, a1) - Math.max(seg.a, a0) > EPS;
}

/** Number of proper crossings between two orthogonal polylines. */
export function crossingCount(p, q) {
  let n = 0;
  for (const a of segmentsOf(p)) {
    for (const b of segmentsOf(q)) {
      if (a.horiz !== b.horiz && b.c > a.a + EPS && b.c < a.b - EPS && a.c > b.a + EPS && a.c < b.b - EPS) { n++; }
    }
  }
  return n;
}

/**
 * Places on each side of a box where a link may start or end: the middle first, then `step` apart towards the corners,
 * plus the `aligned` places ({ horizontal side: [y], vertical side: [x] }) that face a linked box head on.
 */
function portsOf(r, step, margin, stub, aligned) {
  const out = [];
  for (const [side, { n, dir }] of Object.entries(SIDES)) {
    const along = n[0] ? r.h : r.w;
    const offs = [0];
    for (let k = 1; k * step <= along / 2 - margin; k++) { offs.push(-k * step, k * step); }
    // A side too short for a second middle slot still offers two ports, half a step from the middle.
    if (offs.length === 1 && along / 2 - margin >= step / 2) { offs.push(-step / 2, step / 2); }
    for (const at of aligned[side] ?? []) {
      const off = at - (n[0] ? r.y + r.h / 2 : r.x + r.w / 2);
      if (Math.abs(off) <= along / 2 - margin && !offs.some(v => Math.abs(v - off) < 1)) { offs.push(off); }
    }
    for (const off of offs) {
      const p = n[0] ? [n[0] < 0 ? r.x : r.x + r.w, r.y + r.h / 2 + off] : [r.x + r.w / 2 + off, n[1] < 0 ? r.y : r.y + r.h];
      out.push({ side, dir, off, p, q: [p[0] + n[0] * stub, p[1] + n[1] * stub] });
    }
  }
  return out;
}

/** For every pair of linked boxes that overlap along one axis: one shared coordinate, so their link can be a straight line. */
function facingPlaces(boxes, links) {
  const out = Object.fromEntries(Object.keys(boxes).map(id => [id, {}]));
  const add = (id, side, v) => { (out[id][side] ??= []).push(v); };
  for (const { from, to } of links) {
    const [a, b] = [boxes[from], boxes[to]];
    for (const [axis, size, near, far] of [['y', 'h', 'left', 'right'], ['x', 'w', 'top', 'bottom']]) {
      const lo = Math.max(a[axis], b[axis]);
      const hi = Math.min(a[axis] + a[size], b[axis] + b[size]);
      if (from === to || hi - lo < 44) { continue; }
      const other = axis === 'y' ? 'x' : 'y';
      const first = a[other] < b[other];
      add(from, first ? far : near, (lo + hi) / 2);
      add(to, first ? near : far, (lo + hi) / 2);
    }
  }
  return out;
}

/** Sorted, unique grid coordinates: every required one, plus lanes in the free space between them, at least `lane` apart. */
function gridLines(required, optional, lane, lo, hi) {
  const all = [];
  const near = v => all.some(u => Math.abs(u - v) < lane * 0.55);
  const add = (v) => {
    if (v >= lo - EPS && v <= hi + EPS && !all.some(u => Math.abs(u - v) < 0.5)) { all.push(v); }
  };
  required.forEach(add);
  for (const v of optional) {
    if (!near(v)) { add(v); }
  }
  const sorted = [...all].sort((a, b) => a - b);
  for (let i = 1; i < sorted.length; i++) {
    const gap = sorted[i] - sorted[i - 1];
    const k = Math.min(7, Math.floor(gap / lane) - 1);
    if (k < 1) { continue; }
    const mid = (sorted[i] + sorted[i - 1]) / 2;
    add(mid);
    const side = Math.floor((k - 1) / 2);
    for (let j = 1; j <= side; j++) {
      add(mid - j * lane);
      add(mid + j * lane);
    }
  }
  return all.sort((a, b) => a - b);
}

class Heap {
  items = [];
  push(f, v) {
    const a = this.items;
    a.push({ f, v });
    let i = a.length - 1;
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (a[p].f <= a[i].f) { break; }
      [a[p], a[i]] = [a[i], a[p]];
      i = p;
    }
  }

  pop() {
    const a = this.items;
    const top = a[0];
    const last = a.pop();
    if (a.length) {
      a[0] = last;
      let i = 0;
      for (;;) {
        let m = i;
        for (const c of [2 * i + 1, 2 * i + 2]) {
          if (c < a.length && a[c].f < a[m].f) { m = c; }
        }
        if (m === i) { break; }
        [a[m], a[i]] = [a[i], a[m]];
        i = m;
      }
    }
    return top?.v;
  }
}

/** Drop the points that sit in the middle of a straight run. */
function simplify(pts) {
  const out = [pts[0]];
  for (let i = 1; i < pts.length - 1; i++) {
    const a = out[out.length - 1];
    const b = pts[i];
    const c = pts[i + 1];
    const straight = (Math.abs(a[0] - b[0]) < EPS && Math.abs(b[0] - c[0]) < EPS) || (Math.abs(a[1] - b[1]) < EPS && Math.abs(b[1] - c[1]) < EPS);
    if (!straight) { out.push(b); }
  }
  out.push(pts[pts.length - 1]);
  return out;
}

/**
 * Route every link around every box with horizontal and vertical segments only.
 *
 * `boxes` is { id: rect }, `links` is [{ from, to }] (two different ids). Options: `obstacles` (more rects no line may
 * enter, such as zone titles), `rails` ([{ horiz, c, a, b }]: lines no segment may run along, such as zone borders),
 * `bounds` (rect the lines stay in), `clear` (least distance between a line and a box it does not start from), `stub`
 * (straight run out of a port, room for an end marker), `portStep` (distance between two ports of one side), `lane`
 * (distance between parallel lines). A link may name the sides it would rather use (`fromSide`, `toSide`).
 *
 * A line never enters a box and never runs along its border. Sharing a stretch with another line, crossing it and
 * bending are costs, in that order. Returns one { pts, fromSide, toSide } per link, or null when no route exists.
 */
export function routeLinks(boxes, links, o = {}) {
  const clear = o.clear ?? 16;
  const stub = Math.max(o.stub ?? 24, clear);
  const portStep = o.portStep ?? 36;
  const lane = o.lane ?? 18;
  const rails = o.rails ?? [];
  const solids = [...Object.values(boxes), ...(o.obstacles ?? [])];
  const walls = solids.map(r => inflate(r, clear - 0.5));
  const facing = facingPlaces(boxes, links);
  const ports = Object.fromEntries(Object.entries(boxes).map(([id, r]) => [id, portsOf(r, portStep, Math.min(18, r.h / 4), stub, facing[id])]));
  const all = solids.concat(o.bounds ? [o.bounds] : []);
  const lo = [Math.min(...all.map(r => r.x)), Math.min(...all.map(r => r.y))];
  const hi = [Math.max(...all.map(r => r.x + r.w)), Math.max(...all.map(r => r.y + r.h))];
  const b = o.bounds ?? { x: lo[0] - stub * 2, y: lo[1] - stub * 2, w: hi[0] - lo[0] + stub * 4, h: hi[1] - lo[1] + stub * 4 };
  const used = new Set(links.flatMap(l => [l.from, l.to]));
  const lines = (axis) => {
    const required = [...used].flatMap(id => ports[id].flatMap(pt => [pt.q[axis]]));
    const optional = walls.flatMap(r => (axis === 0 ? [r.x - 0.5, r.x + r.w + 0.5] : [r.y - 0.5, r.y + r.h + 0.5]));
    const from = axis === 0 ? b.x : b.y;
    const size = axis === 0 ? b.w : b.h;
    return gridLines(required, [...optional, from, from + size], lane, Math.min(from, lo[axis]), Math.max(from + size, hi[axis]));
  };
  const xs = lines(0);
  const ys = lines(1);
  const nx = xs.length;
  const ny = ys.length;
  const ix = v => xs.findIndex(u => Math.abs(u - v) < 0.5);
  const iy = v => ys.findIndex(u => Math.abs(u - v) < 0.5);
  const alongRail = seg => rails.some(r => r.horiz === seg.horiz && Math.abs(r.c - seg.c) < clear * 0.75 && Math.min(seg.b, r.b) - Math.max(seg.a, r.a) > EPS);
  const free = seg => !walls.some(r => segmentHits(seg, r)) && !alongRail(seg);

  // Which grid steps are open at all: right (dir 0) and down (dir 2) of every node, mirrored for left and up.
  const open = new Uint8Array(nx * ny * 4);
  for (let j = 0; j < ny; j++) {
    for (let i = 0; i < nx; i++) {
      if (i + 1 < nx && free({ horiz: true, c: ys[j], a: xs[i], b: xs[i + 1] })) {
        open[(j * nx + i) * 4] = 1;
        open[(j * nx + i + 1) * 4 + 1] = 1;
      }
      if (j + 1 < ny && free({ horiz: false, c: xs[i], a: ys[j], b: ys[j + 1] })) {
        open[(j * nx + i) * 4 + 2] = 1;
        open[((j + 1) * nx + i) * 4 + 3] = 1;
      }
    }
  }

  const done = links.map(() => null);
  const stubOk = (id, pt) => {
    const seg = segmentsOf([pt.p, pt.q])[0];
    return !solids.some(r => r !== boxes[id] && segmentHits(seg, inflate(r, clear / 2)))
      && pt.q[0] >= xs[0] - EPS && pt.q[0] <= xs[nx - 1] + EPS && pt.q[1] >= ys[0] - EPS && pt.q[1] <= ys[ny - 1] + EPS;
  };

  const route = (k) => {
    const { from, to } = links[k];
    const others = done.filter((d, i) => d && i !== k);
    const segs = others.flatMap(d => segmentsOf(d.pts));
    const corners = others.flatMap(d => d.pts.slice(1, -1));
    const taken = new Map(); // box id -> ports already used by other links
    done.forEach((d, i) => {
      if (!d || i === k) { return; }
      for (const [id, p] of [[links[i].from, d.pts[0]], [links[i].to, d.pts[d.pts.length - 1]]]) { taken.set(id, [...(taken.get(id) ?? []), p]); }
    });
    const portFree = (id, pt) => !(taken.get(id) ?? []).some(p => Math.hypot(p[0] - pt.p[0], p[1] - pt.p[1]) < portStep * 0.9);
    const usable = (id) => {
      const ok = ports[id].filter(pt => stubOk(id, pt));
      const fresh = ok.filter(pt => portFree(id, pt));
      return { list: fresh.length ? fresh : ok, crowded: !fresh.length };
    };
    /** Extra cost of drawing `seg` over what is already there: a shared or crowded stretch, a crossing, a touched corner. */
    const traffic = (seg) => {
      let cost = 0;
      for (const s of segs) {
        if (s.horiz === seg.horiz) {
          const over = Math.min(seg.b, s.b) - Math.max(seg.a, s.a);
          const d = Math.abs(s.c - seg.c);
          if (over > EPS && d < lane * 0.7) { cost += over * (d < 2 ? 40 : 6) + 30; }
        }
        else if (s.c > seg.a + EPS && s.c <= seg.b + EPS && seg.c > s.a + EPS && seg.c < s.b - EPS) { cost += 90; }
      }
      for (const p of corners) {
        const [u, v] = seg.horiz ? p : [p[1], p[0]];
        if (Math.abs(v - seg.c) < 4 && u > seg.a + EPS && u <= seg.b + EPS) { cost += 120; }
      }
      return cost;
    };
    const sources = usable(from);
    const targets = usable(to);
    if (!sources.list.length || !targets.list.length) { return null; }
    const bias = (u, other, id, wanted) => {
      const [r, t] = [boxes[id], boxes[other]];
      const n = SIDES[u.side].n;
      const dx = t.x + t.w / 2 - (r.x + r.w / 2);
      const dy = t.y + t.h / 2 - (r.y + r.h / 2);
      const towards = (n[0] * dx + n[1] * dy) / (Math.hypot(dx, dy) || 1);
      return Math.abs(u.off) * 0.35 + (1 - towards) * 6 + (wanted && u.side !== wanted ? 55 : 0);
    };
    const goals = new Map(); // node -> target ports ending there
    for (const t of targets.list) {
      const i = ix(t.q[0]);
      const j = iy(t.q[1]);
      if (i < 0 || j < 0) { continue; }
      const node = j * nx + i;
      goals.set(node, [...(goals.get(node) ?? []), t]);
    }
    if (!goals.size) { return null; }
    const qs = targets.list.map(t => t.q);
    const h = (i, j) => Math.min(...qs.map(q => Math.abs(q[0] - xs[i]) + Math.abs(q[1] - ys[j])));
    const BEND = 45;
    const dist = new Float64Array(nx * ny * 4).fill(Infinity);
    const prev = new Int32Array(nx * ny * 4).fill(-1);
    const start = new Map(); // state -> source port
    const memo = new Map();
    const stepCost = (node, d, i, j) => {
      const key = node * 4 + d;
      let c = memo.get(key);
      if (c === undefined) {
        const seg = segmentsOf([[xs[i], ys[j]], [xs[i + DIRS[d][0]], ys[j + DIRS[d][1]]]])[0];
        c = seg.b - seg.a + traffic(seg);
        memo.set(key, c);
      }
      return c;
    };
    const heap = new Heap();
    for (const src of sources.list) {
      const i = ix(src.q[0]);
      const j = iy(src.q[1]);
      if (i < 0 || j < 0) { continue; }
      const state = (j * nx + i) * 4 + src.dir;
      const cost = stub + bias(src, to, from, links[k].fromSide) + traffic(segmentsOf([src.p, src.q])[0]) + (sources.crowded ? 200 : 0);
      if (cost < dist[state]) {
        dist[state] = cost;
        start.set(state, src);
        heap.push(cost + h(i, j), { state, cost });
      }
    }
    for (;;) {
      const cur = heap.pop();
      if (!cur) { return null; }
      if (cur.goal) {
        const pts = [cur.goal.p];
        let s = cur.state;
        for (;;) {
          const node = s >> 2;
          pts.push([xs[node % nx], ys[Math.floor(node / nx)]]);
          if (prev[s] < 0) { break; }
          s = prev[s];
        }
        const src = start.get(s);
        pts.push(src.p);
        return { pts: simplify(pts.reverse()), fromSide: src.side, toSide: cur.goal.side };
      }
      const { state, cost } = cur;
      if (cost > dist[state] + EPS) { continue; }
      const node = state >> 2;
      const dir = state & 3;
      const i = node % nx;
      const j = Math.floor(node / nx);
      for (const t of goals.get(node) ?? []) {
        const inward = OPPOSITE[t.dir];
        if (dir === t.dir) { continue; } // arriving from the box side would double back over the stub
        const total = cost + (dir === inward ? 0 : BEND) + stub + bias(t, from, to, links[k].toSide) + traffic(segmentsOf([t.p, t.q])[0]) + (targets.crowded ? 200 : 0);
        heap.push(total, { state, goal: t });
      }
      for (let d = 0; d < 4; d++) {
        if (d === OPPOSITE[dir] || !open[node * 4 + d]) { continue; }
        const ni = i + DIRS[d][0];
        const nj = j + DIRS[d][1];
        const next = (nj * nx + ni) * 4 + d;
        const total = cost + stepCost(node, d, i, j) + (d === dir ? 0 : BEND);
        if (total < dist[next] - EPS) {
          dist[next] = total;
          prev[next] = state;
          heap.push(total + h(ni, nj), { state: next, cost: total });
        }
      }
    }
  };

  const centre = r => [r.x + r.w / 2, r.y + r.h / 2];
  const span = (l) => {
    const [a, c] = [centre(boxes[l.from]), centre(boxes[l.to])];
    return Math.abs(a[0] - c[0]) + Math.abs(a[1] - c[1]);
  };
  // Short links first; then every link is routed once more with all the others in place.
  const order = links.map((_, i) => i).sort((p, q) => span(links[p]) - span(links[q]) || p - q);
  for (const k of order) { done[k] = route(k); }
  for (const k of [...order].reverse()) { done[k] = route(k) ?? done[k]; }
  return done;
}

const overlaps = (a, b, m = 0) => a.x < b.x + b.w + m && b.x < a.x + a.w + m && a.y < b.y + b.h + m && b.y < a.y + a.h + m;
const rectHitsSeg = (r, s) => segmentHits(s, r);

/** The square around each end of a path where its end marker lives; labels stay out of it. */
export function endZones(pts, reach, half) {
  return [[pts[0], pts[1]], [pts[pts.length - 1], pts[pts.length - 2]]].map(([p, q]) => {
    const d = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1;
    const u = [(q[0] - p[0]) / d, (q[1] - p[1]) / d];
    const end = [p[0] + u[0] * reach, p[1] + u[1] * reach];
    const x = Math.min(p[0], end[0]) - (u[0] ? 0 : half);
    const y = Math.min(p[1], end[1]) - (u[1] ? 0 : half);
    return { x, y, w: Math.abs(end[0] - p[0]) + (u[0] ? 0 : half * 2), h: Math.abs(end[1] - p[1]) + (u[1] ? 0 : half * 2) };
  });
}

/**
 * A centre for the label of each path (`sizes[i]` = { w, h } or null): on one of its straight runs, or right beside it,
 * never over a blocked rect, another label or an end marker, and as far from other lines as it can. `frames` are rects
 * a label may sit on but should not straddle (zone borders). Returns { centers, misses } (labels with no free place).
 */
export function placeRouteLabels(paths, sizes, o) {
  const { blocked, bounds, reach = 20, half = 12, frames = [] } = o;
  const zones = paths.flatMap(p => (p ? endZones(p, reach, half) : []));
  const placed = [];
  let misses = 0;
  const centers = paths.map(() => null);
  const options = (i) => {
    const pts = paths[i];
    const { w, h } = sizes[i];
    const segs = segmentsOf(pts);
    const total = segs.reduce((n, s) => n + s.b - s.a, 0);
    const out = [];
    let walked = 0;
    segs.forEach((s, k) => {
      const len = s.b - s.a;
      const forward = (s.horiz ? pts[k + 1][0] - pts[k][0] : pts[k + 1][1] - pts[k][1]) >= 0;
      const n = Math.max(1, Math.ceil(len / 8));
      for (let q = 0; q <= n; q++) {
        const u = s.a + (len * q) / n;
        const along = walked + (forward ? u - s.a : s.b - u);
        const mid = Math.abs(along / total - 0.5) * 30;
        const room = Math.min(u - s.a, s.b - u);
        const need = (s.horiz ? w : h) / 2 + 6;
        const on = s.horiz ? [u, s.c] : [s.c, u];
        out.push({ c: on, cost: mid + (room >= need ? 0 : 25 + (need - room) * 0.5) });
        const shift = (s.horiz ? h : w) / 2 + 7;
        for (const sign of [-1, 1]) {
          out.push({ c: s.horiz ? [u, s.c + sign * shift] : [s.c + sign * shift, u], cost: mid + 14 + (s.horiz && sign > 0 ? 2 : 0) });
        }
      }
      walked += len;
    });
    return out;
  };
  // The widest labels have the fewest places: they choose first.
  const order = paths.map((p, i) => i).filter(i => paths[i] && sizes[i]).sort((a, b) => sizes[b].w - sizes[a].w || a - b);
  const foreign = paths.map((_, i) => paths.flatMap((p, k) => (p && k !== i ? segmentsOf(p) : [])));
  for (const i of order) {
    const { w, h } = sizes[i];
    let best = null;
    for (const opt of options(i)) {
      const c = [clamp(opt.c[0], bounds.x + w / 2, bounds.x + bounds.w - w / 2), clamp(opt.c[1], bounds.y + h / 2, bounds.y + bounds.h - h / 2)];
      const r = { x: c[0] - w / 2, y: c[1] - h / 2, w, h };
      const solid = blocked.filter(x => overlaps(r, x, 5)).length + placed.filter(x => overlaps(r, x, 6)).length;
      const marks = zones.filter(z => overlaps(r, z, 1)).length;
      let cost = opt.cost + solid * 10000 + marks * 400 + Math.hypot(c[0] - opt.c[0], c[1] - opt.c[1]) * 2;
      cost += foreign[i].filter(s => rectHitsSeg(r, s)).length * 150 + foreign[i].filter(s => rectHitsSeg(inflate(r, 9), s)).length * 25;
      cost += frames.filter(f => overlaps(r, f) && !(r.x >= f.x && r.y >= f.y && r.x + r.w <= f.x + f.w && r.y + r.h <= f.y + f.h)).length * 8;
      if (!best || cost < best.cost) { best = { cost, c, r, solid }; }
    }
    if (best.solid) { misses++; }
    placed.push(best.r);
    centers[i] = best.c;
  }
  return { centers, misses };
}

/** The part of a polyline up to fraction `p` of its length. */
export function partialPath(pts, p) {
  if (p >= 1) { return pts; }
  const lens = pts.slice(1).map((q, i) => Math.hypot(q[0] - pts[i][0], q[1] - pts[i][1]));
  let d = Math.max(0, p) * lens.reduce((a, b) => a + b, 0);
  const out = [pts[0]];
  for (let i = 0; i < lens.length; i++) {
    if (d >= lens[i]) {
      out.push(pts[i + 1]);
      d -= lens[i];
      continue;
    }
    const k = lens[i] ? d / lens[i] : 0;
    out.push([pts[i][0] + (pts[i + 1][0] - pts[i][0]) * k, pts[i][1] + (pts[i + 1][1] - pts[i][1]) * k]);
    break;
  }
  return out;
}

/** Draw an orthogonal path segment by segment, so corners stay sharp in every preset. o: the options of style.line. */
export function drawPath(api, pts, o = {}) {
  const part = partialPath(pts, o.p ?? 1);
  part.slice(1).forEach((q, i) => api.style.line(api, [part[i], q], { ...o, p: 1, head: Boolean(o.head) && (o.p ?? 1) >= 0.97 && i === part.length - 2, seed: (o.seed ?? 1) + i }));
}
