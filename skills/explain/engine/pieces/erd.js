// `erd`: a data model. Entities with their fields, relations with crow's foot ends, laid out and routed from a description.
// s.erd({ entities: [{ id: 'users', fields: [{ name: 'id', type: 'uuid', key: 'pk' }, { name: 'phone', type: 'text', status: 'new' }] },
//   { id: 'orders', status: 'new', fields: ['id'] }], relations: [{ from: 'users', to: 'orders', cardinality: '1:N', label: 'places' }] })
// Reveal order: entities (their rows one by one), then relations. Entity ids and `<entity>.<field>` are registered.
import { clamp, ease, hash, prog } from '../math.js';
import { measure } from '../text.js';
import { changeWords, STATUS_COLOR, statusOf } from './change.js';
import { boxOf, chipItem, chipSize, inflate } from './diagram-kit.js';
import { crossingCount, drawPath, placeRouteLabels, routeLinks } from './route.js';

const CARDS = { '1:1': ['one', 'one'], '1:N': ['one', 'many'], 'N:1': ['many', 'one'], 'N:M': ['many', 'many'] };
const KEYS = { pk: 'PK', fk: 'FK' };
// The layout tries every split of the entities into columns, which grows exponentially, and a bigger model is unreadable.
const MAX_ENTITIES = 8;

function normalizeEntities(list) {
  if (!list?.length) { throw new Error('erd needs entities'); }
  if (list.length > MAX_ENTITIES) { throw new Error(`erd: ${list.length} entities, a diagram takes ${MAX_ENTITIES} at most; split the diagram into two scenes`); }
  const seen = new Set();
  return list.map((e, i) => {
    if (!e?.id) { throw new Error(`erd entity ${i} needs an id`); }
    if (e.id === '__proto__') { throw new Error(`erd entity ${i}: "__proto__" is a reserved word in JavaScript, use another id`); }
    if (seen.has(e.id)) { throw new Error(`erd: entity "${e.id}" is listed twice`); }
    seen.add(e.id);
    const fields = (e.fields ?? []).map((raw) => {
      const f = typeof raw === 'string' ? { name: raw } : raw;
      if (!f.name) { throw new Error(`erd entity "${e.id}": every field needs a name`); }
      if (f.key && !Object.hasOwn(KEYS, f.key)) { throw new Error(`erd field "${e.id}.${f.name}": unknown key "${f.key}" (use pk or fk)`); }
      return { ...f, type: f.type ?? '', status: statusOf(f.status, `erd field "${e.id}.${f.name}"`) };
    });
    return { ...e, name: e.name ?? e.id, fields, status: statusOf(e.status, `erd entity "${e.id}"`) };
  });
}

function normalizeRelations(list, ids) {
  return (list ?? []).map((raw, i) => {
    const r = Array.isArray(raw) ? { from: raw[0], to: raw[1], cardinality: raw[2], label: raw[3] } : raw;
    for (const end of [r.from, r.to]) {
      if (!ids.has(end)) { throw new Error(`erd relation ${i}: unknown entity "${end}"`); }
    }
    const cardinality = r.cardinality ?? '1:N';
    if (!Object.hasOwn(CARDS, cardinality)) { throw new Error(`erd relation ${i}: unknown cardinality "${cardinality}" (use ${Object.keys(CARDS).join(', ')})`); }
    return { ...r, cardinality, status: statusOf(r.status, `erd relation ${i}`) };
  });
}

/** Text widths measured once at 100 px and scaled, so trying many sizes and arrangements stays cheap. */
function measurer(s) {
  const cache = new Map();
  return (text, px, role, weight) => {
    const key = `${role}|${weight ?? ''}|${text}`;
    let w = cache.get(key);
    if (w === undefined) {
      w = text ? measure(s.ctx, text, s.style.font(role, 100, weight)) : 0;
      cache.set(key, w);
    }
    return (w * px) / 100;
  };
}

