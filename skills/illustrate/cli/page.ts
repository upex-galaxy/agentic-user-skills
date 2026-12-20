// The contract of page.js, and the checks a page passes before it is built. Static only: layout is not measured here.
import strings from '../engine/strings.json';

export const WORD_GOAL = 25;
export const WORD_CAP = 45;
export const NARROW_VIEWBOX = 360;
export const MIN_FONT = 13;

export type Lang = keyof typeof strings;

export interface Ctx { state: Record<string, unknown>, narrow: boolean }
export interface Control { do: string, label: string, value?: string | number, pressed?: boolean }

export interface CheckOption {
  label: string
  ok?: boolean
  feedback: string
}

export interface Check {
  prompt: string
  options: CheckOption[]
  /** Keep the authored option order (the runtime shuffles it once per page load by default). */
  fixed?: boolean
}

export type QuizKind = 'choice' | 'scenario' | 'order' | 'point' | 'fill';

export interface Question {
  kind?: QuizKind
  prompt: string
  /** A real situation shown above the prompt (the `scenario` kind). */
  situation?: string
  /** One sentence shown after the answer. */
  explain?: string
  /** choice, scenario: authored in any order, the runtime shuffles them on every attempt. */
  options?: CheckOption[]
  /** order: the items in their CORRECT order; the runtime scrambles them. */
  items?: Array<string | { label: string, feedback?: string }>
  /** point: the clickable parts of the screen's drawing, keyed by their `data-hit` id. */
  hits?: Record<string, { label?: string, ok?: boolean, feedback: string }>
  miss?: string
  /** fill: slot id to its correct label, extra wrong labels, and why each label fits or not. */
  slots?: Record<string, string>
  distractors?: string[]
  feedback?: Record<string, string>
  draw?: (ctx: { fills: Record<string, string | undefined>, marks: Record<string, boolean>, sel: string | null, narrow: boolean }) => string
}

export interface Screen {
  id: string
  title: string
  draw: (ctx: Ctx) => string
  role?: string
  short?: string
  eyebrow?: string
  say?: string
  bot?: string | string[]
  steps?: number
  state?: Record<string, unknown>
  actions?: Record<string, (state: Record<string, unknown>, value?: string) => void>
  controls?: (ctx: Ctx) => Control[]
  out?: string | ((ctx: Ctx) => string)
  check?: Check
  /** Offers the graphic in a full-screen stage (button and `F`); Shift+Right and Shift+Left move between staged graphics. */
  stage?: boolean
  /** Optional quiz after the graphic: one question or a few, in any of five formats. */
  quiz?: Question | Question[]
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
  /** Visual preset: executive, developer, mentor, playful, editorial, folio, lumen (legacy aliases: ink, clay, signal). */
  look?: string
}

/** Pedagogical structures: required roles in order (other screens can go anywhere). */
export const PRESETS: Record<string, { roles: string[], description: string }> = {
  concept: { roles: ['metaphor', 'rule', 'case', 'limit'], description: 'Grasp one idea from a concrete analogy to its edge case' },
  system: { roles: ['overview', 'parts', 'flow', 'tradeoff'], description: 'Understand how a system or architecture works end to end' },
  procedure: { roles: ['goal', 'steps', 'verify', 'pitfall'], description: 'Follow a method or workflow and spot its common trap' },
  pitch: { roles: ['problem', 'idea', 'proof', 'decision'], description: 'Present a proposal, how it works in practice, and its decisions' },
  inverse: { roles: ['problem', 'solution', 'tradeoff'], description: 'Inverse Explanation: the problem first, then the solution it forces, then its cost, with no jargon before the need for it' },
};

/** Visual presets: colour, typography, surface, shadow and motion character. */
export const LOOKS = ['executive', 'developer', 'mentor', 'playful', 'editorial', 'folio', 'lumen'] as const;
export type Look = typeof LOOKS[number];

