// `finalize`: build, check, look at the page in a real browser, and answer with one JSON receipt. Each finding carries a
// rule code and the fix that clears it, so an agent repairs from the receipt instead of from a Playwright loop.
import type { Page } from './page.ts';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { build, loadPage, PageError } from './build.ts';
import { findChrome, openSession } from './chrome.ts';
import { checkPage } from './page.ts';

export interface Finding {
  code: string
  severity: 'error' | 'warning'
  where: string
  message: string
  fix: string
}

export interface Receipt {
  ok: boolean
  page: string
  indexHtml?: string
  screens: number
  findings: Finding[]
  browser: { ran: boolean, reason?: string, chrome?: string, shotsDir?: string, shots: number }
  summary: string
}

/** Rule codes for the build's own messages: the first pattern that matches names the code and the fix. */
const RULES: Array<[RegExp, string, string]> = [
  [/visible words, the cap is/, 'WORDS_OVER_CAP', 'Move detail into `more`, `panels` or `check` feedback until the screen has 45 visible words or fewer (goal: 25).'],
  [/visible words, the goal is/, 'WORDS_OVER_GOAL', 'Trim the screen toward 25 visible words; detail belongs in `more`.'],
  [/overlaps/, 'TEXT_OVERLAP', 'Add class="start" to left-aligned labels, move one of the two labels, or draw with a kit component (it wraps text by width).'],
  [/on a phone the viewBox/, 'NARROW_VIEWBOX', 'Return a viewBox of 360 or less when `ctx.narrow`: pass `maxW: 336` to `layered`, or use a kit diagram (it has a phone layout).'],
  [/font-size/, 'FONT_TOO_SMALL', 'Use a font-size of 13 or more, or a text class (default 15px).'],
  [/data-step=.* is outside steps/, 'STEP_RANGE', 'Set the screen\'s `steps` to the highest data-step, or spread a kit diagram (`...flow({...})` sets it).'],
  [/needs a viewBox|needs an aria-label|returns no <svg>/, 'SVG_ATTRS', 'Return one <svg> with a viewBox and an aria-label (the kit `scene` does both).'],
  [/role="img"/, 'SVG_ROLE', 'Use role="group" on a drawing that holds buttons.'],
  [/jump target/, 'BAD_JUMP', 'Point the jump at an existing screen id.'],
  [/has no entry in actions|has no entry in panels/, 'MISSING_HANDLER', 'Add the named action or panel to the screen.'],
  [/needs screens with role/, 'ROLES_MISSING', 'Give screens the preset\'s roles in order, or switch preset.'],
  [/Spanish text closes/, 'SPANISH_MARKS', 'Remove the opening ¿ and ¡; keep the closing ? and !.'],
  [/throws/, 'DRAW_THROWS', 'Fix the error in `draw` or in the action named in the message.'],
  [/external resource|<script>|on\* handler|SVG animation tags/, 'FORBIDDEN_MARKUP', 'Remove it: the page makes no requests and runs no scripts; use actions and the engine\'s motion attributes.'],
];

export function findingFrom(message: string, severity: 'error' | 'warning'): Finding {
  const rule = RULES.find(([re]) => re.test(message));
  const where = /^(screen [^:]+):/.exec(message)?.[1] ?? 'page';
  return { code: rule?.[1] ?? 'BUILD_ERROR', severity, where, message: message.replace(/^screen [^:]+: /, ''), fix: rule?.[2] ?? 'Read the message and fix the page.' };
}

const CHAR_W = 0.55;

/** Text that sits outside its drawing's viewBox, by character count (the build's own estimate). */
export function clippedText(svg: string): string[] {
  const box = /viewBox="([^"]*)"/.exec(svg)?.[1].split(/[\s,]+/).map(Number);
  if (!box || box.length !== 4) { return []; }
  const [vx, vy, vw, vh] = box;
  const out: string[] = [];
  for (const m of svg.matchAll(/<text\b([^>]*)>([^<]*)<\/text>/g)) {
    const num = (n: string) => Number(new RegExp(`\\s${n}="(-?[\\d.]+)`).exec(m[1])?.[1]);
    const [x, y] = [num('x'), num('y')];
    const label = m[2].replace(/&[a-z]+;/g, '_').trim();
    if (!label || Number.isNaN(x) || Number.isNaN(y) || /\stransform=/.test(m[1])) { continue; }
    const cls = (/\sclass="([^"]*)"/.exec(m[1])?.[1] ?? '').split(/\s+/);
    const size = Number(/font-size="([\d.]+)"/.exec(m[1])?.[1]) || (cls.includes('big') ? 32 : 15);
    const w = [...label].length * size * CHAR_W;
    const left = cls.includes('start') ? x : cls.includes('end') ? x - w : x - w / 2;
    if (left < vx - 1 || left + w > vx + vw + 1 || y - size < vy - 1 || y > vy + vh + 1) { out.push(label); }
  }
  return out;
}

