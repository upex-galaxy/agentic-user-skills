// `archDiff`: one architecture, before and after a change. The input of `architecture` plus a status per node and link.
// s.archDiff({ zones: [{ id: 'api', title: 'API', nodes: ['orders', { id: 'queue', text: 'Queue', status: 'new' }] }],
//   links: [['orders', 'queue', 'publishes'], { from: 'orders', to: 'mail', label: 'SMTP', status: 'removed' }], switchAt: 5 })
// Both states share ONE layout, so a node that stays never moves. The scene shows "before" (new parts absent), then at
// `switchAt` removed parts are struck and faded, new ones appear and changed ones light up, each with a text tag.
import { clamp, ease, hash, lerp, prog } from '../math.js';
import { changeWords, STATUS_COLOR, statusOf } from './change.js';
import { blockRect, boxOf, drawFit, fitIn, inflate } from './diagram-kit.js';
import { drawPath, placeRouteLabels, routeLinks } from './route.js';

const STUB = 24;

function normalizeZones(list) {
  if (!list?.length) { throw new Error('archDiff needs zones'); }
  const seen = new Set();
  return list.map((z, i) => {
    if (!z?.id) { throw new Error(`archDiff zone ${i} needs an id`); }
    const nodes = (z.nodes ?? []).map((raw) => {
      const n = typeof raw === 'string' ? { id: raw } : raw;
      if (!n.id) { throw new Error(`archDiff zone "${z.id}": every node needs an id`); }
      if (seen.has(n.id)) { throw new Error(`archDiff: node "${n.id}" is listed twice`); }
      seen.add(n.id);
      const status = statusOf(n.status, `archDiff node "${n.id}"`);
      if (n.was !== undefined && status !== 'changed') { throw new Error(`archDiff node "${n.id}": "was" needs status "changed"`); }
      return { ...n, text: n.text ?? n.id, status, zone: z.id };
    });
    if (!nodes.length) { throw new Error(`archDiff zone "${z.id}" has no nodes`); }
    // A zone appears or goes with its nodes when all of them do.
    const shared = ['new', 'removed'].find(st => nodes.every(n => n.status === st));
    return { ...z, nodes, status: shared ?? null };
  });
}

function normalizeLinks(list, nodes) {
  return (list ?? []).map((raw, i) => {
    const l = Array.isArray(raw) ? { from: raw[0], to: raw[1], label: raw[2] } : raw;
    for (const end of [l.from, l.to]) {
      if (!nodes[end]) { throw new Error(`archDiff link ${i}: unknown node "${end}"`); }
    }
    if (l.from === l.to) { throw new Error(`archDiff link ${i}: a link needs two different nodes`); }
    const ends = [nodes[l.from].status, nodes[l.to].status];
    if (ends.includes('new') && ends.includes('removed')) { throw new Error(`archDiff link ${i}: it joins a new node and a removed one, so it exists in neither state`); }
    const implied = ends.find(st => st === 'new' || st === 'removed') ?? null;
    const own = l.status === undefined ? implied : statusOf(l.status, `archDiff link ${i}`);
    if (implied && own !== implied) { throw new Error(`archDiff link ${i}: it touches a ${implied} node, so its status is "${implied}"`); }
    if (l.was !== undefined && own !== 'changed') { throw new Error(`archDiff link ${i}: "was" needs status "changed"`); }
    return { ...l, status: own };
  });
}

/** What a link label says in each state. `stack` puts the tag on its own line (the narrow gap between columns). */
function linkTexts(l, words, stack) {
  const before = l.status === 'new' ? '' : (l.was ?? l.label ?? '');
  const after = l.status ? [words[l.status], l.label].filter(Boolean).join(stack ? '\n' : ' · ') : (l.label ?? '');
  return { before, after };
}

function chipFits(s, texts, px) {
  const fit = text => (text ? fitIn(s, text, { x: 0, y: 0, w: 380, h: px * 3 }, { px, pad: 0 }) : null);
  const before = fit(texts.before);
  const after = fit(texts.after);
  const both = [before, after].filter(Boolean);
  if (!both.length) { return null; }
  return { before, after, size: { w: Math.ceil(Math.max(...both.map(f => f.width)) + 28), h: Math.ceil(Math.max(...both.map(f => f.lines.length * f.lineH)) + 12) } };
}

