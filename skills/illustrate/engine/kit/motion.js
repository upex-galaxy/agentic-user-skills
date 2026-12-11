// Motion pieces: fragments to place inside a `scene`. The markup is always the END state of the motion (what a reader with
// reduced motion sees); the runtime animates toward it. Pair them with the engine attributes of references/page-js.md.
import { edge, esc, icon, motion, textWidth } from './base.js';

const join = c => (Array.isArray(c) ? c.join('') : c);

/**
 * A packet that travels along a route: `pts` is an edge route ([[x, y], ...]) and `id` names its path (unique in the
 * drawing). opts: id (required), label (short text on the packet), ms, delay, loop, ease ('in-out', 'out', 'linear'),
 * step (the packet waits until that step), track (false hides the dashed route).
 */
export function token(pts, o = {}) {
  if (!o.id) { throw new Error('token needs an id: it names the path the packet travels'); }
  const w = o.label ? Math.ceil(textWidth(o.label, 13) + 18) : 14;
  const h = o.label ? 24 : 14;
  const label = o.label ? `<text x="0" y="5" class="b on-acc" font-size="13">${esc(o.label)}</text>` : '';
  const attrs = [` data-travel="${o.id}"`, ` data-ms="${o.ms ?? 1400}"`, o.delay ? ` data-delay="${o.delay}"` : '', o.loop ? ' data-loop' : '', o.ease ? ` data-ease="${o.ease}"` : '', o.step ? ` data-step="${o.step}"` : ''].join('');
  const track = o.track === false ? `<path id="${o.id}" d="M${pts.map(p => p.join(' ')).join('L')}" fill="none" stroke="none"/>` : edge(pts, { id: o.id, cls: 'ln dash', arrow: false, step: o.step });
  return `${track}<g${attrs}><rect x="${-w / 2}" y="${-h / 2}" width="${w}" height="${h}" rx="${h / 2}" class="fill-acc"/>${label}</g>`;
}

/** Dims its children except at the listed step(s): a spotlight that walks with the steps. `at` is a number or a list. */
export const focus = (at, children) => `<g${motion({ focus: at })}>${join(children)}</g>`;

/** Children dim until step `n`, are marked at step `n` and stay normal after: progress that lights up. */
export const lit = (n, children) => `<g${motion({ lit: n })}>${join(children)}</g>`;

/**
 * Keeps the identity of `children` across redraws and across screens. Draw the same key in another state (a new
 * position, another `cls`) and the runtime moves the old one to the new place and fades the colours, instead of cutting.
 * Both drawings need the same viewBox size.
 */
export const morph = (key, children, o = {}) => `<g${motion({ ...o, key })}>${join(children)}</g>`;

/**
 * A queue of waiting items. `r` is the rect {x, y, w, h} (a row of slots). opts: items (short strings, one slot each),
 * slots (default 5), step (the first item arrives at this step, the next at step + 1, ...), label (text under the row).
 * The depth under the row counts up to the item count.
 */
export function queue(r, o = {}) {
  const items = o.items ?? [];
  const slots = Math.max(o.slots ?? 5, items.length);
  const pad = 8;
  const sw = (r.w - pad * (slots + 1)) / slots;
  let out = '';
  for (let k = 0; k < slots; k++) {
    const x = r.x + pad + k * (sw + pad);
    out += `<rect x="${x}" y="${r.y}" width="${sw}" height="${r.h}" rx="8" class="box dash"/>`;
    if (k < items.length) {
      if (textWidth(items[k], 13) > sw - 6) { throw new Error(`queue item "${items[k]}" does not fit a ${Math.floor(sw)}px slot: shorten it or use fewer slots`); }
      out += `<g${motion({ step: o.step ? o.step + k : 0, anim: 'pop' })}><rect x="${x + 3}" y="${r.y + 3}" width="${sw - 6}" height="${r.h - 6}" rx="6" class="fill-acc"/><text x="${x + sw / 2}" y="${r.y + r.h / 2 + 5}" class="b on-acc" font-size="13">${esc(items[k])}</text></g>`;
    }
  }
  const cx = r.x + r.w / 2;
  const tail = o.label ? `<text x="${cx}" y="${r.y + r.h + 24}" class="s">${esc(o.label)}</text>` : '';
  const depth = `<text x="${cx}" y="${r.y + r.h + (o.label ? 52 : 28)}" class="b" data-count="${items.length}" data-ms="600">${items.length}</text>`;
  return out + tail + depth;
}

/**
 * Rules checked one after another. `r` is {x, y, w}; each row is 36 tall. rows: { text, pass }, step (row k appears at
 * step + k). verdict: { text, pass } adds a last, stronger row. Row text must fit one line.
 */
export function evaluate(r, o = {}) {
  const rows = [...(o.rows ?? []), ...(o.verdict ? [{ ...o.verdict, verdict: true }] : [])];
  return rows.map((row, k) => {
    const y = r.y + k * 44;
    if (textWidth(row.text) > r.w - 72) { throw new Error(`rule "${row.text}" does not fit one line of ${r.w}px: shorten it`); }
    const tone = row.pass ? 'ok' : 'bad';
    return `<g${motion({ step: o.step ? o.step + k : 0, anim: 'rise' })}><rect x="${r.x}" y="${y}" width="${r.w}" height="36" rx="10" class="${row.verdict ? (row.pass ? 'fill-ok' : 'fill-bad') : 'box'}"/><text x="${r.x + 16}" y="${y + 23}" class="${row.verdict ? 'b on-acc' : ''} start">${esc(row.text)}</text>${row.verdict ? '' : icon(row.pass ? 'check' : 'cross', r.x + r.w - 34, y + 5, 26, tone)}</g>`;
  }).join('');
}
