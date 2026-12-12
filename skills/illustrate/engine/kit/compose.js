// Composition helpers: turn a layout result into drawn nodes and edges in one call each.
import { edge, esc, motion, node } from './base.js';
import { connect, createRegistry } from './layout.js';

/**
 * One node per id in `spec` (`{ id: 'Label' | { text, sub, icon, step, ... } }`), drawn in the layout rect of that id.
 * `common` options apply to all (`cls`, `anim`, ...); a spec entry wins over `common`. Unknown ids throw.
 */
export function nodes(L, spec, common = {}) {
  return Object.entries(spec).map(([id, s]) => {
    const rect = L.rects[id];
    if (!rect) { throw new Error(`Unknown node "${id}" (known: ${Object.keys(L.rects).join(', ')})`); }
    return node(rect, { ...common, ...(typeof s === 'string' ? { text: s } : s) });
  }).join('');
}

/**
 * One edge per pair in `L.edges`. Routes come from dagre (`L.points`) when present, else from the rect anchors.
 * opts: route 'elbow' | 'straight' (default 'elbow'), any `edge` option, and `each([from, to], index)` that returns
 * extra options for one edge (for example `{ step: 2 }`).
 */
export function links(L, opts = {}) {
  const { each, route = 'elbow', ...common } = opts;
  const reg = createRegistry();
  reg.addAll(L.rects);
  return (L.edges ?? []).map((pair, i) => {
    const [a, b] = pair;
    const pts = L.points?.[`${a}>${b}`] ?? connect(reg, a, b, { route, gap: 4 }).pts;
    return edge(pts, { ...common, ...each?.(pair, i) });
  }).join('');
}

/**
 * A boundary around some layout rects: a dashed rounded box with its label inside the top edge. Draw it BEFORE the nodes.
 * `ids` names rects of the layout `L`. opts: label, pad (default 16), step, anim, key. Use it for ownership, trust zones
 * and "everything in here belongs together".
 */
export function contain(L, ids, o = {}) {
  const rects = ids.map((id) => {
    if (!L.rects[id]) { throw new Error(`Unknown node "${id}" (known: ${Object.keys(L.rects).join(', ')})`); }
    return L.rects[id];
  });
  const pad = o.pad ?? 16;
  const x = Math.min(...rects.map(r => r.x)) - pad;
  const y = Math.min(...rects.map(r => r.y)) - pad - 8;
  const w = Math.max(...rects.map(r => r.x + r.w)) + pad - x;
  const h = Math.max(...rects.map(r => r.y + r.h)) + pad - y;
  const tag = o.label ? `<text x="${x + 14}" y="${y + 19}" class="s start" font-size="13">${esc(o.label)}</text>` : '';
  return `<g${motion(o)}><rect x="${x}" y="${y}" width="${w}" height="${h}" rx="14" class="soft dash"/>${tag}</g>`;
}
