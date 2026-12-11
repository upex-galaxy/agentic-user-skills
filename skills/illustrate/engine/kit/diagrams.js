// Diagram components: data in, a screen's `{ steps, draw }` out. Spread it into a screen: `{ id, title, ...flow({...}) }`.
// Each lays itself out, switches to a phone layout when `ctx.narrow` (viewBox 360 or less), and by default walks:
// elements are revealed in reading order, one engine step at a time, so a reader who only scrolls sees the whole story.
// `walk: false` shows everything at once. Labels are wrapped by a width estimate, so text does not collide by construction.
import { edge, esc, icon, node, scene, textWidth, wrap } from './base.js';
import { links, nodes } from './compose.js';
import { layered } from './layered.js';
import { connect, createRegistry, grid, radial, row } from './layout.js';

/** Widest drawing allowed on a phone, minus the scene padding on both sides. */
export const NARROW_W = 336;

const cap = s => String(s).charAt(0).toUpperCase() + String(s).slice(1);
const need = (spec, name) => {
  if (!spec || !spec.label) { throw new Error(`${name} needs a label: the aria-label that describes the drawing`); }
};
const norm = (items, name) => {
  if (!Array.isArray(items) || !items.length) { throw new Error(`${name} needs a non-empty list`); }
  return items.map(i => (typeof i === 'string' ? { text: i } : { ...i }));
};
/** `{ steps, draw }` for a screen: `build(narrow)` returns the finished <svg>. */
const make = (steps, build) => ({ steps, draw: ctx => build(Boolean(ctx?.narrow)) });
const at = (walk, n) => (walk ? n : 0);

// ---------- flow ----------

/**
 * Things moving through parts. spec: label, nodes (ids or { id, text, sub, icon, accent }), edges ([from, to] pairs, default
 * a chain in node order), dir ('right' | 'down'), w, h, layout (a layout function with the `layered` signature, for example
 * `layeredDagre` from 'illustrate/kit/dagre' for bigger graphs), walk (true: reveal rank by rank; 'light': everything shows,
 * dim until its rank lights up; false: all at once). One step per rank of the graph.
 */
export function flow(spec) {
  need(spec, 'flow');
  const items = (spec.nodes ?? []).map(n => (typeof n === 'string' ? { id: n, text: cap(n) } : { text: cap(n.id), ...n }));
  if (items.length < 2) { throw new Error('flow needs at least 2 nodes'); }
  const ids = items.map(n => n.id);
  const edges = spec.edges ?? ids.slice(1).map((id, i) => [ids[i], id]);
  const probe = layered(ids, edges, {});
  const rank = new Map(probe.ranks.flatMap((r, i) => r.map(id => [id, i])));
  const widest = Math.max(...probe.ranks.map(r => r.length));
  const walk = spec.walk !== false;
  const light = spec.walk === 'light';
  const place = spec.layout ?? layered;
  const h = spec.h ?? 68;
  return make(at(walk, probe.ranks.length - 1), (narrow) => {
    const run = w => place(ids.map(id => ({ id, w, h })), edges, { dir: narrow ? 'down' : (spec.dir ?? 'right'), gapRank: 56, gapNode: 28, x: 0, y: 0 });
    let L = run(spec.w ?? 104);
    if (narrow && L.bounds.w > NARROW_W) { L = run(Math.floor((NARROW_W - 28 * (widest - 1)) / widest)); }
    const spec2 = Object.fromEntries(items.map(n => [n.id, { text: n.text, sub: n.sub, icon: n.icon, cls: n.accent ? 'soft' : 'box', ...(light ? { lit: rank.get(n.id) } : { step: at(walk, rank.get(n.id)) }) }]));
    const each = ([, b]) => (light ? { lit: rank.get(b) } : { step: at(walk, rank.get(b)) });
    return scene(spec.label, L.bounds, `${nodes(L, spec2)}${links(L, { cls: 'ln-acc', draw: walk && !light, each })}`);
  });
}

// ---------- steps ----------

/**
 * A procedure a person follows. spec: label, items (strings or { text, icon }), dir ('down' default, or 'right' for up to 5
 * short steps; phones always use 'down'), walk. One step per item after the first.
 */
