// `sequence`: actors as lifeline heads across the top, messages as arrows that draw in order, with optional fragments
// (alt, loop, opt) and notes.
// s.sequence({ actors: ['Cliente', 'API', { id: 'db', text: 'Base de datos' }],
//   messages: [{ from: 'Cliente', to: 'API', text: 'POST /login' }, { from: 'API', to: 'Cliente', text: '200 OK', kind: 'return' }],
//   fragments: [{ kind: 'loop', label: 'cada reintento', from: 0, to: 1 }], notes: [{ over: 'API', after: 0, text: 'Valida la clave' }],
//   activation: true, at: 0.3, step: 0.9 })
// Message kinds: 'sync' (solid, accent), 'async' (dashed, accent2), 'return' (dashed, dim). Layout comes from the area.
import { fillRect, size, textW } from '../kit.js';
import { clamp, ease, hash, prog } from '../math.js';
import { node } from './base.js';
import { blockRect, boxOf, drawFit, fitIn, lineItem } from './diagram-kit.js';

const KINDS = {
  sync: { color: 'accent', dash: null },
  async: { color: 'accent2', dash: [16, 10] },
  return: { color: 'dim', dash: [10, 9] },
};
const FRAGMENTS = ['alt', 'loop', 'opt'];
/** A message to oneself carries its text beside the loop, so its row has a fixed height instead of a shared one. */
const SELF_ROW = 68;
const SELF_Y = 22;
const CLOSE = 16;
/** Space above an else divider, so it does not read as one more dashed arrow. */
const DIVIDER = 10;

/** Pure layout: where every head, lifeline and message row sits. Exported for tests. */
export function sequenceLayout({ actors, messages, area, headH = 90 }) {
  const n = actors.length;
  const cw = area.w / n;
  const headW = Math.min(300, cw - 40);
  const xs = actors.map((_, i) => area.x + cw * (i + 0.5));
  const heads = actors.map((a, i) => ({ id: a.id, x: xs[i], rect: { x: xs[i] - headW / 2, y: area.y, w: headW, h: headH } }));
  const top = area.y + headH + 46;
  const bottom = area.y + area.h - 16;
  const rowH = Math.min(120, (bottom - top) / Math.max(1, messages.length));
  const ys = messages.map((_, i) => top + rowH * (i + 0.5));
  return { cw, headW, xs, heads, ys, rowH, top, bottom };
}

const within = (outer, inner) => outer.from <= inner.from && inner.to <= outer.to;

function normalizeFragments(list, count) {
  const out = (list ?? []).map((raw, k) => {
    const what = `sequence fragment ${k}`;
    if (!FRAGMENTS.includes(raw.kind)) { throw new Error(`${what}: unknown kind "${raw.kind}" (use ${FRAGMENTS.join(', ')})`); }
    if (!raw.label) { throw new Error(`${what}: a ${raw.kind} needs a label (its condition)`); }
    const { from, to } = raw;
    if (!Number.isInteger(from) || !Number.isInteger(to) || from < 0 || to < from || to >= count) { throw new Error(`${what}: from and to are message numbers from 0 to ${count - 1}, in order (got ${from} to ${to})`); }
    const others = [].concat(raw.else ?? []);
    if (others.length && raw.kind !== 'alt') { throw new Error(`${what}: only an alt has else branches`); }
    others.forEach((e, i) => {
      if (!e.label || !Number.isInteger(e.from) || e.from <= (i ? others[i - 1].from : from) || e.from > to) { throw new Error(`${what}: each else needs a label and a from after the branch before it, up to ${to}`); }
    });
    return { ...raw, k, else: others };
  });
  for (const a of out) {
    for (const b of out) {
      if (a.k >= b.k) { continue; }
      if (a.to < b.from || b.to < a.from) { continue; }
      if (!within(a, b) && !within(b, a)) { throw new Error(`sequence fragments ${a.k} and ${b.k} cross: one must sit inside the other or after it`); }
    }
  }
  // Outer before inner; with the same range, the one listed first is outer.
  out.sort((a, b) => a.from - b.from || b.to - a.to || a.k - b.k);
  out.forEach((f, i) => {
    const parents = out.slice(0, i).filter(p => within(p, f));
    f.depth = parents.length;
    for (const p of parents) {
      if (p.else.some(e => e.from > f.from && e.from <= f.to)) { throw new Error(`sequence fragment ${f.k}: it crosses an else branch of fragment ${p.k}`); }
    }
  });
  return out;
}