/**
 * The union layout of both states. `chips` is one { w, h } or null per link: the gaps between nodes and between zones
 * grow to hold the labels that sit there. Returns { zones, nodes, titles } (titles: { rect } of each zone title).
 */
export function archDiffLayout({ zones, links, chips, area, layout = 'layers', titleW = 0, nodeW, minNode = 80 }) {
  const where = Object.fromEntries(zones.flatMap((z, zi) => z.nodes.map((n, ni) => [n.id, { zi, ni }])));
  const chipH = Math.max(0, ...chips.map(c => c?.h ?? 0));
  const out = { zones: {}, nodes: {}, titles: {} };
  const n = zones.length;
  /** Widest label between two neighbors of the same zone, and between two neighbor zones. */
  const labelled = links.map((l, i) => ({ a: where[l.from], b: where[l.to], c: chips[i] })).filter(x => x.c);
  const beside = Math.max(0, ...labelled.filter(x => x.a.zi === x.b.zi && Math.abs(x.a.ni - x.b.ni) === 1).map(x => x.c.w));
  if (layout === 'columns') {
    const across = Math.max(0, ...labelled.filter(x => x.a.zi !== x.b.zi).map(x => x.c.w));
    const gap = n > 1 ? clamp(across + STUB * 2 + 16, 110, Math.max(110, (area.w - 300 * n) / (n - 1))) : 0;
    const zw = Math.min(460, (area.w - gap * (n - 1)) / n);
    const titleH = zones.some(z => z.title) ? 56 : 16;
    const x0 = area.x + (area.w - zw * n - gap * (n - 1)) / 2;
    const most = Math.max(...zones.map(z => z.nodes.length));
    // The gap holds a label that sits between two neighbors, but never at the cost of the room a node needs.
    const low = Math.max(0, ...labelled.filter(x => x.a.zi === x.b.zi && Math.abs(x.a.ni - x.b.ni) === 1).map(x => x.c.h));
    const room = most > 1 ? (area.h - titleH - 36 - minNode * most) / (most - 1) : Infinity;
    const ng = Math.max(48, Math.min(Math.max(low + 26, 64), room));
    const nh = Math.min(124, (area.h - titleH - 36 - ng * (most - 1)) / most);
    const zh = Math.min(area.h, titleH + nh * most + ng * (most - 1) + 110);
    const y0 = area.y + (area.h - zh) / 2;
    zones.forEach((z, i) => {
      const zr = { x: x0 + i * (zw + gap), y: y0, w: zw, h: zh };
      out.zones[z.id] = zr;
      out.titles[z.id] = { x: zr.x + 18, y: zr.y + 8, w: zr.w - 36, h: titleH - 12 };
      const k = z.nodes.length;
      const space = zh - titleH - 12;
      const step = k > 1 ? Math.min(nh + ng * 1.6, (space - 24 - nh) / (k - 1)) : 0;
      const top = zr.y + titleH + (space - nh - step * (k - 1)) / 2;
      const nw = Math.min(nodeW ?? 340, zr.w - 68);
      z.nodes.forEach((nd, j) => { out.nodes[nd.id] = { x: zr.x + (zr.w - nw) / 2, y: top + j * step, w: nw, h: nh }; });
    });
    return out;
  }
  const vg = Math.max(chipH + 24, 72);
  const zh = Math.min(200, (area.h - vg * (n - 1)) / n);
  const spread = n > 1 ? Math.min(vg + 70, (area.h - zh * n) / (n - 1)) : 0;
  const y0 = area.y + (area.h - zh * n - spread * (n - 1)) / 2;
  const pad = clamp(zh * 0.08, 7, 20);
  const nh = Math.min(126, zh - pad * 2);
  const most = Math.max(...zones.map(z => z.nodes.length));
  const side = 52;
  const ng = Math.max(96, beside + STUB * 2 + 12);
  const inner = area.w - titleW - side * 2;
  const nw = Math.min(nodeW ?? 360, (inner - ng * (most - 1)) / most);
  zones.forEach((z, i) => {
    const zr = { x: area.x, y: y0 + i * (zh + spread), w: area.w, h: zh };
    out.zones[z.id] = zr;
    out.titles[z.id] = { x: zr.x + 18, y: zr.y + 8, w: Math.max(0, titleW - 24), h: zr.h - 16 };
    const k = z.nodes.length;
    const gap = k > 1 ? Math.min(ng * 1.9, (inner - nw * k) / (k - 1)) : 0;
    const left = zr.x + titleW + side + (inner - nw * k - gap * (k - 1)) / 2;
    z.nodes.forEach((nd, j) => { out.nodes[nd.id] = { x: left + j * (nw + gap), y: zr.y + (zr.h - nh) / 2, w: nw, h: nh }; });
  });
  return out;
}

