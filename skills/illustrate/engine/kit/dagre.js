// Layered layout by dagre, for graphs the small own layout does not handle well (many nodes, long or crossing edges).
// Import it from `illustrate/kit/dagre`, so pages that do not need it do not carry its 50 KB.
// Vendored: @dagrejs/dagre 3.1.5, MIT (vendor/LICENSE-dagre.txt).
import { finish } from './layout.js';
import { Graph, layout } from './vendor/dagre.esm.js';

const DEFAULT_W = 120;
const DEFAULT_H = 56;

/**
 * Same input and output shape as `layered`, plus `points`: `{ 'a>b': [[x, y], ...] }`, the route dagre chose for each
 * edge (ends touch the node borders). opts: dir 'right' | 'down', gapRank, gapNode, w/h defaults, x/y (origin).
 * No `area`: dagre output is not scaled, so text keeps its size.
 */
export function layeredDagre(nodes, edges = [], opts = {}) {
  const list = nodes.map((n) => {
    const spec = typeof n === 'string' ? { id: n } : n;
    return { ...spec, w: spec.w ?? opts.w ?? DEFAULT_W, h: spec.h ?? opts.h ?? DEFAULT_H };
  });
  const known = new Set(list.map(n => n.id));
  for (const [a, b] of edges) {
    if (!known.has(a) || !known.has(b)) { throw new Error(`Edge ${a} -> ${b} names an unknown node (known: ${[...known].join(', ')})`); }
  }
  const g = new Graph({ multigraph: false });
  g.setGraph({ rankdir: (opts.dir ?? 'right') === 'right' ? 'LR' : 'TB', ranksep: opts.gapRank ?? 70, nodesep: opts.gapNode ?? 36, marginx: 0, marginy: 0 });
  g.setDefaultEdgeLabel(() => ({}));
  for (const n of list) { g.setNode(n.id, { width: n.w, height: n.h }); }
  for (const [a, b] of edges) { g.setEdge(a, b); }
  layout(g);
  const raw = list.map((n) => {
    const p = g.node(n.id);
    return { id: n.id, x: p.x - n.w / 2, y: p.y - n.h / 2, w: n.w, h: n.h };
  });
  const out = finish(raw, { x: opts.x, y: opts.y }, { edges: edges.map(e => [...e]), dir: opts.dir ?? 'right' });
  const dx = out.list[0].x - raw[0].x;
  const dy = out.list[0].y - raw[0].y;
  out.points = Object.fromEntries(edges.map(([a, b]) => [`${a}>${b}`, g.edge(a, b).points.map(p => [p.x + dx, p.y + dy])]));
  return out;
}
