// Mockup kit: pieces of a real interface (a browser window, tabs, buttons, check rows, a diff, a terminal, a request card)
// drawn as SVG, so a screen can imitate the tool the reader will actually use and show what happens under it.
// All text carries class `mk` (14px, the build does not count it as page copy) and is clipped to its box, so nothing
// overflows. Colours are the look's tokens. Coordinates are absolute; every piece returns an SVG string.
import { esc, motion, textWidth } from './base.js';

const SIZE = 14;
const LINE = 'var(--line)';

/** Text cut with an ellipsis so it never leaves a box `maxPx` wide. */
export function clip(text, maxPx, size = SIZE) {
  const s = String(text);
  if (textWidth(s, size) <= maxPx) { return s; }
  const chars = [...s];
  while (chars.length > 1 && textWidth(`${chars.join('')}…`, size) > maxPx) { chars.pop(); }
  return `${chars.join('')}…`;
}

/** Text for the mockup: left-aligned by default; 'mid' centers it on x, 'end' right-aligns it. */
const t = (x, y, text, cls = '', maxPx) => {
  const words = cls.split(/\s+/).filter(Boolean);
  const align = words.includes('mid') ? '' : words.includes('end') ? ' end' : ' start';
  const rest = words.filter(w => w !== 'mid' && w !== 'end').join(' ');
  return `<text x="${x}" y="${y}" class="mk${align}${rest ? ` ${rest}` : ''}">${esc(maxPx ? clip(text, maxPx) : text)}</text>`;
};

/** Wraps parts in a group that the quiz can point at (`data-hit`), with an invisible rect so the whole area is clickable. */
export function uiHit(id, r, children = '', o = {}) {
  return `<g data-hit="${esc(id)}"${motion(o)}><rect x="${r.x}" y="${r.y}" width="${r.w}" height="${r.h}" rx="${o.round ?? 6}" fill="transparent"/>${children}</g>`;
}

/** A blank for a `fill` quiz question: shows `text` once filled, a dashed hole before. `data-slot` is the slot id. */
export function uiSlot(r, id, o = {}) {
  const filled = o.text !== undefined;
  const state = o.mark === undefined ? '' : o.mark ? ' stroke="var(--ok)"' : ' stroke="var(--bad)"';
  return `<g data-slot="${esc(id)}"><rect x="${r.x}" y="${r.y}" width="${r.w}" height="${r.h}" rx="8" fill="${filled ? 'var(--soft)' : 'transparent'}" stroke="${filled ? 'var(--acc)' : 'var(--mute)'}" stroke-width="2"${filled ? '' : ' stroke-dasharray="5 5"'}${state}/>${t(r.x + r.w / 2, r.y + r.h / 2 + 5, filled ? o.text : (o.hint ?? '?'), filled ? 'b mid' : 's mid', r.w - 12)}</g>`;
}

/**
 * The frame of a window. kind: 'browser' (dots and an address bar), 'app' (a title bar) or 'terminal' (dark body).
 * Returns the frame; place content with `uiBody(r, o)` (the usable area) and pass it as `children`.
 */
export function uiWindow(r, o = {}, children = '') {
  const kind = o.kind ?? 'browser';
  const bar = kind === 'browser' ? 38 : 30;
  const dark = kind === 'terminal';
  const dots = [0, 1, 2].map(i => `<circle cx="${r.x + 16 + i * 16}" cy="${r.y + bar / 2}" r="5" fill="${['var(--bad)', 'var(--warn)', 'var(--ok)'][i]}" opacity=".85"/>`).join('');
  const urlX = r.x + 72;
  const addr = kind === 'browser'
    ? `<rect x="${urlX}" y="${r.y + 7}" width="${r.w - 72 - 14}" height="24" rx="12" fill="var(--bg)" stroke="${LINE}"/>${t(urlX + 14, r.y + 24, o.url ?? '', 's mono', r.w - 72 - 40)}`
    : `<text x="${r.x + 72}" y="${r.y + bar / 2 + 5}" class="mk start" style="fill:${dark ? '#8b949e' : 'var(--mute)'}">${esc(clip(o.title ?? '', r.w - 90))}</text>`;
  return `<g${motion(o)}><rect x="${r.x}" y="${r.y}" width="${r.w}" height="${r.h}" rx="12" fill="${dark ? '#0d1117' : 'var(--card)'}" stroke="${LINE}" stroke-width="1.5"/><path d="M${r.x} ${r.y + bar}H${r.x + r.w}" stroke="${LINE}"/>${dots}${addr}${children}</g>`;
}

/** The area inside a window, below its title bar, with a padding. */
export function uiBody(r, o = {}) {
  const bar = (o.kind ?? 'browser') === 'browser' ? 38 : 30;
  const pad = o.pad ?? 14;
  return { x: r.x + pad, y: r.y + bar + pad, w: r.w - pad * 2, h: r.h - bar - pad * 2 };
}