/** The columns and size of one entity box at font size `px`. */
function entityMetrics(width, e, px, words) {
  const small = px * 0.72;
  const gap = px * 0.6;
  const padX = px * 0.6;
  const tagW = status => (status ? width(words[status], small, 'body', 700) + small * 0.9 : 0);
  const keyCol = Math.max(0, ...e.fields.map(f => (f.key ? width(KEYS[f.key], small, 'mono', 700) : 0)));
  const nameCol = Math.max(0, ...e.fields.map(f => width(f.name, px, 'body', f.key === 'pk' ? 700 : 500)));
  const typeCol = Math.max(0, ...e.fields.map(f => width(f.type, px * 0.84, 'mono', 500)));
  const tagCol = Math.max(0, ...e.fields.map(f => tagW(f.status)));
  const cols = [keyCol, nameCol, typeCol, tagCol];
  const rowW = cols.reduce((n, c) => n + (c ? c + gap : 0), 0) - gap + padX * 2;
  const titleW = width(e.name, px * 1.08, 'body', 700);
  const headTag = tagW(e.status);
  const headW = titleW + (headTag ? headTag + gap : 0) + padX * 2;
  const rowH = px * 1.4;
  const headH = px * 1.8;
  return {
    px,
    small,
    gap,
    padX,
    keyCol,
    nameCol,
    typeCol,
    tagCol,
    titleW,
    headTag,
    rowH,
    headH,
    w: Math.ceil(Math.max(rowW, headW, px * 7) * 1.02),
    h: Math.ceil(headH + e.fields.length * rowH + (e.fields.length ? px * 0.4 : 0)),
  };
}

function* permutations(list) {
  if (list.length < 2) {
    yield list;
    return;
  }
  for (let i = 0; i < list.length; i++) {
    for (const rest of permutations([...list.slice(0, i), ...list.slice(i + 1)])) { yield [list[i], ...rest]; }
  }
}

function compositions(n, max) {
  if (!n) { return [[]]; }
  return Array.from({ length: Math.min(n, max) }, (_, i) => i + 1).flatMap(k => compositions(n - k, max).map(rest => [k, ...rest]));
}

/**
 * Every way to place the entities in columns (up to three stacked). Above six entities the given order is kept, so the
 * search stays small.
 */
function arrangements(ids) {
  const out = [];
  const parts = compositions(ids.length, 3);
  for (const order of ids.length > 6 ? [ids] : permutations(ids)) {
    for (const sizes of parts) {
      let at = 0;
      out.push(sizes.map(k => order.slice(at, (at += k))));
    }
  }
  return out;
}

const slotsOf = columns => Object.fromEntries(columns.flatMap((col, c) => col.map((id, r) => [id, { c, r }])));

/** How awkward the relations are in an arrangement: neighbors cost nothing, anything that has to go around costs. */
function wireCost(columns, relations) {
  const at = slotsOf(columns);
  return relations.reduce((n, rel) => {
    if (rel.from === rel.to) { return n; }
    const [a, b] = [at[rel.from], at[rel.to]];
    const dc = Math.abs(a.c - b.c);
    if (dc === 1) { return n + Math.abs(a.r - b.r) * 0.15; }
    if (dc === 0) { return n + (Math.abs(a.r - b.r) === 1 ? 0.4 : 2.5); }
    return n + dc;
  }, 0);
}

