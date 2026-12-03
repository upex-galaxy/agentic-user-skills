// The origin badge of `http` and `terminal`: a written mark that says where the shown exchange or output comes from, so
// an invented one is never read as real. The wording is fixed: "illustrative example", or "transcribed from <source>"
// (it says who copied what, never that anything was verified). It has no option that hides or rewrites it, and while the
// camera pushes it out of the frame a pinned copy stays on screen.
import { fillRect, textW } from '../kit.js';
import { toScreen } from '../qa.js';
import { detectLang } from './titles.js';

const WORDS = {
  en: { illustrative: 'illustrative example', source: 'transcribed from' },
  es: { illustrative: 'ejemplo ilustrativo', source: 'transcrito de' },
};
// A short list of words that claim a check. It catches the usual slip, it cannot recognize every way of saying it.
const CLAIMS = /(?<![\p{L}\p{N}_])(?:verified|verifies|proof|proven|(?:verificad|comprobad|demostrad|probad)[oa]s?)(?![\p{L}\p{N}_])/iu;
// Zero-width and other format or control characters: invisible on screen, they could split a claim word or fake a source.
const INVISIBLE = /[\p{Default_Ignorable_Code_Point}\p{Cf}]|(?!\s)\p{Cc}/gu;

/** 'es' or 'en': `o.lang`, else the video's `lang`, else detected from the video title and the texts already in the scene. */
export function langOf(s, o) {
  const lang = o.lang ?? s.lang ?? detectLang([s.title, ...s.items.flatMap(it => it.texts?.() ?? [])]);
  return lang === 'es' ? 'es' : 'en';
}

/**
 * The badge sentence. `o.source` (optional) names where the content was copied from.
 */
export function originText(s, o, what) {
  const words = WORDS[langOf(s, o)];
  if (o.source === undefined) { return { text: words.illustrative, color: 'warn' }; }
  const source = typeof o.source === 'string' ? o.source.replace(INVISIBLE, '').replace(/\s+/g, ' ').trim() : '';
  if (!source) { throw new Error(`${what}: source must name where the content was copied from; leave it out for an illustrative example`); }
  if (CLAIMS.test(source)) { throw new Error(`${what}: source names an origin, it cannot claim a check ("${source}")`); }
  return { text: `${words.source} ${source}`, color: 'accent2' };
}

/** Height of a badge at text size `px`. */
export const badgeHeight = px => Math.round(px * 1.55);

/**
 * Lay out a badge with its right edge at `right`, centered on `cy`, no wider than `maxW`. The text shrinks to the
 * preset's minimum and then reports overflow: it is never cut, so a long source fails `check`.
 */
export function originBadge(s, o, { what, right, cy, maxW, px }) {
  const { text, color } = originText(s, o, what);
  const min = s.style.defaults.minPx;
  let q = Math.max(min, Math.round(px));
  while (q > min && textW(s, text, q, 'body', 700) + q * 1.1 > maxW) { q -= 1; }
  const tw = textW(s, text, q, 'body', 700);
  const w = tw + q * 1.1;
  const h = badgeHeight(q);
  const rect = { x: right - w, y: cy - h / 2, w, h };
  const textRect = { x: rect.x + q * 0.55, y: cy - q * 0.6, w: tw, h: q * 1.2 };
  return {
    text,
    rect,
    entry: { text, rect: textRect, overflow: w > maxW + 1, px: q },
    /** Draw the badge, optionally moved to another rect of the same size (the pinned copy). */
    draw(api, alpha, to = rect) {
      if (alpha <= 0) { return; }
      fillRect(api, to, 'panel', alpha, h / 2);
      api.style.shape(api, to, { kind: 'pill', p: 1, stroke: color, fill: null, lw: 2.5, alpha, still: true, seed: 11 });
      api.style.text(api, text, to.x + to.w / 2, to.y + to.h / 2, { px: q, weight: 700, color: 'ink', align: 'center', alpha });
    },
  };
}

const PIN = { top: 52, gap: 8 };
const pinsOf = new WeakMap(); // scene -> its pins, in creation order

/**
 * Where a pin sits at time `t`, or null when it shows nothing. Pins with the same sentence merge into the most visible
 * one; different sentences stack downwards in the order their pieces were created.
 */
function pinSlot(pins, pin, t) {
  const shown = new Map(); // sentence -> { pin, alpha }
  for (const p of pins) {
    const alpha = p.alpha(t);
    const best = shown.get(p.badge.text);
    if (alpha > (best?.alpha ?? 0)) { shown.set(p.badge.text, { pin: p, alpha }); }
  }
  let y = PIN.top;
  for (const text of new Set(pins.map(p => p.badge.text))) {
    const entry = shown.get(text);
    if (!entry) { continue; }
    if (entry.pin === pin) { return { y, alpha: entry.alpha }; }
    y += entry.pin.badge.rect.h + PIN.gap;
  }
  return null;
}

/**
 * A copy of the badge pinned to the top right of the frame, shown only while the camera crops the badge in the scene.
 * `vis(t)` is the visibility of the piece that owns it.
 */
export function pinOrigin(s, id, badge, vis) {
  const { rect } = badge;
  const cropped = (t) => {
    const r = toScreen(rect, s.camera.at(t), s.W, s.H);
    return r.x < 24 || r.y < 24 || r.x + r.w > s.W - 24 || r.y + r.h > s.H - 24;
  };
  const pins = pinsOf.get(s) ?? [];
  pinsOf.set(s, pins);
  const pin = { badge, alpha: t => (cropped(t) ? vis(t) : 0) };
  pins.push(pin);
  const home = { x: s.W - 80 - rect.w, y: PIN.top, w: rect.w, h: rect.h };
  const at = (t) => {
    const slot = pinSlot(pins, pin, t);
    return { to: slot ? { ...home, y: slot.y } : home, alpha: slot?.alpha ?? 0 };
  };
  s.add({
    kind: 'origin',
    id: `${id}-origin-pin`,
    hud: true,
    z: 5,
    rect: home,
    texts: () => [],
    draw(api, t) {
      const { to, alpha } = at(t);
      badge.draw(api, alpha, to);
    },
    // The journey rail spans the same band and only fades out as the zoom comes in: the opaque pin sits over its tail.
    qa: (_api, t) => {
      const { to, alpha } = at(t);
      return { rect: to, alpha, overlapWith: s.items.filter(it => it.kind === 'rail').map(it => it.id), texts: [{ ...badge.entry, rect: { ...badge.entry.rect, x: badge.entry.rect.x + to.x - rect.x, y: badge.entry.rect.y + to.y - rect.y } }] };
    },
  });
}
