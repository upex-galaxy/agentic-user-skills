// The contract of page.js, and the checks a page passes before it is built. Static only: layout is not measured here.
import strings from '../engine/strings.json';

export const WORD_GOAL = 25;
export const WORD_CAP = 45;
export const NARROW_VIEWBOX = 360;
export const MIN_FONT = 13;

export type Lang = keyof typeof strings;

export interface Ctx { state: Record<string, unknown>, narrow: boolean }
export interface Control { do: string, label: string, value?: string | number, pressed?: boolean }

export interface Screen {
  id: string
  title: string
  draw: (ctx: Ctx) => string
  role?: string
  short?: string
  eyebrow?: string
  say?: string
  steps?: number
  state?: Record<string, unknown>
  actions?: Record<string, (state: Record<string, unknown>, value?: string) => void>
  controls?: (ctx: Ctx) => Control[]
  out?: string | ((ctx: Ctx) => string)
  more?: string
  panels?: Record<string, string>
}

export interface Page {
  lang: Lang
  preset: string
  title: string
  source: string
  screens: Screen[]
  symbols?: string
  css?: string
  /** Colour and type pairing: engine/looks/<name>.css. */
  look?: string
}

/** What each preset asks of a page: these roles present, in this order (other screens go anywhere). */
export const PRESETS: Record<string, { roles: string[] }> = {
  concept: { roles: ['metaphor', 'rule', 'case', 'limit'] },
};

export const LOOKS = ['ink', 'clay', 'signal'] as const;

export interface Report { errors: string[], warnings: string[], words: Record<string, number> }