export const LOOK_DESCRIPTIONS: Record<Look, string> = {
  executive: 'Corporate editorial: crisp slate & alabaster, navy + emerald accents, calm precision (proposals, strategy, leadership)',
  developer: 'Technical terminal: carbon & slate, cyan + emerald accents, monospace headings, dot-grid stage (architecture, APIs, code, QA)',
  mentor: 'Warm didactic paper: cream & terracotta, rounded cards, welcoming cadence (teaching beginners, onboarding, "con manzanas")',
  playful: 'Expressive poster: bold violet & coral, crisp borders, springy motion (launches, pitches, storytelling)',
  editorial: 'Minimalist Tufte-style: pure paper & ink, high contrast, zero clutter (data, essays, reference)',
  folio: 'Soft editorial paper: warm off-white / charcoal, ink blue, serif headings, low-noise day and night reading (long reads, briefs, reports)',
  lumen: 'Lumen, a holographic HUD: projected stage, energy along the wires, step reticle and log, guided tour (P) and voice (V); dark by default (wow demos, how a system works)',
};

/** Legacy v1 look names mapped to their upgraded v2 counterparts. */
export const LOOK_ALIASES: Record<string, Look> = {
  ink: 'editorial',
  clay: 'mentor',
  signal: 'executive',
};

export function resolveLook(name?: string): Look | undefined {
  if (!name) { return LOOKS[0]; }
  if ((LOOKS as readonly string[]).includes(name)) { return name as Look; }
  return LOOK_ALIASES[name];
}

export interface Report { errors: string[], warnings: string[], words: Record<string, number> }

const BUILTIN_ACTIONS = new Set(['reset', 'replay', 'jump']);