/** Draws every screen in its first state, wide and narrow, and reports text outside the viewBox. */
function clipFindings(page: Page): Finding[] {
  const out: Finding[] = [];
  for (const s of page.screens) {
    for (const narrow of [false, true]) {
      try {
        const bad = clippedText(s.draw({ state: structuredClone(s.state ?? {}), narrow }));
        if (bad.length) { out.push({ code: 'TEXT_CLIPPED', severity: 'warning', where: `screen ${s.id}`, message: `${narrow ? 'on a phone' : 'wide'}: text outside the drawing: ${bad.slice(0, 3).map(b => `"${b}"`).join(', ')}`, fix: 'Shorten the label, widen the viewBox, or use a kit component (it wraps text to fit).' }); }
      }
      catch {}
    }
  }
  return out.filter((f, i) => out.findIndex(g => g.where === f.where && g.message === f.message) === i);
}

interface Combo { tag: string, width: number, dark: boolean }
const COMBOS: Combo[] = [
  { tag: 'wide', width: 1280, dark: false },
  { tag: 'narrow', width: 400, dark: false },
  { tag: 'wide-dark', width: 1280, dark: true },
  { tag: 'narrow-dark', width: 400, dark: true },
];

interface Probe { overflowX: boolean, svgRight: number, viewport: number, clipped: string[] }

/** The page in headless Chrome: every screen at two widths and both themes; console errors, sideways scroll, clipped text. */
async function browserFindings(indexHtml: string, page: Page, shotsDir: string): Promise<{ findings: Finding[], shots: string[], chrome: string }> {
  const binary = findChrome();
  if (!binary) { throw new Error('no Chrome or Chromium found (set ILLUSTRATE_CHROME to a binary)'); }
  const session = await openSession(binary);
  const { cdp } = session;
  const findings: Finding[] = [];
  const shots: string[] = [];
  const errors = new Set<string>();
  try {
    await cdp.send('Page.enable');
    await cdp.send('Runtime.enable');
    await cdp.send('Log.enable');
    cdp.on('Runtime.exceptionThrown', (p) => { errors.add(String((p.exceptionDetails as { exception?: { description?: string }, text?: string })?.exception?.description ?? (p.exceptionDetails as { text?: string })?.text ?? 'exception')); });
    cdp.on('Runtime.consoleAPICalled', (p) => { if (p.type === 'error') { errors.add(String((p.args as Array<{ value?: unknown, description?: string }>)?.map(a => a.value ?? a.description).join(' '))); } });
    cdp.on('Log.entryAdded', (p) => {
      const e = p.entry as { level: string, text: string, url?: string };
      if (e.level === 'error' && !/fonts\.(?:googleapis|gstatic)\.com/.test(`${e.text} ${e.url ?? ''}`)) { errors.add(e.text); }
    });
    mkdirSync(shotsDir, { recursive: true });
    const url = `file://${indexHtml.startsWith('/') ? '' : '/'}${indexHtml.split('\\').join('/')}`;
    for (const combo of COMBOS) {
      await cdp.send('Emulation.setDeviceMetricsOverride', { width: combo.width, height: 800, deviceScaleFactor: 1, mobile: combo.width < 600 });
      await cdp.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value: combo.dark ? 'dark' : 'light' }, { name: 'prefers-reduced-motion', value: 'no-preference' }] });
      await cdp.send('Page.navigate', { url });
      await Bun.sleep(900);
      for (const s of page.screens) {
        await cdp.send('Runtime.evaluate', { expression: `location.hash = '#${s.id}'` });
        await Bun.sleep(Math.min(5000, 900 + 800 * (s.steps ?? 0)));
        const probe = await cdp.send('Runtime.evaluate', {
          returnByValue: true,
          expression: `(() => { const el = document.getElementById('s-${s.id}'); const svg = el && el.querySelector('.art svg'); const sr = svg ? svg.getBoundingClientRect() : { left: 0, right: 0, top: 0, bottom: 0 }; const clipped = svg ? [...svg.querySelectorAll('text')].filter(t => { const r = t.getBoundingClientRect(); return r.width > 0 && (r.left < sr.left - 2 || r.right > sr.right + 2 || r.top < sr.top - 2 || r.bottom > sr.bottom + 2); }).map(t => t.textContent.trim()).slice(0, 4) : []; return { overflowX: document.documentElement.scrollWidth > innerWidth + 1, svgRight: sr.right, viewport: innerWidth, clipped }; })()`,
        }) as { result: { value: Probe } };
        const p = probe.result.value;
        const where = `screen ${s.id}`;
        if (p.overflowX) { findings.push({ code: 'OVERFLOW_X', severity: 'error', where, message: `${combo.tag}: the page scrolls sideways`, fix: 'Narrow the drawing (viewBox 360 or less on a phone) or the wide element that sets the page width.' }); }
        if (p.svgRight > p.viewport + 1) { findings.push({ code: 'SVG_WIDER_THAN_VIEWPORT', severity: 'error', where, message: `${combo.tag}: the drawing is wider than the window`, fix: 'Use a smaller viewBox when `ctx.narrow`, or a kit diagram.' }); }
        if (p.clipped.length) { findings.push({ code: 'TEXT_CLIPPED_RENDER', severity: 'error', where, message: `${combo.tag}: text outside its drawing: ${p.clipped.map(c => `"${c}"`).join(', ')}`, fix: 'Shorten the label or give the drawing more room.' }); }
        const shot = await cdp.send('Page.captureScreenshot', { format: 'png' }) as { data: string };
        const file = join(shotsDir, `${s.id}-${combo.tag}.png`);
        writeFileSync(file, Buffer.from(shot.data, 'base64'));
        shots.push(file);
      }
    }
    for (const message of errors) { findings.push({ code: 'CONSOLE_ERROR', severity: 'error', where: 'page', message: message.slice(0, 300), fix: 'Fix the script error named in the message; check `draw`, `actions` and `controls` for the screen it names.' }); }
    return { findings, shots, chrome: binary };
  }
  finally {
    cdp.close();
    await session.close();
  }
}