const plain = (html: string) => html.replace(/<(style|title|desc)\b[\s\S]*?<\/\1>/gi, ' ').replace(/<[^>]*>/g, ' ').replace(/&[a-z]+;|&#\d+;/gi, ' ');
export const countWords = (html: string) => plain(html).split(/\s+/).filter(w => /[\p{L}\p{N}]/u.test(w)).length;
const attrs = (html: string, name: string) => [...html.matchAll(new RegExp(`\\s${name}="([^"]*)"`, 'g'))].map(m => m[1]);

/** Markup a page may not carry, in any of its HTML strings. */
function forbidden(html: string): string[] {
  const tags = html.match(/<[a-z][^>]*>/gi) ?? [];
  const names = tags.map(t => /^<([a-z0-9-]+)/i.exec(t)?.[1].toLowerCase() ?? '');
  const has = (...list: string[]) => names.some(n => list.includes(n));
  const remote = /^(?:https?:)?\/\//i;
  const loads = tags.some((t, i) => [...t.matchAll(/\s(src|href|xlink:href)="([^"]*)"/g)].some(m => remote.test(m[2].trim()) && (m[1] === 'src' || names[i] !== 'a')));
  const out: string[] = [];
  if (has('script')) { out.push('a <script> tag: behaviour goes in actions'); }
  if (tags.some(t => /\son[a-z]+=/i.test(t))) { out.push('an on* handler: use data-do'); }
  if (has('animate', 'animatemotion', 'animatetransform', 'set')) { out.push('SVG animation tags: they ignore reduced motion, use data-travel or a CSS animation'); }
  if (loads || has('link') || /@import|url\(["' ]*(?:https?:)?\/\//i.test(html)) { out.push('an external resource: the page makes no requests'); }
  return out;
}

function drawingProblems(svg: string, narrow: boolean): string[] {
  const out: string[] = [];
  const open = /<svg\b[^>]*>/.exec(svg)?.[0];
  if (!open) { return ['draw() returns no <svg>']; }
  const box = (/\sviewBox="([^"]*)"/.exec(open)?.[1].trim().split(/[\s,]+/) ?? []).map(Number);
  if (box.length !== 4 || !box.every(Number.isFinite)) { out.push('the <svg> needs a viewBox'); }
  else if (narrow && box[2] > NARROW_VIEWBOX) { out.push(`on a phone the viewBox is ${box[2]} wide, the limit is ${NARROW_VIEWBOX}: redraw it when ctx.narrow`); }
  if (!/\saria-(?:label|labelledby|hidden)=/.test(open)) { out.push('the <svg> needs an aria-label'); }
  if (/\srole="img"/.test(open) && /\sdata-(?:do|open)=/.test(svg)) { out.push('role="img" hides the buttons inside the drawing: use role="group"'); }
  for (const m of svg.matchAll(/font-size[=:]["' ]*([\d.]+)/g)) {
    if (Number(m[1]) < MIN_FONT) { out.push(`font-size ${m[1]} in the drawing, the minimum is ${MIN_FONT}`); }
  }
  return out;
}

/** One rendering of a screen in one state: its problems and its visible words. */
function renderProblems(s: Screen, ctx: Ctx): { problems: string[], words: number } {
  const svg = s.draw(ctx);
  if (typeof svg !== 'string') { return { problems: ['draw() must return a string'], words: 0 }; }
  const controls = s.controls?.(ctx) ?? [];
  const out = typeof s.out === 'function' ? s.out(ctx) : s.out ?? '';
  const problems = [...drawingProblems(svg, ctx.narrow), ...[svg, out, ...controls.map(c => c.label)].flatMap(forbidden)];
  for (const name of [...attrs(svg, 'data-do'), ...controls.map(c => c.do)]) {
    if (name !== 'reset' && !s.actions?.[name]) { problems.push(`"${name}" has no entry in actions`); }
  }
  for (const key of attrs(svg, 'data-open')) {
    if (!s.panels?.[key]) { problems.push(`data-open="${key}" has no entry in panels`); }
  }
  const ids = new Set(attrs(svg, 'id'));
  for (const id of attrs(svg, 'data-travel')) {
    if (!ids.has(id)) { problems.push(`data-travel="${id}" names no id in the same drawing`); }
  }
  for (const n of attrs(svg, 'data-step').map(Number)) {
    if (!(n >= 1 && n <= (s.steps ?? 0))) { problems.push(`data-step="${n}" is outside steps: ${s.steps ?? 0}`); }
  }
  const text = [s.eyebrow, s.title, s.say, svg, ...controls.map(c => c.label), out].filter(Boolean).join(' ');
  return { problems, words: countWords(text) };
}

/** Renders the first state and the state after each action, wide and narrow. */
function screenReport(s: Screen): { problems: string[], words: number, text: string[] } {
  const problems = new Set<string>();
  const text: string[] = [s.title, s.say, s.short, s.eyebrow, s.more, ...Object.values(s.panels ?? {})].filter((x): x is string => Boolean(x));
  let words = 0;
  for (const html of [s.say, s.more, ...Object.values(s.panels ?? {})]) {
    if (html) { for (const p of forbidden(html)) { problems.add(p); } }
  }
  for (const narrow of [false, true]) {
    for (const action of [null, ...Object.keys(s.actions ?? {})]) {
      const state = structuredClone(s.state ?? {});
      try {
        const control = action ? s.controls?.({ state, narrow }).find(c => c.do === action) : undefined;
        if (action) { s.actions?.[action](state, control?.value === undefined ? undefined : String(control.value)); }
        const ctx = { state, narrow };
        const r = renderProblems(s, ctx);
        for (const p of r.problems) { problems.add(p); }
        words = Math.max(words, r.words);
        text.push(s.draw(ctx), ...(s.controls?.(ctx).map(c => c.label) ?? []), typeof s.out === 'function' ? s.out(ctx) : s.out ?? '');
      }
      catch (err) { problems.add(`${action ? `action "${action}"` : 'rendering'} throws: ${err instanceof Error ? err.message : String(err)}`); }
    }
  }
  return { problems: [...problems], words, text };
}

export function checkPage(value: unknown): Report {
  const report: Report = { errors: [], warnings: [], words: {} };
  const page = value as Partial<Page> | undefined;
  const fail = (m: string) => report.errors.push(m);
  if (!page || typeof page !== 'object') {
    fail('page.js needs a default export: the page object');
    return report;
  }
  if (!page.lang || !(page.lang in strings)) { fail(`lang must be one of ${Object.keys(strings).join(', ')}`); }
  if (!page.title?.trim()) { fail('title is missing'); }
  if (!page.source?.trim()) { fail('source is missing: name where the facts come from, or say the example is invented'); }
  const preset = page.preset ? PRESETS[page.preset] : undefined;
  if (!preset) { fail(`preset must be one of ${Object.keys(PRESETS).join(', ')}`); }
  if (page.look && !(LOOKS as readonly string[]).includes(page.look)) { fail(`look must be one of ${LOOKS.join(', ')}`); }
  if (!Array.isArray(page.screens) || !page.screens.length) {
    fail('screens must be a non-empty array');
    return report;
  }
  for (const p of forbidden(`${page.symbols ?? ''} <style>${page.css ?? ''}</style>`)) { fail(p); }

  const seen = new Set<string>();
  const text = [page.title ?? '', page.source ?? '', page.symbols ?? ''];
  page.screens.forEach((s, i) => {
    const at = `screen ${s.id || i + 1}`;
    if (!/^[a-z][a-z0-9-]*$/.test(s.id ?? '')) { fail(`${at}: id must be lowercase letters, digits and dashes`); }
    if (seen.has(s.id)) { fail(`${at}: the id repeats`); }
    seen.add(s.id);
    if (!s.title?.trim()) { fail(`${at}: title is missing`); }
    if (typeof s.draw !== 'function') {
      fail(`${at}: draw must be a function that returns an <svg>`);
      return;
    }
    const r = screenReport(s);
    text.push(...r.text);
    report.words[s.id] = r.words;
    for (const p of r.problems) { fail(`${at}: ${p}`); }
    if (r.words > WORD_CAP) { fail(`${at}: ${r.words} visible words, the cap is ${WORD_CAP}: move detail into more`); }
    else if (r.words > WORD_GOAL) { report.warnings.push(`${at}: ${r.words} visible words, the goal is ${WORD_GOAL}`); }
  });

  if (page.lang === 'es' && /[¿¡]|&iquest;|&iexcl;/.test(text.join(' '))) { fail('Spanish text closes questions and exclamations only: remove the opening marks'); }
  if (preset) {
    let from = 0;
    for (const role of preset.roles) {
      const i = page.screens.findIndex((s, j) => j >= from && s.role === role);
      if (i < 0) {
        fail(`preset ${page.preset}: needs screens with role ${preset.roles.join(', ')} in that order; "${role}" is missing or out of place`);
        break;
      }
      from = i + 1;
    }
  }
  return report;
}
