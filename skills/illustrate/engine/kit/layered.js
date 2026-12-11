// Small layered layout for flows: ranks by longest path, barycenter ordering, centered rows.
// Fits the 3 to 12 node diagrams the rubric allows. Bigger or denser graphs: use `illustrate/kit/dagre`.
import { finish } from './layout.js';

const DEFAULT_W = 120;
const DEFAULT_H = 56;

/** Drops edges that close a cycle (found by depth-first search), so ranking always terminates. */
function acyclic(ids, edges) {
  const out = new Map(ids.map(id => [id, []]));
  for (const [a, b] of edges) { out.get(a).push(b); }
  const state = new Map();
  const keep = [];
  const visit = (id) => {
    state.set(id, 1);
    for (const next of out.get(id)) {
      if (state.get(next) === 1) { continue; }
      keep.push([id, next]);
      if (!state.has(next)) { visit(next); }
    }
    state.set(id, 2);
  };
  for (const id of ids) { if (!state.has(id)) { visit(id); } }
  return keep;
}

/** Edges with unknown ids throw, so typos fail at build time. */
function checkEdges(ids, edges) {
  const known = new Set(ids);
  for (const [a, b] of edges) {
    if (!known.has(a) || !known.has(b)) { throw new Error(`Edge ${a} -> ${b} names an unknown node (known: ${ids.join(', ')})`); }
  }
}

/**
 * nodes: ids or {id, w, h}. edges: [from, to] pairs. opts: dir 'right' | 'down', gapRank (between ranks),
 * gapNode (inside a rank), w/h defaults, maxW (when `dir: 'right'` is wider than this, the layout flips to 'down').
 * Returns the usual layout object plus `edges` (the pairs, ready for connect()) and `ranks` (id lists).
 */
export function layered(nodes, edges = [], opts = {}) {
  const place = (list, dir) => {
    const ids = list.map(n => n.id);
    checkEdges(ids, edges);
    const dag = acyclic(ids, edges);
    const rank = new Map(ids.map(id => [id, 0]));
    // Longest path: relax until stable (the graph is acyclic, so this ends within `ids.length` passes).
    for (let pass = 0; pass < ids.length; pass++) {
      let moved = false;
      for (const [a, b] of dag) {
        if (rank.get(b) < rank.get(a) + 1) { rank.set(b, rank.get(a) + 1); moved = true; }
      }
      if (!moved) { break; }
    }
    const depth = Math.max(0, ...rank.values());
    const ranks = Array.from({ length: depth + 1 }, (_, r) => ids.filter(id => rank.get(id) === r));
    const index = new Map();
    const reindex = () => ranks.forEach(row => row.forEach((id, i) => index.set(id, i)));
    reindex();
    const mean = (id, rows) => {
      const near = dag.flatMap(([a, b]) => (a === id ? [b] : b === id ? [a] : [])).filter(n => rows.has(n));
      return near.length ? near.reduce((s, n) => s + index.get(n), 0) / near.length : index.get(id);
    };
    for (let sweep = 0; sweep < 4; sweep++) {
      const order = sweep % 2 === 0 ? [...ranks.keys()].slice(1) : [...ranks.keys()].slice(0, -1).reverse();
      for (const r of order) {
        const other = new Set(ranks[sweep % 2 === 0 ? r - 1 : r + 1]);
        ranks[r] = ranks[r].map(id => [id, mean(id, other)]).sort((a, b) => a[1] - b[1]).map(([id]) => id);
        reindex();
      }
    }
    // Logical orientation is top to bottom; 'right' swaps width and height, then swaps the result back.
    const flip = dir === 'right';
    const size = (id) => {
      const n = list.find(x => x.id === id);
      return flip ? { w: n.h, h: n.w } : { w: n.w, h: n.h };
    };
    const gapNode = opts.gapNode ?? 36;
    const gapRank = opts.gapRank ?? 70;
    const rowW = ranks.map(row => row.reduce((s, id) => s + size(id).w, 0) + gapNode * Math.max(0, row.length - 1));
    const widest = Math.max(...rowW);
    const raw = [];
    let y = 0;
    ranks.forEach((row, r) => {
      const rowH = Math.max(...row.map(id => size(id).h));
      let x = (widest - rowW[r]) / 2;
      for (const id of row) {
        const s = size(id);
        raw.push({ id, x, y: y + (rowH - s.h) / 2, w: s.w, h: s.h });
        x += s.w + gapNode;
      }
      y += rowH + gapRank;
    });
    const rects = flip ? raw.map(r => ({ id: r.id, x: r.y, y: r.x, w: r.h, h: r.w })) : raw;
    return finish(rects, { ...opts, fit: opts.fit ?? false }, { edges: edges.map(e => [...e]), ranks, dir });
  };
  const build = (dir) => {
    const list = nodes.map((n) => {
      const spec = typeof n === 'string' ? { id: n } : n;
      return { ...spec, w: spec.w ?? opts.w ?? DEFAULT_W, h: spec.h ?? opts.h ?? DEFAULT_H };
    });
    return place(list, dir);
  };
  const first = build(opts.dir ?? 'right');
  if (opts.maxW && first.bounds.w > opts.maxW && first.dir === 'right') { return build('down'); }
  return first;
}