export function steps(spec) {
  need(spec, 'steps');
  const items = norm(spec.items, 'steps');
  const walk = spec.walk !== false;
  return make(at(walk, items.length - 1), (narrow) => {
    const horizontal = spec.dir === 'right' && !narrow && items.length <= 5;
    if (horizontal) {
      const w = 124;
      const wrapped = items.map(i => wrap(i.text, w - 20));
      const h = 62 + Math.max(...wrapped.map(l => l.length)) * 20;
      const L = row(items.map((_, i) => ({ id: `s${i}`, w, h })), { gap: 40, x: 0, y: 0 });
      const body = items.map((it, i) => {
        const r = L.rects[`s${i}`];
        const text = wrapped[i].map((t, k) => `<text x="${r.x + w / 2}" y="${r.y + 58 + k * 20}" class="b">${esc(t)}</text>`).join('');
        return `<g${at(walk, i) ? ` data-step="${at(walk, i)}"` : ''}><rect x="${r.x}" y="${r.y}" width="${w}" height="${h}" rx="12" class="box"/><circle cx="${r.x + w / 2}" cy="${r.y + 28}" r="14" class="fill-acc"/><text x="${r.x + w / 2}" y="${r.y + 33}" class="b on-acc">${i + 1}</text>${text}</g>`;
      }).join('');
      const reg = createRegistry();
      reg.addAll(L.rects);
      const arrows = items.slice(1).map((_, i) => edge(connect(reg, `s${i}`, `s${i + 1}`, { gap: 4 }).pts, { cls: 'ln-acc', step: at(walk, i + 1) })).join('');
      return scene(spec.label, L.bounds, body + arrows);
    }
    const w = narrow ? NARROW_W : 360;
    const wrapped = items.map(i => wrap(i.text, w - 78));
    const hs = wrapped.map(l => Math.max(52, 20 + l.length * 20));
    let y = 0;
    const body = items.map((it, i) => {
      const top = y;
      y += hs[i] + 12;
      const text = wrapped[i].map((t, k) => `<text x="52" y="${top + hs[i] / 2 - (wrapped[i].length - 1) * 10 + 5 + k * 20}" class="b start">${esc(t)}</text>`).join('');
      return `<g${at(walk, i) ? ` data-step="${at(walk, i)}"` : ''}><rect x="0" y="${top}" width="${w}" height="${hs[i]}" rx="12" class="box"/><circle cx="26" cy="${top + hs[i] / 2}" r="14" class="fill-acc"/><text x="26" y="${top + hs[i] / 2 + 5}" class="b on-acc">${i + 1}</text>${text}</g>`;
    }).join('');
    return scene(spec.label, { x: 0, y: 0, w, h: y - 12 }, body);
  });
}

// ---------- compare ----------

/**
 * A choice between 2 or 3 options. spec: label, options ({ name, points: [text, ...], pick, icon }), walk. Columns on a
 * wide screen, stacked cards on a phone. `pick` marks the recommended option. One step per option after the first.
 */
export function compare(spec) {
  need(spec, 'compare');
  const opts = (spec.options ?? []).map(o => ({ points: [], ...o }));
  if (opts.length < 2 || opts.length > 3) { throw new Error('compare needs 2 or 3 options'); }
  const walk = spec.walk !== false;
  return make(at(walk, opts.length - 1), (narrow) => {
    const cols = narrow ? 1 : opts.length;
    const gap = 14;
    const cw = narrow ? NARROW_W : (opts.length === 2 ? 190 : 150);
    const pts = opts.map(o => o.points.map(p => wrap(p, cw - 44)));
    const heights = pts.map(p => 58 + p.reduce((s, l) => s + l.length * 20 + 6, 0));
    const colH = Math.max(...heights);
    let y = 0;
    const body = opts.map((o, i) => {
      const x = narrow ? 0 : i * (cw + gap);
      const top = narrow ? y : 0;
      const h = narrow ? heights[i] : colH;
      if (narrow) { y += h + 12; }
      let py = top + 58;
      const lines = pts[i].map((p) => {
        const out = p.map((t, k) => `<text x="${x + 30}" y="${py + 15 + k * 20}" class="start">${esc(t)}</text>`).join('');
        const dot = `<circle cx="${x + 18}" cy="${py + 10}" r="3" class="fill-acc"/>`;
        py += p.length * 20 + 6;
        return dot + out;
      }).join('');
      const mark = o.pick ? icon('check', x + cw - 32, top + 12, 22, 'ok') : (o.icon ? icon(o.icon, x + cw - 32, top + 12, 22, 'acc') : '');
      return `<g${at(walk, i) ? ` data-step="${at(walk, i)}"` : ''}><rect x="${x}" y="${top}" width="${cw}" height="${h}" rx="12" class="${o.pick ? 'soft' : 'box'}"/><text x="${x + 16}" y="${top + 32}" class="b start">${esc(o.name)}</text>${mark}${lines}</g>`;
    }).join('');
    const total = narrow ? { x: 0, y: 0, w: cw, h: y - 12 } : { x: 0, y: 0, w: cols * cw + (cols - 1) * gap, h: colH };
    return scene(spec.label, total, body);
  });
}