/** Size of an arrangement at one font size: column widths, the gaps its relation labels need and the outer margins. */
function frameOf(columns, metrics, relations, labels, foot) {
  const at = slotsOf(columns);
  const stubRoom = foot + 8;
  const chipH = Math.max(0, ...labels.map(l => l?.h ?? 0));
  const widths = columns.map(col => Math.max(...col.map(id => metrics[id].w)));
  const hGaps = columns.slice(1).map((_, c) => Math.max(foot * 2 + 44, ...relations.map((rel, i) => {
    const [a, b] = [at[rel.from], at[rel.to]];
    const here = Math.min(a.c, b.c) === c && Math.abs(a.c - b.c) === 1;
    return here && labels[i] ? labels[i].w + stubRoom * 2 + 8 : 0;
  })));
  const vGaps = columns.map((col, c) => col.slice(1).map((_, r) => Math.max(foot * 2 + 40, ...relations.map((rel, i) => {
    const [a, b] = [at[rel.from], at[rel.to]];
    const here = a.c === c && b.c === c && Math.min(a.r, b.r) === r && Math.abs(a.r - b.r) === 1;
    return here && labels[i] ? labels[i].h + stubRoom * 2 : 0;
  }))));
  let mx = 0;
  let my = 0;
  relations.forEach((rel, i) => {
    const [a, b] = [at[rel.from], at[rel.to]];
    const dc = Math.abs(a.c - b.c);
    if (dc >= 2 && columns.slice(Math.min(a.c, b.c) + 1, Math.max(a.c, b.c)).some(col => col.length === 1)) { my = Math.max(my, stubRoom + chipH / 2); }
    if (dc === 0 && (Math.abs(a.r - b.r) > 1 || rel.from === rel.to) && columns.length === 1) { mx = Math.max(mx, stubRoom + (labels[i]?.w ?? 0) + 8); }
  });
  const colH = columns.map((col, c) => col.reduce((n, id) => n + metrics[id].h, 0) + vGaps[c].reduce((n, g) => n + g, 0));
  return { widths, hGaps, vGaps, colH, mx, my, w: widths.reduce((n, v) => n + v, 0) + hGaps.reduce((n, v) => n + v, 0) + mx * 2, h: Math.max(...colH) + my * 2 };
}

/** The entity rects of an arrangement, centered in the area; spare room goes into the gaps. */
function rectsOf(columns, metrics, f, area) {
  const wider = f.hGaps.length ? clamp((area.w - f.w) / f.hGaps.length, 0, 110) : 0;
  const hGaps = f.hGaps.map(g => g + wider);
  const total = f.widths.reduce((n, v) => n + v, 0) + hGaps.reduce((n, v) => n + v, 0);
  let x = area.x + (area.w - total) / 2;
  const rects = {};
  columns.forEach((col, c) => {
    const taller = col.length > 1 ? clamp((area.h - f.my * 2 - f.colH[c]) / (col.length - 1), 0, 70) : 0;
    const height = f.colH[c] + taller * (col.length - 1);
    let y = area.y + (area.h - height) / 2;
    col.forEach((id, r) => {
      const m = metrics[id];
      // A box fills its column, so the relations of one column meet its entities on one straight edge.
      rects[id] = { x: Math.round(x), y: Math.round(y), w: Math.round(f.widths[c]), h: m.h };
      y += m.h + (f.vGaps[c][r] ?? 0) + taller;
    });
    x += f.widths[c] + (hGaps[c] ?? 0);
  });
  return rects;
}

const footOf = px => Math.round(clamp(px * 1.05, 20, 34));

/**
 * Lay out and route a data model: every arrangement in columns is sized, the most readable ones are routed, and the one
 * with the biggest text, the fewest crossings and every label in a free place wins. Returns
 * { px, fits, columns, rects, metrics, routes, labelCenters, labelSizes, chipPx, foot, bounds, crossings, misses }.
 */
