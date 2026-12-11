// Base components: pure functions that return SVG strings for the engine's classes and motion attributes.
// Text is centered by default (engine CSS), so `x` is the middle of a label.

const CHAR_W = 0.55; // average glyph width in em, the same estimate the build's overlap check uses

export const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/** Estimated width of a label in px (size defaults to the 15px body text). */
export const textWidth = (s, size = 15) => [...String(s)].length * size * CHAR_W;

/**
 * Greedy word wrap by the width estimate: an array of lines no wider than `maxPx` (a single long word keeps its own line).
 * `size` defaults to the 15px body text.
 */
export function wrap(text, maxPx, size = 15) {
  const lines = [];
  let cur = '';
  for (const word of String(text).split(/\s+/).filter(Boolean)) {
    const next = cur ? `${cur} ${word}` : word;
    if (cur && textWidth(next, size) > maxPx) { lines.push(cur); cur = word; }
    else { cur = next; }
  }
  if (cur) { lines.push(cur); }
  return lines;
}

/**
 * Motion attributes shared by every component: step (reveal at step n), lit (dim until step n, `now` at n),
 * focus (dim except at the listed steps), key (identity kept across redraws and screens), anim, delay.
 */
export function motion(o = {}) {
  const list = v => [].concat(v).join(' ');
  return [
    o.step ? ` data-step="${o.step}"` : '',
    o.lit === undefined ? '' : ` data-lit="${o.lit}"`,
    o.focus === undefined ? '' : ` data-focus="${list(o.focus)}"`,
    o.key ? ` data-key="${esc(o.key)}"` : '',
    o.anim ? ` data-anim="${o.anim}"` : '',
    o.delay ? ` data-delay="${o.delay}"` : '',
  ].join('');
}

/** The <svg> wrapper. `box` is {w, h} or a layout `bounds`; `pad` is added on every side. Needs a label for screen readers. */
export function scene(label, box, body, pad = 12) {
  const w = Math.ceil(box.w + pad * 2);
  const h = Math.ceil(box.h + pad * 2);
  const x = Math.floor((box.x ?? 0) - pad);
  const y = Math.floor((box.y ?? 0) - pad);
  return `<svg viewBox="${x} ${y} ${w} ${h}" role="group" aria-label="${esc(label)}">${body}</svg>`;
}

/** A text label. `text` may be an array: one line each, `lh` apart (default 20). opts: cls, step, anim, delay. */
export function label(x, y, text, o = {}) {
  const lines = Array.isArray(text) ? text : [text];
  const lh = o.lh ?? 20;
  const body = lines.map((t, i) => `<text x="${x}" y="${y + i * lh}"${o.cls ? ` class="${o.cls}"` : ''}>${esc(t)}</text>`).join('');
  return o.step || o.anim ? `<g${motion(o)}>${body}</g>` : body;
}

/** A symbol from the engine sheet (`i-<name>`), `size` px, `color` is a CSS variable name (ink, acc, ok, warn, bad). */
export const icon = (name, x, y, size = 32, color = 'ink') => `<use href="#i-${name}" x="${x}" y="${y}" width="${size}" height="${size}" color="var(--${color})"/>`;

/**
 * A box with a centered label. `r` is a layout rect {x, y, w, h}.
 * opts: text (string or lines), sub (small second line), icon (symbol name, drawn above the text), iconColor,
 * cls (box class: box, soft, card-fill), textCls, step, anim, delay, id, round.
 */
export function node(r, o = {}) {
  const lines = o.text === undefined ? [] : Array.isArray(o.text) ? o.text : [o.text];
  const size = o.icon ? Math.min(32, Math.max(18, r.h * 0.4)) : 0;
  const gap = o.icon ? 6 : 0;
  const block = size + gap + lines.length * 20 + (o.sub ? 18 : 0);
  let y = r.y + (r.h - block) / 2;
  let inner = '';
  if (o.icon) {
    inner += icon(o.icon, r.x + r.w / 2 - size / 2, y, size, o.iconColor ?? 'ink');
    y += size + gap;
  }
  lines.forEach((t, i) => { inner += `<text x="${r.x + r.w / 2}" y="${y + 15 + i * 20}" class="${o.textCls ?? 'b'}">${esc(t)}</text>`; });
  if (o.sub) { inner += `<text x="${r.x + r.w / 2}" y="${y + lines.length * 20 + 14}" class="s">${esc(o.sub)}</text>`; }
  const id = o.id ? ` id="${o.id}"` : '';
  return `<g${id}${motion(o)}><rect x="${r.x}" y="${r.y}" width="${r.w}" height="${r.h}" rx="${o.round ?? 12}" class="${o.cls ?? 'box'}"/>${inner}</g>`;
}