function normalizeNotes(list, index, count) {
  return (list ?? []).map((raw, k) => {
    const what = `sequence note ${k}`;
    const over = [].concat(raw.over ?? []);
    if (!over.length || over.length > 2) { throw new Error(`${what}: over is one actor or a pair of actors`); }
    for (const a of over) { if (!(a in index)) { throw new Error(`${what}: unknown actor "${a}"`); } }
    if (!raw.text) { throw new Error(`${what}: a note needs text`); }
    if ((raw.after === undefined) === (raw.before === undefined)) { throw new Error(`${what}: place it with after or before (a message number)`); }
    const m = raw.after ?? raw.before;
    if (!Number.isInteger(m) || m < (raw.after === undefined ? 0 : -1) || m >= count) { throw new Error(`${what}: no message ${m} (0 to ${count - 1}; after: -1 puts it above the first one)`); }
    return { ...raw, k, over: over.map(a => index[a]).sort((a, b) => a - b) };
  });
}

/** The rows of a sequence with fragments or notes, top to bottom. */
function rowsOf(messages, fragments, notes) {
  const rows = notes.filter(n => n.after === -1).map(note => ({ type: 'note', note }));
  messages.forEach((m, i) => {
    for (const f of fragments) { f.else.forEach((e) => { if (e.from === i) { rows.push({ type: 'else', f, e }); } }); }
    for (const f of fragments) { if (f.from === i) { rows.push({ type: 'open', f }); } }
    for (const note of notes) { if (note.before === i) { rows.push({ type: 'note', note }); } }
    rows.push({ type: 'msg', i, self: m.from === m.to });
    for (const note of notes) { if (note.after === i) { rows.push({ type: 'note', note }); } }
    for (const f of [...fragments].reverse()) { if (f.to === i) { rows.push({ type: 'close', f }); } }
  });
  return rows;
}

/**
 * Stack the rows under the heads: fragment headers and notes take their own height, the message rows share the rest.
 * Sets `top` on every row and returns { ys, rowH }. Throws when the messages no longer have room for their labels.
 */
function stackRows(s, rows, L, area, headH, tagH) {
  const top = area.y + headH + 22;
  const shares = r => r.type === 'msg' && !r.self;
  const count = rows.filter(shares).length;
  const fixed = r => (r.type === 'open' ? tagH + 10 : r.type === 'else' ? tagH + DIVIDER + 4 : r.type === 'close' ? CLOSE : r.type === 'note' ? r.note.rect.h + 14 : r.self ? SELF_ROW : 0);
  const taken = rows.reduce((n, r) => n + fixed(r), 0);
  const rowH = Math.min(120, (area.y + area.h - 4 - top - taken) / Math.max(1, count));
  const need = Math.max(52, Math.ceil(s.style.defaults.minPx * 1.2) + 20);
  if (rowH < need) { throw new Error(`sequence does not fit: ${count} messages with these fragments and notes leave ${Math.floor(rowH)} px per message and ${need} are needed; split it into two scenes`); }
  const ys = [];
  let y = top;
  for (const r of rows) {
    r.top = y;
    if (r.type === 'msg') { ys[r.i] = y + (r.self ? SELF_Y : rowH - 12); }
    y += fixed(r) + (shares(r) ? rowH : 0);
  }
  return { ys, rowH };
}

/** An opaque patch of the frame's own colors, so lifelines pass behind the text. */
function plate(api, rect, alpha) {
  fillRect(api, rect, 'bg', alpha, 8);
  fillRect(api, rect, 'panel', alpha, 8);
}

/**
 * A message text on its plate. The id keeps the whole room between the lifelines; QA sees the plate, whose padding
 * shrinks to nothing in a crowded diagram so it does not paint over the arrow of the message before: `ceil` is that
 * arrow and `room` the height of a row.
 */