export function erdLayout(s, { entities, relations, area, words, maxPx, minPx }) {
  const d = s.style.defaults;
  const hi = Math.round(maxPx ?? Math.min(52, d.labelPx * 1.1));
  const lo = Math.round(minPx ?? Math.max(16, d.minPx - 4));
  const width = measurer(s);
  const sizes = new Map();
  const at = (px) => {
    let v = sizes.get(px);
    if (!v) {
      const chipPx = Math.round(clamp(px * 0.92, d.minPx, d.labelPx * 0.7));
      v = {
        chipPx,
        foot: footOf(px),
        metrics: Object.fromEntries(entities.map(e => [e.id, entityMetrics(width, e, px, words)])),
        labels: relations.map(r => (r.text ? chipSize(s, r.text, { px: chipPx, maxW: 460 }) : null)),
      };
      sizes.set(px, v);
    }
    return v;
  };
  const sized = (columns, px) => {
    const v = at(px);
    return { ...v, px, frame: frameOf(columns, v.metrics, relations, v.labels, v.foot) };
  };
  const fitsIn = c => c.frame.w <= area.w && c.frame.h <= area.h;
  const ids = entities.map(e => e.id);
  const order = Object.fromEntries(ids.map((id, i) => [id, i]));
  const candidates = arrangements(ids).map((columns) => {
    let [a, b] = [lo, hi];
    while (a < b) {
      const mid = Math.ceil((a + b) / 2);
      if (fitsIn(sized(columns, mid))) { a = mid; }
      else { b = mid - 1; }
    }
    const c = sized(columns, a);
    const fits = fitsIn(c);
    const flat = columns.flat();
    const inversions = flat.reduce((n, id, i) => n + flat.slice(i + 1).filter(other => order[other] < order[id]).length, 0);
    const excess = fits ? 0 : Math.max(c.frame.w / area.w, c.frame.h / area.h);
    const fill = Math.min(1, c.frame.w / area.w) * Math.min(1, c.frame.h / area.h);
    const score = (a / hi) * 3 - excess * 10 - wireCost(columns, relations) * 0.22 - inversions * 0.004 + fill * 0.15;
    return { ...c, columns, fits, score };
  }).sort((p, q) => q.score - p.score);

  let best = null;
  for (const c of candidates.slice(0, 8)) {
    const rects = rectsOf(c.columns, c.metrics, c.frame, area);
    const bounds = boxOf([[area.x, area.y], [area.x + area.w, area.y + area.h], ...Object.values(rects).flatMap(r => [[r.x, r.y], [r.x + r.w, r.y + r.h]])]);
    const routes = routeLinks(rects, relations, { bounds, clear: 16, stub: c.foot + 8, portStep: Math.round(c.foot * 1.2) + 8, lane: 18 });
    const paths = routes.map(r => r?.pts ?? null);
    const placed = placeRouteLabels(paths, c.labels, { blocked: Object.values(rects), bounds, reach: c.foot + 2, half: c.foot * 0.55 });
    const crossings = paths.reduce((n, p, i) => n + (p ? paths.slice(i + 1).reduce((m, q) => m + (q ? crossingCount(p, q) : 0), 0) : 0), 0);
    const bends = paths.reduce((n, p) => n + (p ? p.length - 2 : 0), 0);
    const lost = routes.filter(r => !r).length;
    const total = c.score - crossings * 0.35 - bends * 0.012 - placed.misses * 5 - lost * 100;
    if (!best || total > best.total) {
      best = { total, px: c.px, fits: c.fits, columns: c.columns, rects, metrics: c.metrics, routes, labelCenters: placed.centers, labelSizes: c.labels, chipPx: c.chipPx, foot: c.foot, bounds, crossings, misses: placed.misses };
    }
  }
  return best;
}

/** The crow's foot (many) or the double bar (one) at the end `p` of a relation whose line leaves toward `q`. */
function endMarker(api, p, q, kind, foot, o) {
  const d = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1;
  const u = [(q[0] - p[0]) / d, (q[1] - p[1]) / d];
  const n = [-u[1], u[0]];
  const pt = (along, across) => [p[0] + u[0] * along + n[0] * across, p[1] + u[1] * along + n[1] * across];
  const half = foot * 0.5;
  if (kind === 'many') {
    for (const side of [-1, 1]) { api.style.line(api, [pt(foot, 0), pt(1, half * side)], { ...o, seed: o.seed + side }); }
    return;
  }
  for (const along of [foot * 0.45, foot * 0.8]) { api.style.line(api, [pt(along, -half * 0.85), pt(along, half * 0.85)], { ...o, seed: o.seed + Math.round(along) }); }
}

/** A tag word in its pill, right-aligned or left-aligned at `x`, centered on `y`. */
function tagBox(m, word, wide, x, y, width) {
  const w = width(word, m.small, 'body', 700);
  const rect = { x, y: y - m.small * 0.74, w: wide, h: m.small * 1.48 };
  return { word, rect, text: { x: x + (wide - w) / 2, y: y - m.small * 0.6, w, h: m.small * 1.2 } };
}