const plain = (html: string) => html.replace(/<(style|title|desc)\b[\s\S]*?<\/\1>/gi, ' ').replace(/<[^>]*>/g, ' ').replace(/&[a-z]+;|&#\d+;/gi, ' ');
export const countWords = (html: string) => plain(html).split(/\s+/).filter(w => /[\p{L}\p{N}]/u.test(w)).length;
/** Mockup chrome (`<text class="mk ...">`) imitates a real interface: it is part of the picture, not of the copy, so it is not counted. */
const withoutChrome = (svg: string) => svg.replace(/<text\b[^>]*\sclass="[^"]*\bmk\b[^"]*"[^>]*>[\s\S]*?<\/text>/g, '');
const attrs = (html: string, name: string) => [...html.matchAll(new RegExp(`\\s${name}="([^"]*)"`, 'g'))].map(m => m[1]);

const FONT_BY_CLASS: Record<string, number> = { big: 32, b: 16, s: 14 };

/**
 * Warns when two <text> boxes in one drawing clearly overlap. No browser: each box is estimated
 * from x, y, font-size (attribute, style, or class) and character count (0.55 em per character).
 * The engine centers text by default, so a forgotten `start` class is the usual cause.
 */
export function overlapWarnings(svg: string): string[] {
  const boxes: Array<{ label: string, x1: number, x2: number, y1: number, y2: number }> = [];
  for (const m of svg.matchAll(/<text\b([^>]*)>([\s\S]*?)<\/text>/gi)) {
    const a = m[1];
    const num = (n: string) => { const v = new RegExp(`\\s${n}="(-?[\\d.]+)`).exec(a)?.[1]; return v === undefined ? Number.NaN : Number(v); };
    const x = num('x');
    const y = num('y');
    const label = plain(m[2]).replace(/\s+/g, ' ').trim();
    if (!label || Number.isNaN(x) || Number.isNaN(y) || /\stransform=/.test(a)) { continue; }
    const classes = (/\sclass="([^"]*)"/.exec(a)?.[1] ?? '').split(/\s+/);
    const size = Number(/font-size[=:]["' ]*([\d.]+)/.exec(a)?.[1]) || (classes.map(c => FONT_BY_CLASS[c]).find(Boolean) ?? 15);
    const width = [...label].length * size * 0.55;
    const anchor = /text-anchor[=:]["' ]*(start|end|middle)/.exec(a)?.[1] ?? (classes.includes('start') ? 'start' : classes.includes('end') ? 'end' : 'middle');
    const x1 = anchor === 'start' ? x : anchor === 'end' ? x - width : x - width / 2;
    boxes.push({ label, x1, x2: x1 + width, y1: y - size * 0.8, y2: y + size * 0.2 });
  }
  const out: string[] = [];
  for (let i = 0; i < boxes.length; i++) {
    for (let j = i + 1; j < boxes.length; j++) {
      const a = boxes[i];
      const b = boxes[j];
      const ix = Math.min(a.x2, b.x2) - Math.max(a.x1, b.x1);
      const iy = Math.min(a.y2, b.y2) - Math.max(a.y1, b.y1);
      if (ix <= 0 || iy <= 0) { continue; }
      const smaller = Math.min((a.x2 - a.x1) * (a.y2 - a.y1), (b.x2 - b.x1) * (b.y2 - b.y1));
      if (ix * iy / smaller > 0.3) { out.push(`text "${a.label}" overlaps "${b.label}": text is centered by default, add class="start" to left-aligned labels, or move one`); }
    }
  }
  return out;
}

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
  if (has('animate', 'animatemotion', 'animatetransform', 'set')) { out.push('SVG animation tags: they ignore reduced motion, use data-travel, data-draw, data-count or data-anim'); }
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
  if (/\srole="img"/.test(open) && /\sdata-(?:do|open|jump)=/.test(svg)) { out.push('role="img" hides the buttons inside the drawing: use role="group"'); }
  for (const m of svg.matchAll(/font-size[=:]["' ]*([\d.]+)/g)) {
    if (Number(m[1]) < MIN_FONT) { out.push(`font-size ${m[1]} in the drawing, the minimum is ${MIN_FONT}`); }
  }
  return out;
}

/** One rendering of a screen in one state: its problems, jump targets, and visible words. */
function renderProblems(s: Screen, ctx: Ctx): { problems: string[], words: number, jumps: string[] } {
  const svg = s.draw(ctx);
  if (typeof svg !== 'string') { return { problems: ['draw() must return a string'], words: 0, jumps: [] }; }
  const controls = s.controls?.(ctx) ?? [];
  const out = typeof s.out === 'function' ? s.out(ctx) : s.out ?? '';
  const problems = [...drawingProblems(svg, ctx.narrow), ...[svg, out, ...controls.map(c => c.label)].flatMap(forbidden)];
  for (const name of [...attrs(svg, 'data-do'), ...controls.map(c => c.do)]) {
    if (!BUILTIN_ACTIONS.has(name) && !s.actions?.[name]) { problems.push(`"${name}" has no entry in actions`); }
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
  const jumps = [
    ...attrs(svg, 'data-jump'),
    ...controls.filter(c => c.do === 'jump' && c.value !== undefined).map(c => String(c.value)),
  ];
  const text = [s.eyebrow, s.title, s.say, withoutChrome(svg), ...controls.map(c => c.label), out].filter(Boolean).join(' ');
  return { problems, words: countWords(text), jumps };
}

const QUIZ_KINDS = ['choice', 'scenario', 'order', 'point', 'fill'];
/** An option that points at another option's position breaks the moment the runtime shuffles the options. */
const POSITIONAL = /\b(?:all|both|none|neither) of the (?:above|options|answers|previous)\b|\b(?:todas|ambas|ninguna) (?:de )?(?:las )?(?:anteriores|de arriba|opciones)\b|\b(?:options?|opci[oó]n(?:es)?) [a-d]\b|\b[a-d] (?:and|y|&) [a-d]\b/i;

/** Static problems of a screen's quiz: shape, one right answer, no position-dependent wording, hits and slots that exist in the drawing. */
function quizProblems(s: Screen): { problems: string[], texts: string[] } {
  const problems: string[] = [];
  const texts: string[] = [];
  const list = s.quiz === undefined ? [] : [s.quiz].flat();
  if (s.quiz !== undefined && !list.length) { problems.push('quiz needs at least one question'); }
  if (list.length > 3) { problems.push(`quiz has ${list.length} questions: 3 or fewer keep it a moment, not an exam`); }
  const svg = (ctx: Ctx) => {
    try { return s.draw(ctx); }
    catch { return ''; }
  };
  list.forEach((q, n) => {
    const at = `quiz question ${n + 1}`;
    const kind = q.kind ?? 'choice';
    texts.push(q.prompt ?? '', q.situation ?? '', q.explain ?? '', q.miss ?? '');
    if (!QUIZ_KINDS.includes(kind)) { problems.push(`${at}: kind must be one of ${QUIZ_KINDS.join(', ')}`); return; }
    if (!q.prompt?.trim()) { problems.push(`${at}: needs a prompt`); }
    if (kind === 'choice' || kind === 'scenario') {
      const opts = q.options ?? [];
      texts.push(...opts.flatMap(o => [o.label, o.feedback]));
      if (opts.length < 2 || opts.length > 5) { problems.push(`${at}: needs 2 to 5 options`); }
      if (opts.filter(o => o.ok).length !== 1) { problems.push(`${at}: needs exactly one option with ok: true`); }
      if (opts.some(o => !o.label?.trim() || !o.feedback?.trim())) { problems.push(`${at}: each option needs a label and a feedback that says why it works or fails`); }
      if (opts.some(o => POSITIONAL.test(o.label ?? ''))) { problems.push(`${at}: an option points at other options ("all of the above", "A and B"): the runtime shuffles them, so each must stand alone`); }
      if (kind === 'scenario' && !q.situation?.trim()) { problems.push(`${at}: a scenario needs a situation`); }
    }
    else if (kind === 'order') {
      const items = q.items ?? [];
      texts.push(...items.flatMap(i => (typeof i === 'string' ? [i] : [i.label, i.feedback ?? ''])));
      if (items.length < 3 || items.length > 7) { problems.push(`${at}: needs 3 to 7 items, written in their correct order`); }
      if (items.some(i => !(typeof i === 'string' ? i : i.label)?.trim())) { problems.push(`${at}: every item needs a label`); }
    }
    else if (kind === 'point') {
      const hits = Object.entries(q.hits ?? {});
      texts.push(...hits.flatMap(([, h]) => [h.label ?? '', h.feedback]));
      if (hits.length < 2) { problems.push(`${at}: needs at least 2 hits, the right one and a plausible wrong one`); }
      if (hits.filter(([, h]) => h.ok).length !== 1) { problems.push(`${at}: needs exactly one hit with ok: true`); }
      if (hits.some(([, h]) => !h.feedback?.trim())) { problems.push(`${at}: each hit needs a feedback`); }
      const drawn = new Set([...attrs(svg({ state: structuredClone(s.state ?? {}), narrow: false }), 'data-hit'), ...attrs(svg({ state: structuredClone(s.state ?? {}), narrow: true }), 'data-hit')]);
      for (const [id] of hits) {
        if (!drawn.has(id)) { problems.push(`${at}: the drawing has no element with data-hit="${id}"`); }
      }
    }
    else if (kind === 'fill') {
      const slots = Object.entries(q.slots ?? {});
      texts.push(...slots.map(([, a]) => a), ...(q.distractors ?? []), ...Object.values(q.feedback ?? {}));
      if (!slots.length) { problems.push(`${at}: needs slots (slot id to its correct label)`); }
      if (!(q.distractors ?? []).length) { problems.push(`${at}: needs at least one distractor, a wrong label that is plausible`); }
      const labels = [...slots.map(([, a]) => a), ...(q.distractors ?? [])];
      if (new Set(labels).size !== labels.length) { problems.push(`${at}: slot answers and distractors must all differ`); }
      for (const label of labels) {
        if (!q.feedback?.[label]?.trim()) { problems.push(`${at}: feedback is missing for the label "${label}"`); }
      }
      if (typeof q.draw !== 'function') { problems.push(`${at}: a fill question needs draw({ fills, marks, sel, narrow }) with a data-slot element per slot`); }
      else {
        for (const narrow of [false, true]) {
          try {
            const out = q.draw({ fills: {}, marks: {}, sel: null, narrow });
            for (const [id] of slots) {
              if (!attrs(out, 'data-slot').includes(id)) { problems.push(`${at}: the drawing has no element with data-slot="${id}"`); }
            }
            problems.push(...drawingProblems(out, narrow).map(p => `${at}: ${p}`));
          }
          catch (err) { problems.push(`${at}: draw throws: ${err instanceof Error ? err.message : String(err)}`); }
        }
      }
    }
  });
  return { problems: [...new Set(problems)], texts: texts.filter(Boolean) };
}

/** Renders the first state and the state after each action, wide and narrow. */
function screenReport(s: Screen): { problems: string[], warnings: string[], words: number, text: string[], jumps: string[] } {
  const problems = new Set<string>();
  const warnings = new Set<string>();
  const jumps = new Set<string>();
  const checkTexts = s.check ? [s.check.prompt, ...s.check.options.flatMap(o => [o.label, o.feedback])] : [];
  const botLines = typeof s.bot === 'string' ? [s.bot] : Array.isArray(s.bot) ? s.bot : [];
  if (s.bot !== undefined && (!botLines.length || botLines.some(b => typeof b !== 'string' || !b.trim()))) {
    problems.add('bot must be a non-empty string or array of non-empty strings');
  }
  const text: string[] = [s.title, s.say, s.short, s.eyebrow, s.more, ...Object.values(s.panels ?? {}), ...checkTexts, ...botLines].filter((x): x is string => Boolean(x));
  let words = 0;

  for (const html of [s.say, s.more, ...Object.values(s.panels ?? {}), ...checkTexts, ...botLines]) {
    if (html) { for (const p of forbidden(html)) { problems.add(p); } }
  }

  if (s.check) {
    if (!s.check.prompt?.trim()) { problems.add('check needs a prompt'); }
    if (!Array.isArray(s.check.options) || s.check.options.length < 2) { problems.add('check needs at least 2 options'); }
    else {
      for (const opt of s.check.options) {
        if (!opt.label?.trim() || !opt.feedback?.trim()) { problems.add('each check option needs label and feedback'); }
      }
    }
  }

  const quiz = quizProblems(s);
  for (const p of quiz.problems) { problems.add(p); }
  for (const html of quiz.texts) { for (const p of forbidden(html)) { problems.add(p); } }
  text.push(...quiz.texts);
  if (s.stage !== undefined && typeof s.stage !== 'boolean') { problems.add('stage must be true or false'); }

  for (const narrow of [false, true]) {
    for (const action of [null, ...Object.keys(s.actions ?? {})]) {
      const state = structuredClone(s.state ?? {});
      try {
        const control = action ? s.controls?.({ state, narrow }).find(c => c.do === action) : undefined;
        if (action) { s.actions?.[action](state, control?.value === undefined ? undefined : String(control.value)); }
        const ctx = { state, narrow };
        const r = renderProblems(s, ctx);
        for (const w of overlapWarnings(s.draw(ctx))) { warnings.add(w); }
        for (const p of r.problems) { problems.add(p); }
        for (const j of r.jumps) { jumps.add(j); }
        words = Math.max(words, r.words);
        text.push(s.draw(ctx), ...(s.controls?.(ctx).map(c => c.label) ?? []), typeof s.out === 'function' ? s.out(ctx) : s.out ?? '');
      }
      catch (err) { problems.add(`${action ? `action "${action}"` : 'rendering'} throws: ${err instanceof Error ? err.message : String(err)}`); }
    }
  }
  return { problems: [...problems], warnings: [...warnings], words, text, jumps: [...jumps] };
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
  if (page.look && !resolveLook(page.look)) { fail(`look must be one of ${LOOKS.join(', ')}`); }
  if (!Array.isArray(page.screens) || !page.screens.length) {
    fail('screens must be a non-empty array');
    return report;
  }
  for (const p of forbidden(`${page.symbols ?? ''} <style>${page.css ?? ''}</style>`)) { fail(p); }

  const seen = new Set<string>();
  const text = [page.title ?? '', page.source ?? '', page.symbols ?? ''];
  const allJumps: Array<{ at: string, target: string }> = [];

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
    for (const w of r.warnings) { report.warnings.push(`${at}: ${w}`); }
    for (const target of r.jumps) { allJumps.push({ at, target }); }
    if (r.words > WORD_CAP) { fail(`${at}: ${r.words} visible words, the cap is ${WORD_CAP}: move detail into more`); }
    else if (r.words > WORD_GOAL) { report.warnings.push(`${at}: ${r.words} visible words, the goal is ${WORD_GOAL}`); }
  });

  for (const { at, target } of allJumps) {
    if (!seen.has(target)) { fail(`${at}: jump target "${target}" names no screen id`); }
  }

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