const railsOf = rects => rects.flatMap(r => [
  { horiz: true, c: r.y, a: r.x, b: r.x + r.w },
  { horiz: true, c: r.y + r.h, a: r.x, b: r.x + r.w },
  { horiz: false, c: r.x, a: r.y, b: r.y + r.h },
  { horiz: false, c: r.x + r.w, a: r.y, b: r.y + r.h },
]);

function zoneItem(s, { z, rect, titleRect, fit, align, color, shown }) {
  return {
    kind: 'group',
    id: z.id,
    z: -1,
    rect,
    contains: z.nodes.map(n => n.id),
    texts: () => (z.title ? [z.title] : []),
    draw(api, t) {
      const { p, gone } = shown(t);
      if (p <= 0) { return; }
      const a = p * (1 - gone * 0.45);
      api.style.shape(api, rect, { kind: 'round', p, stroke: z.status === 'new' ? 'good' : gone > 0.5 ? 'bad' : color, fill: null, lw: 2.5, dash: [14, 10], alpha: a, still: true, seed: hash(z.id) });
      if (fit) { drawFit(api, fit, titleRect, { align, role: 'display', color, alpha: a }); }
    },
    qa: (_api, t) => ({ rect, alpha: shown(t).p, container: true, contains: z.nodes.map(n => n.id), texts: fit ? [{ text: z.title, rect: blockRect(fit, titleRect, align), overflow: fit.overflow, px: fit.px }] : [] }),
  };
}