/** Horizontal tabs with an underline on the active one. items: [{ text, count, active }]. Height 34. */
export function uiTabs(x, y, w, items, o = {}) {
  let cx = x;
  const parts = items.map((it) => {
    const label = it.count === undefined ? it.text : `${it.text} ${it.count}`;
    const tw = Math.ceil(textWidth(label, SIZE)) + 24;
    const out = `${t(cx + tw / 2, y + 21, label, it.active ? 'b mid' : 's mid')}${it.active ? `<path d="M${cx + 4} ${y + 32}H${cx + tw - 4}" stroke="var(--acc)" stroke-width="3" stroke-linecap="round"/>` : ''}`;
    cx += tw;
    return out;
  }).join('');
  return `<g${motion(o)}>${parts}<path d="M${x} ${y + 33}H${x + w}" stroke="${LINE}"/></g>`;
}

const KIND = {
  pri: { fill: 'var(--acc)', text: 'on-acc', stroke: 'var(--acc)' },
  ok: { fill: 'var(--ok)', text: 'on-acc', stroke: 'var(--ok)' },
  danger: { fill: 'var(--card)', text: 'bad', stroke: 'var(--bad)' },
  plain: { fill: 'var(--card)', text: '', stroke: 'var(--mute)' },
};

/** A button, 30 high. kind: pri | ok | danger | plain. `hit` makes it a quiz target; `data-do` makes it a control (`action`). */
export function uiButton(x, y, text, o = {}) {
  const k = KIND[o.kind ?? 'plain'];
  const w = o.w ?? Math.ceil(textWidth(text, SIZE)) + 28;
  const body = `<rect x="${x}" y="${y}" width="${w}" height="30" rx="7" fill="${k.fill}" stroke="${k.stroke}" stroke-width="1.5"/>${t(x + w / 2, y + 20, text, `b mid ${k.text}`.trim(), w - 12)}`;
  const inner = o.action ? `<g data-do="${esc(o.action)}"${o.value === undefined ? '' : ` data-value="${esc(o.value)}"`} aria-label="${esc(o.aria ?? text)}">${body}</g>` : body;
  return o.hit ? uiHit(o.hit, { x, y, w, h: 30 }, inner, o) : `<g${motion(o)}>${inner}</g>`;
}

const BADGE = { ok: ['var(--ok)', 'on-acc'], warn: ['var(--warn)', 'on-acc'], bad: ['var(--bad)', 'on-acc'], acc: ['var(--acc)', 'on-acc'], mute: ['var(--soft)', ''] };

/** A status pill, 24 high; `w` is estimated from the text. kind: ok | warn | bad | acc | mute. */
export function uiBadge(x, y, text, o = {}) {
  const [fill, cls] = BADGE[o.kind ?? 'mute'];
  const w = Math.ceil(textWidth(text, SIZE)) + 22;
  return `<g${motion(o)}><rect x="${x}" y="${y}" width="${w}" height="24" rx="12" fill="${fill}"/>${t(x + w / 2, y + 17, text, `b mid ${cls}`.trim())}</g>`;
}

/** A round status mark centered on (cx, cy): pass, fail, wait. */
export function uiStatus(cx, cy, state, o = {}) {
  const tone = { pass: 'var(--ok)', fail: 'var(--bad)', wait: 'var(--warn)' }[state] ?? 'var(--mute)';
  const mark = state === 'pass'
    ? `<path d="M${cx - 4} ${cy}l3 3.5 6-7" fill="none" stroke="var(--on-acc)" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>`
    : state === 'fail'
      ? `<path d="M${cx - 3.5} ${cy - 3.5}l7 7m0-7l-7 7" fill="none" stroke="var(--on-acc)" stroke-width="2.2" stroke-linecap="round"/>`
      : `<circle cx="${cx}" cy="${cy}" r="3" fill="var(--on-acc)"/>`;
  return `<g${motion(o)}><circle cx="${cx}" cy="${cy}" r="9" fill="${tone}"/>${mark}</g>`;
}

/** A list row 36 high with an optional status mark, a main text, a quiet text and a right-aligned text. */
export function uiRow(x, y, w, o = {}) {
  const left = o.status ? 30 : 8;
  const right = o.right ? Math.ceil(textWidth(o.right, SIZE)) + 12 : 0;
  const main = t(x + left, y + 23, o.text ?? '', o.mono ? 'mono' : '', w - left - right - (o.sub ? Math.min(160, w * 0.35) : 8));
  const sub = o.sub ? t(x + left + Math.min(textWidth(o.text ?? '', SIZE), w - left - right - Math.min(160, w * 0.35)) + 12, y + 23, o.sub, 's', Math.min(160, w * 0.35) - 12) : '';
  return `<g${motion(o)}>${o.status ? uiStatus(x + 14, y + 18, o.status) : ''}${main}${sub}${o.right ? t(x + w - 6, y + 23, o.right, 's end') : ''}<path d="M${x} ${y + 36}H${x + w}" stroke="${LINE}"/></g>`;
}