// ---------- timeline ----------

/**
 * Events or phases over time. spec: label, events ({ when, text, icon }), walk. Horizontal with labels above and below
 * alternately; a vertical list on a phone. One step per event after the first.
 */
export function timeline(spec) {
  need(spec, 'timeline');
  const ev = norm(spec.events, 'timeline').map(e => ({ when: e.when ?? '', ...e }));
  const walk = spec.walk !== false;
  return make(at(walk, ev.length - 1), (narrow) => {
    const st = i => (at(walk, i) ? ` data-step="${at(walk, i)}"` : '');
    if (narrow) {
      const wrapped = ev.map(e => wrap(e.text, NARROW_W - 64));
      let y = 0;
      const body = ev.map((e, i) => {
        const top = y;
        const h = 28 + wrapped[i].length * 20 + 14;
        y += h;
        const text = wrapped[i].map((t, k) => `<text x="40" y="${top + 44 + k * 20}" class="s start">${esc(t)}</text>`).join('');
        return `<g${st(i)}><circle cx="12" cy="${top + 12}" r="8" class="fill-acc"/><text x="40" y="${top + 17}" class="b start">${esc(e.when)}</text>${text}</g>`;
      }).join('');
      return scene(spec.label, { x: 0, y: 0, w: NARROW_W, h: y }, `<path class="ln" d="M12 12V${Math.max(12, y - 40)}"/>${body}`);
    }
    const S = 150;
    const w = (ev.length - 1) * S + 2 * S / 2;
    const midY = 120;
    const body = ev.map((e, i) => {
      const x = S / 2 + i * S;
      const up = i % 2 === 0;
      const lines = wrap(e.text, 2 * S - 24);
      const when = `<text x="${x}" y="${up ? midY - 34 - lines.length * 20 : midY + 38}" class="b">${esc(e.when)}</text>`;
      const text = lines.map((t, k) => `<text x="${x}" y="${up ? midY - 34 - (lines.length - 1 - k) * 20 + 0 : midY + 58 + k * 20}" class="s">${esc(t)}</text>`).join('');
      const stem = `<path class="ln" d="M${x} ${midY}V${up ? midY - 28 : midY + 22}"/>`;
      return `<g${st(i)}>${stem}<circle cx="${x}" cy="${midY}" r="8" class="fill-acc"/>${when}${text}</g>`;
    }).join('');
    const tallest = Math.max(...ev.map(e => wrap(e.text, 2 * S - 24).length));
    return scene(spec.label, { x: 0, y: midY - 34 - (tallest + 1) * 20, w, h: 2 * (34 + (tallest + 1) * 20) }, `<path class="ln" d="M0 ${midY}H${w}"/>${body}`);
  });
}

// ---------- map ----------

/**
 * A territory: many parts, one whole. spec: label, hub ({ text, icon }), regions ({ text, sub, icon }), walk. The hub
 * sits in the middle with a spoke to each region; on a phone the hub is on top and the regions sit in two columns. One
 * step per region.
 */
export function map(spec) {
  need(spec, 'map');
  const hub = typeof spec.hub === 'string' ? { text: spec.hub } : { ...spec.hub };
  const regions = norm(spec.regions, 'map');
  const walk = spec.walk !== false;
  const ids = regions.map((_, i) => `r${i}`);
  return make(at(walk, regions.length), (narrow) => {
    let L;
    if (narrow) {
      const g = grid(ids, { cols: 2, w: 156, h: 64, gapX: 24, gapY: 24, x: 0, y: 0 });
      const top = row([{ id: 'hub', w: 156, h: 64 }], { x: g.bounds.w / 2 - 78, y: 0 });
      const lowered = Object.fromEntries(Object.entries(g.rects).map(([k, r]) => [k, { ...r, y: r.y + 64 + 52 }]));
      L = { rects: { ...top.rects, ...lowered } };
      L.bounds = { x: 0, y: 0, w: g.bounds.w, h: g.bounds.h + 116 };
    }
    else {
      L = radial(ids, { hub: { id: 'hub', w: 150, h: 76 }, w: 128, h: 64, gap: 36, x: 0, y: 0 });
    }
    const reg = createRegistry();
    reg.addAll(L.rects);
    const spokes = ids.map((id, i) => edge(connect(reg, 'hub', id, { route: narrow ? 'elbow' : 'straight', gap: 4 }).pts, { cls: 'ln-acc', arrow: false, step: at(walk, i + 1) })).join('');
    const hubNode = node(L.rects.hub, { text: hub.text, sub: hub.sub, icon: hub.icon, cls: 'soft' });
    const parts = regions.map((r, i) => node(L.rects[ids[i]], { text: r.text, sub: r.sub, icon: r.icon, step: at(walk, i + 1) })).join('');
    return scene(spec.label, L.bounds, spokes + hubNode + parts);
  });
}