function nodeItem(s, { n, rect, words, tagPx, at, appear, changeAt, plain }) {
  const d = s.style.defaults;
  const tagH = Math.round(tagPx * 1.28);
  const nodePx = Math.min(d.nodePx * 1.15, Math.max(d.minPx, rect.h * 0.42));
  const full = { x: rect.x + 8, y: rect.y + 6, w: rect.w - 16, h: rect.h - 12 };
  const upper = n.status ? { ...full, y: rect.y + 4, h: rect.h - tagH - 14 } : full;
  const fitName = text => fitIn(s, text, upper, { px: Math.round(nodePx), pad: 2, weight: 700, lineHeight: 1.1 });
  const name = fitName(n.text);
  const was = n.was === undefined ? name : fitName(n.was);
  let tag = null;
  if (n.status) {
    const word = words[n.status];
    const fit = fitIn(s, word, { x: 0, y: 0, w: rect.w - 28, h: tagH }, { px: tagPx, minPx: Math.min(tagPx, d.minPx), pad: 0, weight: 700, lineHeight: 1.1 });
    const w = Math.min(rect.w - 12, fit.width + 26);
    const box = { x: rect.x + (rect.w - w) / 2, y: rect.y + rect.h - tagH - 7, w, h: tagH };
    tag = { word, fit, box };
  }
  const p = t => ease.out(prog(t, appear ?? at, 0.55));
  const q = t => (n.status ? ease.inOut(prog(t, changeAt, 0.8)) : 0);
  /** Where the name sits: centered until the tag needs the lower part of the box. */
  const nameRect = (k) => {
    if (n.status === 'new') { return upper; }
    return { x: upper.x, y: lerp(full.y, upper.y, k), w: upper.w, h: lerp(full.h, upper.h, k) };
  };
  const shownName = k => (n.was !== undefined && k < 0.5 ? { fit: was, text: n.was, alpha: 1 - k * 2 } : { fit: name, text: n.text, alpha: n.was === undefined ? 1 : k * 2 - 1 });
  return {
    kind: 'node',
    id: n.id,
    z: 0,
    rect,
    at: appear ?? at,
    texts: () => [n.text, ...(n.was === undefined ? [] : [n.was]), ...(tag ? [tag.word] : [])],
    draw(api, t) {
      const v = p(t);
      if (v <= 0) { return; }
      const k = n.status === 'new' ? 1 : q(t);
      const color = n.status ? STATUS_COLOR[n.status] : null;
      const gone = n.status === 'removed' ? k : 0;
      const body = v * (1 - gone * 0.4);
      const base = n.color ?? plain;
      const shape = (stroke, o) => api.style.shape(api, rect, { kind: n.shape ?? 'round', p: v, stroke, fill: 'panel', lw: d.lw, seed: hash(n.id), ...o });
      if (n.status !== 'new' && k < 1) { shape(base, { alpha: v }); }
      if (n.status && k > 0) { shape(color, { alpha: body * k, lw: d.lw + 1.5, dash: n.status === 'removed' ? [12, 9] : undefined }); }
      if (n.status === 'changed' || n.status === 'new') {
        // One ring that opens and fades when the change lands.
        const ring = prog(t, (appear ?? changeAt) + 0.35, 0.9);
        if (ring > 0 && ring < 1) { api.style.shape(api, inflate(rect, 4 + 16 * ring), { kind: 'round', p: 1, stroke: color, fill: null, lw: 3, glow: 18, alpha: (1 - ring) * v, seed: hash(n.id) + 3 }); }
      }
      const at2 = nameRect(k);
      const cur = shownName(k);
      drawFit(api, cur.fit, at2, { weight: 700, color: gone > 0.5 ? 'dim' : 'ink', alpha: v * cur.alpha });
      if (gone > 0) {
        const b = blockRect(cur.fit, at2);
        cur.fit.lines.forEach((_, i) => {
          const y = b.y + cur.fit.lineH * (i + 0.52);
          api.style.line(api, [[b.x - 8, y], [b.x + b.w + 8, y]], { p: gone, color: 'bad', lw: 3, alpha: v, still: true, seed: 7 + i });
        });
      }
      const tk = n.status === 'new' ? v : clamp((k - 0.4) / 0.6);
      if (tag && tk > 0) {
        api.style.shape(api, tag.box, { kind: 'pill', p: 1, stroke: color, fill: 'panel', lw: 2.2, alpha: tk * v, still: true, seed: hash(n.id) + 5 });
        drawFit(api, tag.fit, tag.box, { weight: 700, color, alpha: tk * v });
      }
    },
    qa: (_api, t) => {
      const k = n.status === 'new' ? 1 : q(t);
      const cur = shownName(k);
      const texts = [{ text: cur.text, rect: blockRect(cur.fit, nameRect(k)), overflow: cur.fit.overflow, px: cur.fit.px }];
      if (tag && (n.status === 'new' || k > 0.45)) { texts.push({ text: tag.word, rect: blockRect(tag.fit, tag.box), overflow: tag.fit.overflow, px: tag.fit.px }); }
      return { rect, alpha: p(t), texts };
    },
  };
}

function linkItem(s, { id, l, pts, at, changeAt }) {
  const rect = boxOf(pts);
  const lw = s.style.defaults.lw + 0.5;
  const isNew = l.status === 'new';
  const p = t => ease.inOut(prog(t, isNew ? changeAt : at, 0.65));
  const q = t => (l.status && !isNew ? ease.inOut(prog(t, changeAt, 0.8)) : 0);
  return {
    kind: 'edge',
    id,
    z: l.status ? -0.4 : -0.5,
    rect,
    pts,
    texts: () => [],
    draw(api, t) {
      const v = p(t);
      if (v <= 0) { return; }
      const k = isNew ? 1 : q(t);
      const base = { p: v, color: l.color ?? 'ink', lw, head: true, still: true, seed: hash(id) };
      if (!l.status) {
        drawPath(api, pts, { ...base, dash: l.dash ? [10, 8] : undefined });
        return;
      }
      if (k < 1) { drawPath(api, pts, { ...base, alpha: 1 - k }); }
      if (k > 0) {
        const gone = l.status === 'removed';
        drawPath(api, pts, { ...base, color: STATUS_COLOR[l.status], lw: gone ? lw : lw + 1.5, dash: gone ? [10, 10] : undefined, alpha: k * (gone ? 0.7 : 1) });
      }
    },
    qa: (_api, t) => ({ rect, alpha: p(t), texts: [], overlap: true }),
  };
}