/** A code block or diff: lines starting with "+" are additions, "-" removals. 22 per line. */
export function uiCode(x, y, w, lines, o = {}) {
  const h = lines.length * 22 + 14;
  const rows = lines.map((raw, i) => {
    const sign = raw[0];
    const tone = sign === '+' ? 'var(--ok)' : sign === '-' ? 'var(--bad)' : '';
    const bg = tone ? `<rect x="${x + 1}" y="${y + 7 + i * 22}" width="${w - 2}" height="22" fill="${tone}" opacity=".16"/>` : '';
    return `${bg}${t(x + 12, y + 23 + i * 22, String(o.from === undefined ? i + 1 : o.from + i), 's mono')}${t(x + 52, y + 23 + i * 22, raw, `mono${tone ? (sign === '+' ? ' ok' : ' bad') : ''}`, w - 64)}`;
  }).join('');
  return `<g${motion(o)}><rect x="${x}" y="${y}" width="${w}" height="${h}" rx="8" fill="var(--bg)" stroke="${LINE}"/>${rows}</g>`;
}

/** A terminal: lines that start with "$ " are commands (accent), others output. Includes its own window frame. */
export function uiTerminal(r, lines, o = {}) {
  const body = uiBody(r, { kind: 'terminal', pad: 14 });
  const rows = lines.map((raw, i) => {
    const cmd = raw.startsWith('$ ');
    return `<text x="${body.x}" y="${body.y + 14 + i * 22}" class="mk mono start" style="fill:${cmd ? '#7ee787' : '#c9d1d9'}">${esc(clip(raw, body.w, 13))}</text>`;
  }).join('');
  return uiWindow(r, { ...o, kind: 'terminal', title: o.title ?? 'terminal' }, rows);
}

/** A request card for the "under the hood" side. o: method, title (short, beside the method), status, lines (the first is usually the path). Height 56 + 22 per line. */
export function uiApiCall(x, y, w, o = {}) {
  const lines = o.lines ?? [];
  const h = 56 + lines.length * 22;
  const method = uiBadge(x + 12, y + 10, o.method ?? 'POST', { kind: o.method === 'GET' ? 'acc' : 'warn' });
  const mw = Math.ceil(textWidth(o.method ?? 'POST', SIZE)) + 22;
  const rows = lines.map((l, i) => t(x + 14, y + 66 + i * 22, l, 'mono', w - 28)).join('');
  return `<g${motion(o)}><rect x="${x}" y="${y}" width="${w}" height="${h}" rx="10" fill="var(--card)" stroke="${o.accent ? 'var(--acc)' : LINE}" stroke-width="${o.accent ? 2 : 1.5}"/>${method}${t(x + 12 + mw + 10, y + 27, o.title ?? '', 's', w - mw - 40)}<path d="M${x} ${y + 44}H${x + w}" stroke="${LINE}"/>${rows}</g>`;
}

/** The height `uiApiCall` and `uiCard` take for n lines, to stack them without measuring. */
export const apiCallHeight = n => 56 + n * 22;
export const cardHeight = n => 46 + n * 22;

/** A mouse pointer that travels along `pts` ([[x, y], ...]) and rests on the last point. opts: id (unique), ms, step. */
export function uiCursor(pts, o = {}) {
  const id = o.id ?? 'cursor-path';
  const d = pts.map(([px, py], i) => `${i ? 'L' : 'M'}${px} ${py}`).join('');
  return `<path id="${id}" d="${d}" fill="none" stroke="none"/><g data-travel="${id}" data-ms="${o.ms ?? 1100}"${o.delay ? ` data-delay="${o.delay}"` : ''}${o.step ? ` data-step="${o.step}"` : ''} transform="translate(${pts[0][0]} ${pts[0][1]})" pointer-events="none"><path d="M0 0L0 19L5 14.5L9 22L12 20.6L8 13L15 12.6Z" fill="var(--ink)" stroke="var(--bg)" stroke-width="1.4" stroke-linejoin="round"/></g>`;
}

/** A click ripple at (x, y): a ring that pops when its step arrives. */
export function uiClick(x, y, o = {}) {
  return `<g${motion({ ...o, anim: o.anim ?? 'zoom' })} pointer-events="none"><circle cx="${x}" cy="${y}" r="15" fill="none" stroke="var(--acc)" stroke-width="3"/><circle cx="${x}" cy="${y}" r="5" fill="var(--acc)"/></g>`;
}

/** A small titled card for the hood side (an object, a queue, a record): a heading and mono lines. */
export function uiCard(r, o = {}) {
  const lines = o.lines ?? [];
  return `<g${motion(o)}><rect x="${r.x}" y="${r.y}" width="${r.w}" height="${r.h}" rx="10" fill="var(--card)" stroke="${o.accent ? 'var(--acc)' : LINE}" stroke-width="${o.accent ? 2 : 1.5}"/>${t(r.x + 14, r.y + 24, o.title ?? '', 'b', r.w - 28)}<path d="M${r.x} ${r.y + 36}H${r.x + r.w}" stroke="${LINE}"/>${lines.map((l, i) => t(r.x + 14, r.y + 58 + i * 22, l, 'mono', r.w - 28)).join('')}</g>`;
}