function entityItem(s, { e, rect, m, at, rowStep, plain, words, fits }) {
  const width = measurer(s);
  const stroke = e.status ? STATUS_COLOR[e.status] : plain;
  const cy = rect.y + m.headH / 2;
  const nameRect = { x: rect.x + m.padX, y: cy - m.px * 0.65, w: m.titleW, h: m.px * 1.3 };
  const headTag = e.status ? tagBox(m, words[e.status], m.headTag, rect.x + rect.w - m.padX - m.headTag, cy, width) : null;
  const rows = e.fields.map((f, i) => {
    const y = rect.y + m.headH + m.rowH * (i + 0.5);
    let x = rect.x + m.padX;
    const keyX = x;
    x += m.keyCol ? m.keyCol + m.gap : 0;
    const nameX = x;
    x += m.nameCol + m.gap;
    const typeX = x;
    const weight = f.key === 'pk' ? 700 : 500;
    const box = (left, text, px, role, w) => ({ x: left, y: y - px * 0.6, w: width(text, px, role, w), h: px * 1.2 });
    return {
      f,
      y,
      weight,
      keyX,
      nameX,
      typeX,
      rowRect: { x: rect.x + 5, y: y - m.rowH / 2 + 2, w: rect.w - 10, h: m.rowH - 4 },
      key: f.key ? { word: KEYS[f.key], box: box(keyX, KEYS[f.key], m.small, 'mono', 700) } : null,
      name: box(nameX, f.name, m.px, 'body', weight),
      type: f.type ? box(typeX, f.type, m.px * 0.84, 'mono', 500) : null,
      tag: f.status ? tagBox(m, words[f.status], m.tagCol, rect.x + rect.w - m.padX - m.tagCol, y, width) : null,
      at: at + 0.35 + i * rowStep,
    };
  });
  const shown = t => ease.out(prog(t, at, 0.55));
  const gone = e.status === 'removed';
  const drawTag = (api, tag, color, alpha) => {
    api.style.shape(api, tag.rect, { kind: 'pill', p: 1, stroke: color, fill: 'panel', lw: 2.2, alpha, still: true, seed: hash(`${e.id}${tag.word}`) });
    api.style.text(api, tag.word, tag.rect.x + tag.rect.w / 2, tag.rect.y + tag.rect.h / 2, { px: m.small, weight: 700, color, align: 'center', alpha });
  };
  return {
    kind: 'entity',
    id: e.id,
    z: 0,
    rect,
    at,
    texts: () => [e.name, ...(headTag ? [headTag.word] : []), ...rows.flatMap(r => [r.key?.word, r.f.name, r.f.type, r.tag?.word].filter(Boolean))],
    draw(api, t) {
      const p = shown(t);
      if (p <= 0) { return; }
      api.style.shape(api, rect, { kind: 'round', p, stroke, fill: 'panel', lw: s.style.defaults.lw + (e.status ? 1 : 0), dash: gone ? [12, 9] : undefined, alpha: p, r: 12, seed: hash(e.id) });
      if (rows.length) { api.style.line(api, [[rect.x + 8, rect.y + m.headH], [rect.x + rect.w - 8, rect.y + m.headH]], { p, color: stroke, lw: 2.5, seed: hash(e.id) + 1 }); }
      api.style.text(api, e.name, nameRect.x, cy, { px: m.px * 1.08, weight: 700, color: gone ? 'dim' : 'ink', alpha: p });
      if (headTag) { drawTag(api, headTag, STATUS_COLOR[e.status], p); }
      if (gone) { api.style.line(api, [[nameRect.x - 4, cy + 1], [nameRect.x + nameRect.w + 4, cy + 1]], { p, color: 'bad', lw: 3, seed: 3 }); }
      for (const r of rows) {
        const k = ease.out(prog(t, r.at, 0.35));
        if (k <= 0) { continue; }
        const dead = gone || r.f.status === 'removed';
        if (r.f.status) { api.style.fill(api, r.rowRect, { color: STATUS_COLOR[r.f.status], alpha: 0.13 * k, radius: 8 }); }
        const text = (str, x, px, o) => api.style.text(api, str, x, r.y, { px, alpha: k, ...o });
        if (r.key) { text(r.key.word, r.keyX, m.small, { role: 'mono', weight: 700, color: r.f.key === 'pk' ? 'accent' : 'accent2' }); }
        text(r.f.name, r.nameX, m.px, { weight: r.weight, color: dead ? 'dim' : 'ink' });
        if (r.type) { text(r.f.type, r.typeX, m.px * 0.84, { role: 'mono', weight: 500, color: 'dim' }); }
        if (r.f.status === 'removed') {
          const end = r.type ? r.type.x + r.type.w : r.name.x + r.name.w;
          api.style.line(api, [[r.nameX - 4, r.y + 1], [end + 4, r.y + 1]], { p: k, color: 'bad', lw: 2, alpha: 0.85, still: true, seed: 5 });
        }
        if (r.tag) { drawTag(api, r.tag, STATUS_COLOR[r.f.status], k); }
      }
    },
    qa: (_api, t) => {
      const p = shown(t);
      const texts = [{ text: e.name, rect: nameRect, overflow: !fits, px: m.px }];
      if (headTag) { texts.push({ text: headTag.word, rect: headTag.text, px: m.small }); }
      for (const r of rows) {
        if (prog(t, r.at, 0.35) <= 0.1) { continue; }
        if (r.key) { texts.push({ text: r.key.word, rect: r.key.box, px: m.small }); }
        texts.push({ text: r.f.name, rect: r.name, px: m.px });
        if (r.type) { texts.push({ text: r.f.type, rect: r.type, px: m.px * 0.84 }); }
        if (r.tag) { texts.push({ text: r.tag.word, rect: r.tag.text, px: m.small }); }
      }
      return { rect, alpha: p, container: true, texts, parts: rows.map(r => ({ id: r.f.name, rect: r.rowRect })) };
    },
    rows,
  };
}