/** A node width that fits its longest line: `fitWidth(['Gateway'], 24)`. */
export function fitWidth(text, pad = 28, size = 15) {
  const lines = Array.isArray(text) ? text : [text];
  return Math.ceil(Math.max(...lines.map(t => textWidth(t, size))) + pad);
}

function arrowHead(p, q, size) {
  const a = Math.atan2(q[1] - p[1], q[0] - p[0]);
  const pt = (d, off) => [q[0] - Math.cos(a) * d + Math.cos(a + Math.PI / 2) * off, q[1] - Math.sin(a) * d + Math.sin(a + Math.PI / 2) * off];
  const [b, c] = [pt(size, size / 2.2), pt(size, -size / 2.2)];
  return `M${q[0]} ${q[1]}L${b[0].toFixed(1)} ${b[1].toFixed(1)}L${c[0].toFixed(1)} ${c[1].toFixed(1)}z`;
}

/**
 * A line through `pts` ([[x, y], ...], e.g. from connect().pts or dagre's `points`), with an arrowhead at the end.
 * opts: cls (ln, ln-acc, ln-ok, ln-bad, dash, flow), arrow (default true), draw (data-draw, ms), id (for data-travel),
 * round (corner radius of bends), step, anim, delay.
 */
export function edge(pts, o = {}) {
  const r = o.round ?? 0;
  let d = `M${pts[0][0]} ${pts[0][1]}`;
  for (let i = 1; i < pts.length; i++) {
    const [x, y] = pts[i];
    if (r && i < pts.length - 1) {
      const [px, py] = pts[i - 1];
      const [nx, ny] = pts[i + 1];
      const k = (ax, ay, bx, by) => { const l = Math.hypot(bx - ax, by - ay) || 1; return Math.min(r, l / 2) / l; };
      const k1 = k(x, y, px, py);
      const k2 = k(x, y, nx, ny);
      d += `L${(x + (px - x) * k1).toFixed(1)} ${(y + (py - y) * k1).toFixed(1)}Q${x} ${y} ${(x + (nx - x) * k2).toFixed(1)} ${(y + (ny - y) * k2).toFixed(1)}`;
    }
    else { d += `L${x} ${y}`; }
  }
  const cls = o.cls ?? 'ln';
  const tone = /acc|ok|bad|warn/.exec(cls)?.[0];
  const head = o.arrow === false || pts.length < 2 ? '' : `<path d="${arrowHead(pts.at(-2), pts.at(-1), o.head ?? 9)}"${tone ? ` class="fill-${tone}"` : ' fill="currentColor"'}/>`;
  const line = `<path${o.id ? ` id="${o.id}"` : ''} class="${cls}"${o.draw ? ` data-draw data-ms="${o.ms ?? 500}"` : ''} fill="none" d="${d}"/>`;
  return `<g${motion(o)}>${line}${head}</g>`;
}

/** Wraps children in one group that reveals together: opts step, anim, delay, aria (label). */
export function group(children, o = {}) {
  const inner = Array.isArray(children) ? children.join('') : children;
  return `<g${motion(o)}${o.aria ? ` aria-label="${esc(o.aria)}"` : ''}>${inner}</g>`;
}

/** A speech-style note: soft box with text, and an optional tail pointing at `tail` ([x, y]). */
export function callout(r, text, o = {}) {
  const lines = Array.isArray(text) ? text : [text];
  const y0 = r.y + (r.h - lines.length * 20) / 2 + 15;
  // The tail leaves the top edge when its tip is above the box, else the bottom edge. Its base is centered under the tip.
  const above = o.tail && o.tail[1] < r.y;
  const baseY = above ? r.y : r.y + r.h;
  const baseX = o.tail ? Math.min(Math.max(o.tail[0], r.x + 20), r.x + r.w - 20) : 0;
  const tail = o.tail ? `<path d="M${baseX - 8} ${baseY}L${o.tail[0]} ${o.tail[1]}L${baseX + 8} ${baseY}z" class="soft"/>` : '';
  const body = lines.map((t, i) => `<text x="${r.x + r.w / 2}" y="${y0 + i * 20}" class="${o.textCls ?? ''}">${esc(t)}</text>`).join('');
  return `<g${motion(o)}>${tail}<rect x="${r.x}" y="${r.y}" width="${r.w}" height="${r.h}" rx="10" class="${o.cls ?? 'soft'}"/>${body}</g>`;
}

/** A pill label centered on (x, y). opts: cls (soft, fill-acc, fill-ok, box), textCls, step, anim, delay. */
export function chip(x, y, text, o = {}) {
  const w = Math.ceil(textWidth(text) + 24);
  return `<g${motion(o)}><rect x="${x - w / 2}" y="${y - 14}" width="${w}" height="28" rx="14" class="${o.cls ?? 'soft'}"/><text x="${x}" y="${y + 5}" class="${o.textCls ?? 's'}">${esc(text)}</text></g>`;
}