/** Dedupes findings that repeat across the four browser combinations (same code, screen and message without the combo tag). */
function dedupe(list: Finding[]): Finding[] {
  const seen = new Set<string>();
  return list.filter((f) => {
    const key = `${f.code}|${f.where}|${f.message.replace(/^(?:wide|narrow)(?:-dark)?: /, '')}|${f.message.startsWith('narrow')}`;
    if (seen.has(key)) { return false; }
    seen.add(key);
    return true;
  });
}

export interface FinalizeOptions { out?: string, look?: string, browser?: boolean }

export async function finalize(file: string, opts: FinalizeOptions = {}): Promise<Receipt> {
  const receipt: Receipt = { ok: false, page: file, screens: 0, findings: [], browser: { ran: false, shots: 0 }, summary: '' };
  let indexHtml: string;
  let reportWarnings: string[];
  try {
    const built = await build(file, opts.out, opts.look);
    indexHtml = built.indexHtml;
    reportWarnings = built.report.warnings;
  }
  catch (err) {
    if (err instanceof PageError) {
      receipt.findings = [...err.report.errors.map(e => findingFrom(e, 'error')), ...err.report.warnings.map(w => findingFrom(w, 'warning'))];
    }
    else { receipt.findings = [{ code: 'BUILD_FAILED', severity: 'error', where: 'page', message: String(err instanceof Error ? err.message : err).slice(0, 400), fix: 'Fix the import or syntax error named in the message.' }]; }
    receipt.summary = `not built: ${receipt.findings.filter(f => f.severity === 'error').length} error(s)`;
    return receipt;
  }
  receipt.indexHtml = indexHtml;
  const page = await loadPage(file);
  receipt.screens = page.screens.length;
  checkPage(page);
  receipt.findings = [...reportWarnings.map(w => findingFrom(w, 'warning')), ...clipFindings(page)];

  if (opts.browser === false) { receipt.browser = { ran: false, reason: 'skipped with --no-browser', shots: 0 }; }
  else {
    try {
      const r = await browserFindings(indexHtml, page, join(dirname(indexHtml), 'shots'));
      receipt.findings.push(...dedupe(r.findings));
      receipt.browser = { ran: true, chrome: r.chrome, shotsDir: join(dirname(indexHtml), 'shots'), shots: r.shots.length };
    }
    catch (err) { receipt.browser = { ran: false, reason: `${err instanceof Error ? err.message : String(err)}; static checks only`, shots: 0 }; }
  }
  const errors = receipt.findings.filter(f => f.severity === 'error').length;
  const warnings = receipt.findings.length - errors;
  receipt.ok = errors === 0;
  receipt.summary = `${receipt.ok ? 'ok' : 'needs fixes'}: ${errors} error(s), ${warnings} warning(s); browser ${receipt.browser.ran ? `checked ${receipt.browser.shots} screenshots` : `not run (${receipt.browser.reason})`}`;
  writeFileSync(join(dirname(indexHtml), 'receipt.json'), JSON.stringify(receipt, null, 2));
  return receipt;
}