function relationItem(s, { id, rel, pts, foot, at }) {
  const rect = boxOf(pts);
  const [from, to] = CARDS[rel.cardinality];
  const color = rel.color ?? (rel.status ? STATUS_COLOR[rel.status] : 'ink');
  const lw = s.style.defaults.lw + (rel.status ? 1 : 0);
  const gone = rel.status === 'removed';
  const k = t => ease.inOut(prog(t, at, 0.7));
  return {
    kind: 'edge',
    id,
    z: -0.5,
    rect,
    pts,
    texts: () => [],
    draw(api, t) {
      const p = k(t);
      if (p <= 0) { return; }
      const o = { color, lw, head: false, alpha: gone ? 0.75 : 1, still: true };
      drawPath(api, pts, { ...o, p, dash: gone ? [12, 9] : undefined, seed: hash(id) });
      endMarker(api, pts[0], pts[1], from, foot, { ...o, alpha: o.alpha * clamp(p * 4), seed: hash(id) + 11 });
      if (p > 0.9) { endMarker(api, pts[pts.length - 1], pts[pts.length - 2], to, foot, { ...o, alpha: o.alpha * clamp((p - 0.9) * 10), seed: hash(id) + 31 }); }
    },
    qa: (_api, t) => ({ rect, alpha: k(t), texts: [], overlap: true }),
  };
}

/** An outline, a marked row or a redrawn relation that lights up from `at` until `until`. */
function highlightItem(s, { id, h, target }) {
  const at = h.at ?? 0;
  const color = h.color ?? 'accent';
  const k = t => ease.out(prog(t, at, 0.4)) * (h.until === undefined ? 1 : 1 - ease.in(prog(t, h.until, 0.35)));
  return {
    kind: 'fx',
    id,
    z: target.path ? -0.4 : 1.1,
    at,
    end: at + 0.4,
    texts: () => [],
    draw(api, t) {
      const a = k(t);
      if (a <= 0) { return; }
      if (target.path) { drawPath(api, target.path, { color, lw: s.style.defaults.lw + 4, head: false, alpha: a, seed: hash(id) }); }
      else if (target.row) {
        api.style.fill(api, target.row, { color, alpha: 0.2 * a, radius: 8 });
        api.style.shape(api, target.row, { kind: 'round', p: 1, stroke: color, fill: null, lw: 3, alpha: a, r: 8, seed: hash(id) });
      }
      else { api.style.shape(api, inflate(target.box, 8), { kind: 'round', p: 1, stroke: color, fill: null, lw: s.style.defaults.lw + 2, glow: 22, alpha: a, r: 16, seed: hash(id) }); }
    },
  };
}