// ---------- sequence ----------

/**
 * Who says what to whom, in order. spec: label, actors (ids or { id, text, icon }), messages ({ from, to, text, reply }),
 * walk. `reply: true` draws a dashed return arrow. A message label is wrapped to fit the distance between its two lanes;
 * the build throws when a word still does not fit, so the fix is a shorter label or neighbouring actors. One step per
 * message after the first.
 */
export function sequence(spec) {
  need(spec, 'sequence');
  const actors = (spec.actors ?? []).map(a => (typeof a === 'string' ? { id: a, text: cap(a) } : { text: cap(a.id), ...a }));
  if (actors.length < 2 || actors.length > 5) { throw new Error('sequence needs 2 to 5 actors'); }
  const lane = new Map(actors.map((a, i) => [a.id, i]));
  const msgs = norm(spec.messages, 'sequence');
  for (const m of msgs) {
    if (!lane.has(m.from) || !lane.has(m.to)) { throw new Error(`message "${m.text}" names an unknown actor (known: ${[...lane.keys()].join(', ')})`); }
    if (m.from === m.to) { throw new Error(`message "${m.text}" goes from an actor to itself: sequence draws messages between two actors`); }
  }
  const walk = spec.walk !== false;
  return make(at(walk, msgs.length - 1), (narrow) => {
    // Lane spacing: the widest unwrapped label per lane hop wants room; a phone gets what fits, labels wrap.
    const n = actors.length;
    const want = Math.max(...msgs.map(m => (textWidth(m.text) + 28) / Math.abs(lane.get(m.to) - lane.get(m.from))), 110);
    const S = narrow ? Math.floor(NARROW_W / n) : Math.min(Math.ceil(want), 220);
    const W = S * n;
    const cx = i => S / 2 + i * S;
    const headW = Math.min(S - 10, 120);
    for (const a of actors) {
      if (textWidth(a.text) + 12 > headW) { throw new Error(`actor "${a.text}" is too long for a ${headW}px box: shorten it`); }
    }
    const heads = actors.map((a, i) => node({ x: cx(i) - headW / 2, y: 0, w: headW, h: 48 }, { text: a.text, icon: undefined, cls: 'soft' })).join('');
    let y = 48 + 24;
    const rows = msgs.map((m, k) => {
      const a = lane.get(m.from);
      const b = lane.get(m.to);
      const span = Math.abs(b - a) * S - 20;
      const lines = wrap(m.text, span);
      if (lines.some(l => textWidth(l) > span + 1)) { throw new Error(`message "${m.text}" does not fit between its two actors: shorten it or place them closer`); }
      const top = y + lines.length * 20;
      y = top + 34;
      const x1 = cx(a) + (b > a ? 4 : -4);
      const x2 = cx(b) + (b > a ? -4 : 4);
      const mid = (cx(a) + cx(b)) / 2;
      const text = lines.map((t, i) => `<text x="${mid}" y="${top - 12 - (lines.length - 1 - i) * 20}" class="${m.reply ? 's' : ''}">${esc(t)}</text>`).join('');
      return `<g${at(walk, k) ? ` data-step="${at(walk, k)}"` : ''}>${text}${edge([[x1, top], [x2, top]], { cls: m.reply ? 'ln dash' : 'ln-acc' })}</g>`;
    }).join('');
    const lifelines = actors.map((_, i) => `<path class="ln dash" d="M${cx(i)} 48V${y - 14}"/>`).join('');
    return scene(spec.label, { x: 0, y: 0, w: W, h: y - 10 }, lifelines + heads + rows);
  });
}