function messageText(s, { id, text, rect, at, color, ceil, room }) {
  const d = s.style.defaults;
  const fit = fitIn(s, text, rect, { px: Math.round(d.labelPx * 0.72), pad: 0 });
  const block = blockRect(fit, rect);
  const air = clamp(Math.min(block.y - ceil, (room - block.h) / 2), 0, 2);
  const back = { x: block.x - 10, y: block.y - air, w: block.w + 20, h: block.h + air * 2 };
  const k = t => ease.out(prog(t, at, 0.4));
  s.reg.add(id, rect);
  return {
    kind: 'label',
    id,
    z: 1,
    rect,
    texts: () => [text],
    draw(api, t) {
      const a = k(t);
      if (a <= 0) { return; }
      plate(api, back, a);
      drawFit(api, fit, rect, { color, alpha: a });
    },
    qa: (_api, t) => ({ rect: back, alpha: k(t), texts: [{ text, rect: block, overflow: fit.overflow, px: fit.px }] }),
  };
}

/** Fit a note and give it its width and height; `y` comes later, from the row it lands on. */
function sizeNote(s, note, L, area) {
  const px = Math.max(s.style.defaults.minPx, Math.round(s.style.defaults.labelPx * 0.66));
  const pair = note.over.length === 2 && note.over[0] !== note.over[1];
  const span = pair ? L.xs[note.over[1]] - L.xs[note.over[0]] + L.cw * 0.7 : Math.min(L.cw - 24, 520);
  const fit = fitIn(s, note.text, { x: 0, y: 0, w: span - 36, h: px * 2.5 }, { px, pad: 0 });
  const w = pair ? span : fit.width + 36;
  const mid = (L.xs[note.over[0]] + L.xs[note.over.at(-1)]) / 2;
  note.fit = fit;
  note.rect = { x: clamp(mid - w / 2, area.x, area.x + area.w - w), y: 0, w, h: Math.ceil(fit.lines.length * fit.lineH + 14) };
}

function noteItem(s, { id, note, at }) {
  const { rect, fit } = note;
  const inner = { x: rect.x + 18, y: rect.y + 7, w: rect.w - 36, h: rect.h - 14 };
  const k = t => ease.out(prog(t, at, 0.45));
  s.reg.add(id, rect);
  return {
    kind: 'note',
    id,
    z: 0.8,
    rect,
    texts: () => [note.text],
    draw(api, t) {
      const a = k(t);
      if (a <= 0) { return; }
      plate(api, rect, a);
      api.style.shape(api, rect, { kind: 'rect', p: 1, stroke: note.color ?? 'warn', fill: null, lw: 2.5, alpha: a, still: true, seed: hash(id) });
      drawFit(api, fit, inner, { color: 'ink', alpha: a });
    },
    qa: (_api, t) => ({ rect, alpha: k(t), texts: [{ text: note.text, rect: blockRect(fit, inner), overflow: fit.overflow, px: fit.px }] }),
  };
}

/**
 * Where the loop and the text of a message to oneself go: to the right of the lifeline, narrower near the edge of the
 * area, and to the left when less than 160 px would be left. `inset` keeps room for the frames around it.
 */
function selfSide(L, x, area, inset) {
  const wide = Math.min(360, L.cw - 100);
  const right = area.x + area.w - x - 84 - inset;
  return right >= Math.min(160, wide) ? { dir: 1, w: Math.min(wide, right) } : { dir: -1, w: wide };
}