function chipOf(s, { id, l, fits, texts, center, at, changeAt, zoneIds }) {
  const { w, h } = fits.size;
  const rect = { x: center[0] - w / 2, y: center[1] - h / 2, w, h };
  const isNew = l.status === 'new';
  const p = t => ease.out(prog(t, isNew ? changeAt + 0.35 : at + 0.35, 0.45));
  const q = t => (isNew ? 1 : ease.inOut(prog(t, changeAt, 0.8)));
  const changes = texts.before !== texts.after;
  const current = (t) => {
    const k = changes || l.status ? q(t) : 0;
    if (!changes) { return { fit: fits.after, text: texts.after, k, alpha: 1 }; }
    if (k < 0.5) { return { fit: fits.before, text: texts.before, k, alpha: 1 - k * 2 }; }
    return { fit: fits.after, text: texts.after, k, alpha: k * 2 - 1 };
  };
  // A link with no label of its own has nothing to show before the switch.
  const visible = (t) => {
    const c = current(t);
    return c.fit ? p(t) * (texts.before ? 1 : c.alpha) : 0;
  };
  /** The pill hugs the words it shows now; the room reserved for it (`rect`) holds both states. */
  const pill = (c) => {
    const pw = c.fit ? Math.min(w, c.fit.width + 28) : w;
    const ph = c.fit ? Math.min(h, c.fit.lines.length * c.fit.lineH + 12) : h;
    return { x: center[0] - pw / 2, y: center[1] - ph / 2, w: pw, h: ph };
  };
  s.reg.add(id, rect);
  return {
    kind: 'label',
    id,
    z: 1.2,
    rect,
    texts: () => [texts.before, texts.after].filter(Boolean),
    draw(api, t) {
      const v = visible(t);
      if (v <= 0) { return; }
      const c = current(t);
      const marked = l.status && c.k >= 0.5;
      const color = marked ? STATUS_COLOR[l.status] : 'dim';
      api.style.shape(api, pill(c), { kind: c.fit.lines.length > 1 ? 'round' : 'pill', p: 1, stroke: color, fill: 'panel', lw: marked ? 2.6 : 1.8, alpha: v, still: true, r: 16, seed: hash(id) });
      drawFit(api, c.fit, rect, { color: 'ink', alpha: v * c.alpha });
    },
    qa: (_api, t) => {
      const c = current(t);
      return { rect: pill(c), alpha: visible(t), texts: c.fit ? [{ text: c.text, rect: blockRect(c.fit, rect), overflow: c.fit.overflow, px: c.fit.px }] : [], overlapWith: zoneIds };
    },
  };
}

/** The "Before / After" switch at the top of the piece. */
function phaseItem(s, { id, area, words, px, at, changeAt }) {
  const fits = [words.before, words.after].map(word => fitIn(s, word, { x: 0, y: 0, w: 420, h: px * 1.4 }, { px, pad: 0, weight: 700, lineHeight: 1.1 }));
  const w = Math.max(...fits.map(f => f.width)) + 48;
  const h = Math.round(px * 1.75);
  const gap = 14;
  const rect = { x: area.x + area.w / 2 - w - gap / 2, y: area.y, w: w * 2 + gap, h };
  const boxes = [0, 1].map(i => ({ x: rect.x + i * (w + gap), y: rect.y, w, h }));
  const p = t => ease.out(prog(t, at, 0.5));
  const q = t => ease.inOut(prog(t, changeAt, 0.5));
  s.reg.add(id, rect);
  return {
    kind: 'label',
    id,
    z: 1,
    rect,
    texts: () => [words.before, words.after],
    draw(api, t) {
      const v = p(t);
      if (v <= 0) { return; }
      const k = q(t);
      boxes.forEach((b, i) => {
        const on = i ? k : 1 - k;
        if (on > 0) { api.style.fill(api, b, { color: 'accent', alpha: 0.2 * on * v, radius: h / 2 }); }
        api.style.shape(api, b, { kind: 'pill', p: v, stroke: on > 0.5 ? 'accent' : 'dim', fill: null, lw: on > 0.5 ? 3.5 : 1.5, alpha: v * (0.55 + 0.45 * on), still: true, seed: hash(id) + i });
        drawFit(api, fits[i], b, { weight: 700, color: on > 0.5 ? 'ink' : 'dim', alpha: v });
      });
    },
    qa: (_api, t) => ({ rect, alpha: p(t), texts: fits.map((f, i) => ({ text: i ? words.after : words.before, rect: blockRect(f, boxes[i]), overflow: f.overflow, px: f.px })) }),
  };
}