/**
 * Data model. opts: id, entities [{ id, name, status, fields: [name | { name, type, key: 'pk' | 'fk', status }] }],
 * relations [{ from, to, cardinality: '1:1' | '1:N' | 'N:1' | 'N:M', label, status, color } | [from, to, cardinality, label]],
 * highlights [{ target: entity | 'entity.field' | relation index, at, until, color }], area, at, step, relStep, px,
 * lang, labels { new, changed, removed }. status: 'new' | 'changed' | 'removed' | 'existing'.
 */
export const erd = (s, o) => {
  const pid = o.id ?? s.uid('erd');
  const area = o.area ?? o.rect ?? s.area;
  const entities = normalizeEntities(o.entities);
  const rels = normalizeRelations(o.relations, new Set(entities.map(e => e.id)));
  const words = changeWords(s, o, [...entities.map(e => e.name), ...rels.map(r => r.label)]);
  const relations = rels.map(r => ({ ...r, text: [r.status ? words[r.status] : null, r.label].filter(Boolean).join(' · ') }));
  const L = erdLayout(s, { entities, relations, area, words, maxPx: o.px, minPx: o.px === undefined ? undefined : Math.min(o.px, Math.max(16, s.style.defaults.minPx - 4)) });
  L.routes.forEach((r, i) => {
    if (!r) { throw new Error(`erd relation ${i} (${relations[i].from} to ${relations[i].to}): no route around the entities; use fewer entities or relations, or a bigger area`); }
  });

  const at0 = o.at ?? 0;
  const step = o.step ?? 0.45;
  const rowStep = o.rowStep ?? 0.07;
  const maxRows = Math.max(0, ...entities.map(e => e.fields.length));
  const relAt = at0 + step * entities.length + rowStep * maxRows + 0.35;
  const relStep = o.relStep ?? 0.5;
  const changed = entities.some(e => e.status || e.fields.some(f => f.status)) || relations.some(r => r.status);
  const fields = {};
  entities.forEach((e, i) => {
    const rect = s.reg.add(e.id, L.rects[e.id]);
    const item = entityItem(s, { e, rect, m: L.metrics[e.id], at: at0 + step * i, rowStep, plain: e.color ?? (changed ? 'dim' : 'accent'), words, fits: L.fits });
    for (const r of item.rows) { fields[`${e.id}.${r.f.name}`] = s.reg.add(`${e.id}.${r.f.name}`, r.rowRect); }
    s.add(item);
  });

  relations.forEach((rel, i) => {
    const at = relAt + relStep * i;
    s.add(relationItem(s, { id: `${pid}-rel-${i}`, rel, pts: L.routes[i].pts, foot: L.foot, at }));
    if (rel.text) {
      s.add(chipItem(s, { id: `${pid}-rel-${i}-label`, text: rel.text, center: L.labelCenters[i], px: L.chipPx, maxW: 460, at: at + 0.45, color: rel.color ?? (rel.status ? STATUS_COLOR[rel.status] : 'dim'), bounds: L.bounds }));
    }
  });

  let end = relAt + relStep * relations.length + 0.5;
  (o.highlights ?? []).forEach((h, i) => {
    let target;
    if (typeof h.target === 'number') { target = L.routes[h.target] ? { path: L.routes[h.target].pts } : null; }
    else if (Object.hasOwn(fields, h.target)) { target = { row: fields[h.target] }; }
    else if (Object.hasOwn(L.rects, h.target)) { target = { box: L.rects[h.target] }; }
    if (!target) { throw new Error(`erd highlight ${i}: unknown target "${h.target}" (an entity id, entity.field or a relation index)`); }
    s.add(highlightItem(s, { id: `${pid}-hl-${i}`, h, target }));
    end = Math.max(end, (h.at ?? 0) + 0.4);
  });

  return { kind: 'erd', id: pid, z: -2, rect: area, entities: L.rects, fields, routes: L.routes.map(r => r.pts), columns: L.columns, px: L.px, crossings: L.crossings, end, texts: () => [], draw() {} };
};

export const pieces = { erd };