/** The frame of every fragment, inner ones first so each outer frame can enclose them. Sets `rect`, `tag` and `heads`. */
function frameFragments(s, { fragments, rows, messages, index, L, area, px, tagH, selfInset }) {
  for (const f of [...fragments].reverse()) {
    const start = rows.findIndex(r => r.type === 'open' && r.f === f);
    const stop = rows.findIndex(r => r.type === 'close' && r.f === f);
    const inside = rows.slice(start + 1, stop);
    const edge = Math.max(24, L.cw / 2 - 14 - f.depth * 18);
    let lo = Infinity;
    let hi = -Infinity;
    for (const r of inside) {
      if (r.type === 'msg') {
        const m = messages[r.i];
        const [a, b] = [L.xs[index[m.from]], L.xs[index[m.to]]];
        const own = m.from === m.to ? selfSide(L, a, area, selfInset) : null;
        lo = Math.min(lo, own?.dir < 0 ? a - 84 - own.w - 12 : Math.min(a, b) - edge);
        hi = Math.max(hi, own?.dir > 0 ? a + 84 + own.w + 12 : Math.max(a, b) + edge);
      }
      else if (r.type === 'note') {
        lo = Math.min(lo, r.note.rect.x - 14);
        hi = Math.max(hi, r.note.rect.x + r.note.rect.w + 14);
      }
      else if (r.type === 'open') {
        lo = Math.min(lo, r.f.rect.x - 16);
        hi = Math.max(hi, r.f.rect.x + r.f.rect.w + 16);
      }
    }
    const limit = { lo: area.x + f.depth * 16, hi: area.x + area.w - f.depth * 16 };
    lo = Math.max(lo, limit.lo);
    const tagW = textW(s, f.kind, px, 'body', 700) + px * 1.4;
    // A condition longer than its branch widens the frame, as far as the area allows.
    const conditions = [{ text: `[${f.label}]`, from: tagW + 14, row: rows[start] }, ...rows.slice(start + 1, stop).filter(r => r.type === 'else' && r.f === f).map(r => ({ text: `[${r.e.label}]`, from: 14, row: r, e: r.e }))];
    const need = Math.max(...conditions.map(c => c.from + textW(s, c.text, px, 'body', 600) + 24));
    hi = Math.min(Math.max(hi, lo + need), limit.hi);
    lo = Math.max(limit.lo, Math.min(lo, hi - need));
    f.rect = { x: lo, y: rows[start].top + 2, w: hi - lo, h: rows[stop].top + CLOSE - 6 - rows[start].top };
    f.tag = { x: lo, y: f.rect.y, w: tagW, h: tagH };
    f.heads = conditions.map((c) => {
      const room = { x: lo + c.from, y: c.row.top + (c.e ? DIVIDER + 2 : 2), w: hi - lo - c.from - 10, h: tagH };
      const fit = fitIn(s, c.text, room, { px, pad: 0, weight: 600 });
      return { text: c.text, room, fit, block: blockRect(fit, room, 'left'), line: c.e ? c.row.top + DIVIDER : null };
    });
  }
}

function fragmentItem(s, { id, f, px, times }) {
  const k = t => ease.out(prog(t, times[0], 0.45));
  const shown = (t, i) => ease.out(prog(t, times[i], 0.45));
  const kindFit = fitIn(s, f.kind, f.tag, { px, pad: 0, weight: 700 });
  s.reg.add(id, f.rect);
  return {
    kind: 'fragment',
    id,
    z: -0.1 + f.depth * 0.01,
    rect: f.rect,
    texts: () => [f.kind, ...f.heads.map(h => h.text)],
    draw(api, t) {
      const a = k(t);
      if (a <= 0) { return; }
      api.style.shape(api, f.rect, { kind: 'rect', p: 1, stroke: 'dim', fill: null, lw: 2.5, alpha: a, still: true, seed: hash(id) });
      plate(api, f.tag, a);
      api.style.shape(api, f.tag, { kind: 'rect', p: 1, stroke: 'dim', fill: null, lw: 2.5, alpha: a, still: true, seed: hash(id) + 1 });
      drawFit(api, kindFit, f.tag, { weight: 700, color: 'ink', alpha: a });
      f.heads.forEach((h, i) => {
        const v = shown(t, i);
        if (v <= 0) { return; }
        if (h.line !== null) { api.style.line(api, [[f.rect.x, h.line], [f.rect.x + f.rect.w, h.line]], { color: 'dim', lw: 2.5, dash: [24, 12], alpha: v, glow: 0, seed: hash(id) + i }); }
        plate(api, { x: h.block.x - 8, y: h.block.y - 1, w: h.block.w + 16, h: h.block.h + 2 }, v);
        drawFit(api, h.fit, h.room, { align: 'left', weight: 600, color: 'ink', alpha: v });
      });
    },
    qa: (_api, t) => ({
      rect: f.rect,
      alpha: k(t),
      container: true,
      texts: [
        { text: f.kind, rect: blockRect(kindFit, f.tag), overflow: kindFit.overflow, px: kindFit.px },
        ...f.heads.filter((_, i) => shown(t, i) > 0.1).map(h => ({ text: h.text, rect: h.block, overflow: h.fit.overflow, px: h.fit.px })),
      ],
    }),
  };
}