/**
 * Architecture before and after one change, on one layout. opts: id, zones [{ id, title, color, nodes: [id |
 * { id, text, was, status, shape, color }] }], links [[from, to, label] | { from, to, label, was, status, color, dash }],
 * layout ('layers' | 'columns'), area, at, zoneStep, nodeStep, linkStep, switchAt, lang,
 * labels { before, after, new, changed, removed }. status: 'new' | 'changed' | 'removed' | 'existing'.
 */
export const archDiff = (s, o) => {
  const pid = o.id ?? s.uid('diff');
  const area = o.area ?? o.rect ?? s.area;
  const layout = o.layout ?? 'layers';
  if (!['layers', 'columns'].includes(layout)) { throw new Error(`archDiff: unknown layout "${layout}" (use layers or columns)`); }
  const zones = normalizeZones(o.zones);
  const nodes = Object.fromEntries(zones.flatMap(z => z.nodes.map(n => [n.id, n])));
  const links = normalizeLinks(o.links, nodes);
  const words = changeWords(s, o, [...zones.map(z => z.title), ...Object.values(nodes).map(n => n.text), ...links.map(l => l.label)]);
  const d = s.style.defaults;
  const chipPx = Math.round(Math.max(d.minPx, d.labelPx * 0.62));
  const tagPx = Math.round(Math.max(d.minPx * 0.9, d.labelPx * 0.54));
  const zoneAt = Object.fromEntries(zones.flatMap((z, zi) => z.nodes.map(n => [n.id, zi])));
  // In columns a label between two zones stacks its tag (the gap is narrow); inside a zone it stays flat (the gap is low).
  const texts = links.map(l => linkTexts(l, words, layout === 'columns' && zoneAt[l.from] !== zoneAt[l.to]));
  const fits = texts.map(x => chipFits(s, x, chipPx));

  const phaseH = Math.round(chipPx * 1.75);
  const body = { x: area.x, y: area.y + phaseH + 16, w: area.w, h: area.h - phaseH - 16 };
  const titlePx = Math.round(d.labelPx * 0.76);
  const titled = zones.filter(z => z.title);
  const titleW = layout === 'layers' && titled.length
    ? Math.ceil(Math.min(300, Math.max(...titled.map(z => fitIn(s, z.title, { x: 0, y: 0, w: 280, h: 120 }, { px: titlePx, font: 'display', pad: 0 }).width))) + 40)
    : 0;
  const minNode = Math.ceil(d.minPx * 1.2 + tagPx * 1.28 + 18);
  const L = archDiffLayout({ zones, links, chips: fits.map(f => f?.size ?? null), area: body, layout, titleW, minNode });

  const align = layout === 'layers' ? 'left' : 'center';
  const titles = zones.map((z) => {
    if (!z.title) { return null; }
    const rect = L.titles[z.id];
    const fit = fitIn(s, z.title, rect, { px: titlePx, font: 'display', pad: 0, lineHeight: 1.1 });
    return { rect, fit, block: blockRect(fit, rect, align) };
  });
  // Across zones a link leaves toward the other zone; inside one zone neighbors face each other.
  const where = Object.fromEntries(zones.flatMap((z, zi) => z.nodes.map((n, ni) => [n.id, { zi, ni }])));
  const [ahead, behind] = layout === 'layers' ? ['bottom', 'top'] : ['right', 'left'];
  const wanted = links.map((l) => {
    const [a, b] = [where[l.from], where[l.to]];
    if (a.zi === b.zi) { return { from: l.from, to: l.to }; }
    return { from: l.from, to: l.to, fromSide: a.zi < b.zi ? ahead : behind, toSide: a.zi < b.zi ? behind : ahead };
  });
  const routes = routeLinks(L.nodes, wanted, {
    obstacles: titles.filter(Boolean).map(x => x.block),
    rails: railsOf(Object.values(L.zones)),
    bounds: body,
    clear: 14,
    stub: STUB,
    portStep: 34,
    lane: 18,
  });
  routes.forEach((r, i) => {
    if (!r) { throw new Error(`archDiff link ${i} (${links[i].from} to ${links[i].to}): no route around the nodes; use fewer nodes per zone, the other layout or a bigger area`); }
  });
  const placed = placeRouteLabels(routes.map(r => r.pts), fits.map(f => f?.size ?? null), {
    blocked: [...Object.values(L.nodes), ...titles.filter(Boolean).map(x => x.block)],
    frames: Object.values(L.zones),
    bounds: body,
    reach: 18,
    half: 12,
  });

  const at0 = o.at ?? 0;
  const zoneStep = o.zoneStep ?? 0.3;
  const nodeStep = o.nodeStep ?? 0.12;
  const linkStep = o.linkStep ?? 0.3;
  const all = zones.flatMap(z => z.nodes);
  const nodesAt = at0 + zoneStep * zones.length + 0.1;
  const linksAt = nodesAt + nodeStep * all.length + 0.3;
  const olds = links.filter(l => l.status !== 'new').length;
  const beforeEnd = linksAt + linkStep * olds + 0.5;
  const switchAt = o.switchAt ?? beforeEnd + 1.5;
  const newNodes = all.filter(n => n.status === 'new');
  const newLinksAt = switchAt + 0.5 + 0.15 * newNodes.length + 0.35;
  const newLinks = links.filter(l => l.status === 'new').length;
  const end = Math.max(switchAt + 1.5, newLinksAt + 0.2 * newLinks + 0.8);

  s.add(phaseItem(s, { id: `${pid}-phase`, area, words, px: chipPx, at: at0, changeAt: switchAt }));
  zones.forEach((z, i) => {
    const rect = s.reg.add(z.id, L.zones[z.id]);
    const shown = t => ({
      p: ease.out(prog(t, z.status === 'new' ? switchAt + 0.3 : at0 + zoneStep * i, 0.6)),
      gone: z.status === 'removed' ? ease.inOut(prog(t, switchAt, 0.8)) : 0,
    });
    s.add(zoneItem(s, { z, rect, titleRect: titles[i]?.rect, fit: titles[i]?.fit, align, color: z.color ?? 'dim', shown }));
  });
  all.forEach((n, i) => {
    const rect = s.reg.add(n.id, L.nodes[n.id]);
    const born = n.status === 'new' ? switchAt + 0.5 + 0.15 * newNodes.indexOf(n) : undefined;
    s.add(nodeItem(s, { n, rect, words, tagPx, at: nodesAt + nodeStep * i, appear: born, changeAt: switchAt + (n.status === 'removed' ? 0 : 0.3), plain: 'dim' }));
  });

  let oldIndex = 0;
  let newIndex = 0;
  const zoneIds = zones.map(z => z.id);
  links.forEach((l, i) => {
    const isNew = l.status === 'new';
    const at = isNew ? 0 : linksAt + linkStep * oldIndex++;
    const changeAt = isNew ? newLinksAt + 0.2 * newIndex++ : switchAt + (l.status === 'removed' ? 0 : 0.3);
    s.add(linkItem(s, { id: `${pid}-link-${i}`, l, pts: routes[i].pts, at, changeAt }));
    if (fits[i]) { s.add(chipOf(s, { id: `${pid}-link-${i}-label`, l, fits: fits[i], texts: texts[i], center: placed.centers[i], at, changeAt, zoneIds })); }
  });

  return {
    kind: 'archDiff',
    id: pid,
    z: -2,
    rect: area,
    zones: L.zones,
    nodes: L.nodes,
    routes: routes.map(r => r.pts),
    switchAt,
    end,
    marks: { before: beforeEnd, switch: switchAt, after: end },
    cues: [{ t: switchAt, kind: 'whoosh', gain: 0.6 }],
    texts: () => [],
    draw() {},
  };
};

export const pieces = { archDiff };