/**
 * opts: id, area, actors, messages [{ from, to, text, kind, color }], fragments [{ kind: 'alt' | 'loop' | 'opt', label,
 * from, to, else: [{ from, label }] }], notes [{ over: actor | [actor, actor], text, after | before, color, at }],
 * activation, activations, at, step (0.9), msgDur (0.6), times.
 */
export const sequence = (s, o) => {
  const pid = o.id ?? s.uid('seq');
  const area = o.area ?? s.area;
  const actors = (o.actors ?? []).map(a => (typeof a === 'string' ? { id: a, text: a } : { text: a.id, ...a }));
  if (actors.length < 2) { throw new Error('sequence needs at least two actors'); }
  const index = Object.fromEntries(actors.map((a, i) => [a.id, i]));
  const messages = (o.messages ?? []).map((m, i) => {
    for (const end of [m.from, m.to]) { if (!(end in index)) { throw new Error(`sequence message ${i}: unknown actor "${end}" (actors: ${actors.map(a => a.id).join(', ')})`); } }
    return { kind: 'sync', ...m };
  });
  const fragments = normalizeFragments(o.fragments, messages.length);
  const notes = normalizeNotes(o.notes, index, messages.length);
  const headH = 90;
  const L = sequenceLayout({ actors, messages, area, headH });
  const fragPx = Math.max(s.style.defaults.minPx, size(s, 'label', 0.6));
  const tagH = Math.round(fragPx * 1.45);
  // With fragments or notes the rows are stacked one by one; without them every message keeps the same share.
  const blocks = fragments.length > 0 || notes.length > 0;
  const selfInset = fragments.length ? 14 + 16 * Math.max(...fragments.map(f => f.depth)) : 0;
  let rows = [];
  if (blocks) {
    for (const note of notes) { sizeNote(s, note, L, area); }
    rows = rowsOf(messages, fragments, notes);
    Object.assign(L, stackRows(s, rows, L, area, headH, tagH), { bottom: area.y + area.h - 4 });
    for (const r of rows) { if (r.type === 'note') { r.note.rect.y = r.top + 4; } }
    frameFragments(s, { fragments, rows, messages, index, L, area, px: fragPx, tagH, selfInset });
  }

  const at0 = o.at ?? 0;
  const step = o.step ?? 0.9;
  const dur = o.msgDur ?? 0.6;
  const headEnd = at0 + 0.25 * (actors.length - 1) + 0.6;
  const tone = i => ['accent', 'accent2', 'good', 'warn'][i % 4];
  // A note takes its own beat: the messages after it wait.
  const noteStep = step * 0.8;
  const waits = i => notes.filter(n => (n.after !== undefined ? n.after < i : n.before <= i)).length * noteStep;
  const msgAt = i => o.times?.[i] ?? headEnd + 0.2 + i * step + waits(i);
  const noteAt = n => n.at ?? (n.after === -1 ? headEnd + 0.1 : n.after !== undefined ? msgAt(n.after) + dur + 0.1 : Math.max(headEnd, msgAt(n.before) - noteStep));
  const handle = { heads: {}, messages: [], fragments: [], notes: [], end: headEnd };

  actors.forEach((a, i) => {
    const at = at0 + 0.25 * i;
    s.add(node(s, { id: a.id, text: a.text, rect: L.heads[i].rect, at, color: a.color ?? tone(i), font: 'display', px: Math.round(s.style.defaults.nodePx * 0.8) }));
    s.add(lineItem(s, { id: `${pid}-life-${a.id}`, pts: [[L.xs[i], L.heads[i].rect.y + L.heads[i].rect.h], [L.xs[i], L.bottom]], at: at + 0.4, dur: 0.9, color: 'dim', head: false, dash: [8, 12], alpha: 0.6, z: -0.8 }));
    handle.heads[a.id] = L.heads[i].rect;
  });

  // Activation bars: from a sync/async arrival until the next return that leaves the same actor (or one row later).
  const bars = [];
  if (o.activation) {
    messages.forEach((m, i) => {
      if (m.kind === 'return' || m.from === m.to) { return; }
      const j = messages.findIndex((r, k) => k > i && r.kind === 'return' && r.from === m.to);
      bars.push({ actor: m.to, from: i, to: j < 0 ? i : j, extra: j < 0 ? Math.min(L.rowH * 0.6, L.bottom - L.ys[i] - 8) : 0 });
    });
    for (const b of o.activations ?? []) { bars.push({ extra: 0, ...b }); }
  }
  const barW = 22;
  bars.forEach((b, k) => {
    const x = L.xs[index[b.actor]];
    const y0 = L.ys[b.from] - 4;
    const y1 = L.ys[b.to] + 4 + (b.extra ?? 0);
    const rect = { x: x - barW / 2, y: y0, w: barW, h: y1 - y0 };
    const at = msgAt(b.from) + dur * 0.5;
    const bdur = Math.max(0.4, msgAt(b.to) - at + dur * 0.5);
    const grow = t => ease.inOut(prog(t, at, bdur));
    s.add({
      kind: 'edge',
      id: `${pid}-act-${k}`,
      z: -0.2,
      rect,
      texts: () => [],
      draw(api, t) {
        const p = grow(t);
        if (p > 0) { api.style.shape(api, { ...rect, h: rect.h * p }, { kind: 'rect', p: 1, stroke: tone(index[b.actor]), fill: 'panel', lw: 2.5, seed: hash(`${pid}-act-${k}`) }); }
      },
      qa: (_api, t) => ({ rect, alpha: grow(t), texts: [], overlap: true }),
    });
  });

  [...fragments].sort((a, b) => a.k - b.k).forEach((f) => {
    const times = [f.from, ...f.else.map(e => e.from)].map(i => Math.max(headEnd, msgAt(i) - 0.3));
    s.add(fragmentItem(s, { id: `${pid}-frag${f.k}`, f, px: fragPx, times }));
    handle.fragments[f.k] = { id: `${pid}-frag${f.k}`, rect: f.rect, at: times[0] };
  });
  for (const note of notes) {
    const at = noteAt(note);
    s.add(noteItem(s, { id: `${pid}-note${note.k}`, note, at }));
    handle.notes[note.k] = { id: `${pid}-note${note.k}`, rect: note.rect, at };
    handle.end = Math.max(handle.end, at + 0.45);
  }

  messages.forEach((m, i) => {
    const kind = KINDS[m.kind];
    if (!kind) { throw new Error(`sequence message ${i}: unknown kind "${m.kind}" (use ${Object.keys(KINDS).join(', ')})`); }
    const id = `${pid}-m${i}`;
    const y = L.ys[i];
    const x0 = L.xs[index[m.from]];
    const x1 = L.xs[index[m.to]];
    const self = m.from === m.to;
    const at = msgAt(i);
    // Arrows stop at the activation bar edge when there is one, so heads do not hide behind it.
    const inset = o.activation ? barW / 2 : 0;
    const dir = x1 >= x0 ? 1 : -1;
    const own = self ? selfSide(L, x0, area, selfInset) : null;
    const pts = self
      ? [[x0 + own.dir * inset, y - 4], [x0 + own.dir * 70, y - 4], [x0 + own.dir * 70, y + 30], [x0 + own.dir * inset, y + 30]]
      : [[x0 + dir * inset, y], [x1 - dir * inset, y]];
    s.add(lineItem(s, { id, pts, at, dur, color: m.color ?? kind.color, dash: kind.dash, z: 0.2 }));
    if (m.text) {
      const lh = !blocks ? clamp(L.rowH * 0.5, 40, 64) : self ? 52 : Math.min(64, L.rowH - 18);
      const lw = self ? own.w : Math.abs(x1 - x0) - 44;
      const rect = self
        ? { x: own.dir > 0 ? x0 + 84 : x0 - 84 - lw, y: y - lh / 2 + 12, w: lw, h: lh }
        : { x: Math.min(x0, x1) + 22, y: y - lh - 6, w: lw, h: lh };
      // Return texts stay at full contrast: the dashed gray arrow already says they are replies.
      const before = messages[i - 1];
      const ceil = before && !self ? L.ys[i - 1] + (before.from === before.to ? 34 : 4) : -Infinity;
      s.add(messageText(s, { id: `${id}-text`, text: m.text, rect, at: at + 0.15, color: 'ink', ceil, room: L.rowH }));
    }
    handle.messages.push({ id, y, at, box: boxOf(pts) });
    handle.end = Math.max(handle.end, at + dur);
  });
  return { kind: 'sequence', id: pid, z: -2, rect: area, handle, ...handle, texts: () => [], draw() {} };
};

export const pieces = { sequence };
