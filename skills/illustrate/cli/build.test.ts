import type { Page, Screen } from './page.ts';
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, describe, expect, test } from 'bun:test';
import strings from '../engine/strings.json';
import { build, defaultOutDir, PageError, withSchemeFallback } from './build.ts';
import { gallery } from './gallery.ts';
import { checkPage, countWords, LOOKS, overlapWarnings, resolveLook } from './page.ts';
import { isInside, SKILL_DIR, slugify } from './paths.ts';
import { checkScroll, SCROLL_TEMPLATE } from './scroll.ts';

const temp = mkdtempSync(join(tmpdir(), 'illustrate-test-'));
afterAll(() => rmSync(temp, { recursive: true, force: true }));

const cli = join(import.meta.dir, 'index.ts');
const example = join(SKILL_DIR, 'examples', 'concept.page.js');

async function run(args: string[], home = join(temp, 'home'), cwd = temp) {
  const p = Bun.spawn(['bun', cli, ...args], { cwd, stdout: 'pipe', stderr: 'pipe', env: { ...process.env, ILLUSTRATE_HOME: home } });
  const [stdout, stderr] = await Promise.all([new Response(p.stdout).text(), new Response(p.stderr).text()]);
  return { code: await p.exited, stdout: stdout.trim(), stderr };
}

const drawing = (body = '') => `<svg viewBox="0 0 360 200" aria-label="a box">${body}</svg>`;
const screen = (id: string, role?: string, over: Partial<Screen> = {}): Screen => ({ id, role, title: 'A title', draw: () => drawing(), ...over });
function page(first: Partial<Screen> = {}, over: Partial<Page> = {}): Page {
  return { lang: 'en', preset: 'concept', title: 'T', source: 'Invented', screens: [screen('a', 'metaphor', first), screen('b', 'rule'), screen('c', 'case'), screen('d', 'limit')], ...over };
}
const errors = (p: Page) => checkPage(p).errors.join('\n');

describe('text overlap lint', () => {
  const t = (x: number, y: number, label: string, cls = '') => `<text x="${x}" y="${y}"${cls ? ` class="${cls}"` : ''}>${label}</text>`;

  test('warns when two centered labels share a left edge', () => {
    expect(overlapWarnings(drawing(t(20, 40, 'Orders queue') + t(20, 44, 'Payments'))).length).toBe(1);
    expect(checkPage(page({ draw: () => drawing(t(20, 40, 'Orders queue') + t(20, 44, 'Payments')) })).warnings.join()).toContain('add class="start"');
  });

  test('stays quiet for stacked, distant or left-aligned labels, and never fails the build', () => {
    expect(overlapWarnings(drawing(t(100, 40, 'Orders') + t(100, 80, 'Payments')))).toEqual([]);
    expect(overlapWarnings(drawing(t(40, 40, 'Orders') + t(300, 40, 'Payments')))).toEqual([]);
    expect(overlapWarnings(drawing(t(20, 40, 'Orders queue', 'start') + t(20, 80, 'Payments', 'start')))).toEqual([]);
    expect(errors(page({ draw: () => drawing(t(20, 40, 'Orders queue') + t(20, 44, 'Payments')) }))).toBe('');
  });
});

describe('page checks', () => {
  test('a minimal concept page passes', () => {
    expect(checkPage(page())).toMatchObject({ errors: [], warnings: [] });
  });

  test('words: warns past the goal, fails past the cap, counts drawing and controls', () => {
    const words = (n: number) => Array.from({ length: n }, () => 'word').join(' ');
    expect(checkPage(page({ say: words(30) })).warnings.join()).toContain('the goal is 25');
    expect(errors(page({ say: words(20), draw: () => drawing(`<text>${words(20)}</text>`), controls: () => [{ do: 'reset', label: words(10) }] }))).toContain('the cap is 45');
    expect(countWords('<text>one</text><text>two</text> &mdash; <path d="M0 0"/>')).toBe(2);
  });

  test('the state after an action is checked too', () => {
    const long: Partial<Screen> = { state: { on: false }, actions: { go: (s) => { s.on = true; } }, draw: ({ state }) => drawing(state.on ? '<text font-size="9">x</text>' : '') };
    expect(errors(page(long))).toContain('font-size 9');
  });

  test.each([
    ['a wide phone drawing', { draw: () => '<svg viewBox="0 0 800 200" aria-label="a"></svg>' }, 'on a phone'],
    ['no label', { draw: () => '<svg viewBox="0 0 360 200"></svg>' }, 'aria-label'],
    ['an unknown action', { draw: () => drawing('<g data-do="nope"/>') }, '"nope" has no entry'],
    ['an unknown panel', { draw: () => drawing('<g data-open="nope"/>') }, 'data-open="nope"'],
    ['a traveller without a path', { draw: () => drawing('<g data-travel="nope"/>') }, 'data-travel="nope"'],
    ['a step that never comes', { draw: () => drawing('<g data-step="2"/>') }, 'outside steps'],
    ['a broken jump target', { draw: () => drawing('<g data-jump="missing"/>') }, 'jump target "missing"'],
    ['a broken control jump', { controls: () => [{ do: 'jump', value: 'missing', label: 'Go' }] }, 'jump target "missing"'],
    ['an incomplete check', { check: { prompt: 'Q', options: [{ label: 'Only one', feedback: 'x' }] } }, 'at least 2 options'],
    ['an empty bot string', { bot: '   ' }, 'bot must be'],
    ['an empty bot array', { bot: [] }, 'bot must be'],
    ['a script inside bot', { bot: '<script>x()</script>' }, '<script>'],
    ['SMIL animation', { draw: () => drawing('<animateMotion dur="1s"/>') }, 'reduced motion'],
    ['an external image', { more: '<img src="https://example.com/a.png">' }, 'external resource'],
    ['a handler', { more: '<b onclick="x()">x</b>' }, 'on* handler'],
    ['buttons under role=img', { draw: () => '<svg viewBox="0 0 360 1" role="img" aria-label="a"><g data-do="reset"/></svg>' }, 'role="img"'],
    ['a throwing draw', { draw: () => { throw new Error('boom'); } }, 'boom'],
  ] as [string, Partial<Screen>, string][])('rejects %s', (_name, over, message) => {
    expect(errors(page(over))).toContain(message);
  });

  test('valid built-in actions (reset, replay, jump) and check pass', () => {
    const p = page({
      controls: () => [{ do: 'replay', label: 'Replay' }, { do: 'jump', value: 'b', label: 'Jump' }],
      check: {
        prompt: 'What happens on retry?',
        options: [
          { label: 'Charges twice', ok: false, feedback: 'No, the key deduplicates it.' },
          { label: 'Charges once', ok: true, feedback: 'Yes, same key returns stored receipt.' },
        ],
      },
    });
    expect(checkPage(p).errors).toEqual([]);
  });

  test('Spanish closes questions only, also in panels, check feedback and bot', () => {
    const p = page({ panels: { k: '¿Si?' } }, { lang: 'es' });
    expect(errors(p)).toContain('opening marks');
    const p2 = page({ check: { prompt: 'Prueba', options: [{ label: 'A', feedback: '¡Bien!' }, { label: 'B', feedback: 'No' }] } }, { lang: 'es' });
    expect(errors(p2)).toContain('opening marks');
    const p3 = page({ bot: ['Todo bien', '¿Seguro?'] }, { lang: 'es' });
    expect(errors(p3)).toContain('opening marks');
    expect(errors({ ...p, lang: 'en' })).toBe('');
  });

  test('preset roles must be present and in order for concept, system, procedure, pitch', () => {
    expect(errors(page({}, { screens: [screen('a', 'rule'), screen('b', 'metaphor'), screen('c', 'case'), screen('d', 'limit')] }))).toContain('"rule" is missing or out of place');
    expect(errors(page({}, { preset: 'nope' }))).toContain('preset must be one of');
    const pitchPage: Page = {
      lang: 'en',
      preset: 'pitch',
      title: 'Pitch',
      source: 'Invented',
      screens: [screen('a', 'problem'), screen('b', 'idea'), screen('c', 'proof'), screen('d', 'decision')],
    };
    expect(checkPage(pitchPage).errors).toEqual([]);
  });

  test('legacy look aliases resolve cleanly', () => {
    expect(resolveLook('ink')).toBe('editorial');
    expect(resolveLook('clay')).toBe('mentor');
    expect(resolveLook('signal')).toBe('executive');
    expect(checkPage(page({}, { look: 'signal' })).errors).toEqual([]);
  });

  test('source is required', () => {
    expect(errors(page({}, { source: '' }))).toContain('source is missing');
  });

  test('both languages carry the same interface strings, and Spanish has no opening marks', () => {
    expect(Object.keys(strings.es)).toEqual(Object.keys(strings.en));
    expect(JSON.stringify(strings.es)).not.toMatch(/[¿¡]/);
  });
});

/** WCAG relative luminance contrast of two #rrggbb colours. */
function contrast(a: string, b: string): number {
  const lum = (hex: string) => {
    const [r, g, bl] = [1, 3, 5].map(i => Number.parseInt(hex.slice(i, i + 2), 16) / 255).map(c => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
    return 0.2126 * r + 0.7152 * g + 0.0722 * bl;
  };
  const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

describe.each([...LOOKS])('look %s', (look) => {
  const css = readFileSync(join(SKILL_DIR, 'engine', 'looks', `${look}.css`), 'utf8');
  const tokens = new Map([...css.matchAll(/--([\w-]+): light-dark\((#\w{6}), (#\w{6})\)/g)].map(m => [m[1], [m[2], m[3]]]));

  test.each([0, 1])('text colours reach 4.5:1 (theme %i)', (theme) => {
    const color = (name: string) => tokens.get(name)![theme];
    for (const fg of ['ink', 'mute', 'acc', 'ok', 'warn', 'bad']) {
      for (const bg of ['bg', 'card']) { expect([fg, bg, contrast(color(fg), color(bg)) >= 4.5]).toEqual([fg, bg, true]); }
    }
    expect(contrast(color('on-acc'), color('acc'))).toBeGreaterThanOrEqual(4.5);
    expect(contrast(color('ink'), color('soft'))).toBeGreaterThanOrEqual(4.5);
  });
});

describe('output', () => {
  test('the example builds into one file with no requests, scroll-first without hidden screens', async () => {
    const { indexHtml, report } = await build(example, join(temp, 'example'));
    expect(report.errors).toEqual([]);
    expect(report.warnings).toEqual([]);
    const html = readFileSync(indexHtml, 'utf8');
    expect(html).toStartWith('<!doctype html>\n<html lang="es">');
    expect(html).not.toMatch(/(src|href)="https?:|url\(\s*["']?https?:|@import/);
    expect(html).toContain('id="i-person"');
    expect(html).toContain('id="i-rocket"');
    expect(html).toContain('id="i-guide-bot"');
    expect(html).toContain('class="bot-wrap"');
    expect(html).toContain('id="toggle-bot"');
    expect(html).toContain('prefers-reduced-motion');
    expect(html).toContain('id="keys"');
    expect(html).not.toContain('aria-labelledby="h-ascensor" hidden>');
    expect(readdirSync(join(temp, 'example'))).toEqual(['index.html']);
  });

  test('a page that does not pass writes nothing', async () => {
    const file = join(temp, 'bad.page.js');
    writeFileSync(file, 'export default { lang: "en" };');
    expect(await build(file, join(temp, 'bad')).catch((e: unknown) => e)).toBeInstanceOf(PageError);
    expect(existsSync(join(temp, 'bad'))).toBe(false);
  });

  test('never writes into the skill folder, and never defaults to the folder of a page outside the root', async () => {
    expect(String(await build(example, join(SKILL_DIR, 'examples')).catch((e: unknown) => e))).toContain('inside the skill folder');
    expect(isInside(defaultOutDir(join(temp, 'x', 'page.js')), temp)).toBe(false);
  });

  test.each(['system', 'procedure', 'pitch'])('new --preset %s starts from a page that builds', async (preset) => {
    const home = join(temp, `home-${preset}`);
    const made = await run(['new', 'x', '--preset', preset], home, temp);
    const built = await run(['build', join(made.stdout, '..')], home, temp);
    expect(built.code).toBe(0);
  });

  test('new, presets, and build land under ILLUSTRATE_HOME and leave cwd alone', async () => {
    const home = join(temp, 'cli-home');
    const cwd = mkdtempSync(join(temp, 'cwd-'));
    const listed = await run(['presets'], home, cwd);
    expect(listed.code).toBe(0);
    expect(listed.stdout).toContain('executive');
    expect(listed.stdout).toContain('developer');
    expect(listed.stdout).toContain('mentor');
    expect(listed.stdout).toContain('playful');

    const made = await run(['new', 'Mi Página!', '--look', 'developer'], home, cwd);
    expect(made.code).toBe(0);
    expect(made.stdout).toMatch(/cli-home\/\d{4}-\d\d-\d\d-mi-pagina\/page\.js$/);
    const built = await run(['build', join(made.stdout, '..'), '--style', 'playful'], home, cwd);
    expect(built.stderr).toBe('');
    expect(built.stdout).toBe(join(made.stdout, '..', 'index.html'));
    expect(readdirSync(cwd)).toEqual([]);
    expect((await run(['new', 'Mi Página!'], home, cwd)).code).toBe(1);
  });

  test('usage errors exit 2, failures exit 1', async () => {
    expect((await run([])).code).toBe(2);
    expect((await run(['nope'])).code).toBe(2);
    expect((await run(['build', 'x', '--bogus'])).code).toBe(2);
    expect((await run(['build', join(temp, 'missing.js')])).code).toBe(1);
    expect((await run(['build', example, '--look', 'nope'])).code).toBe(1);
  });

  test('slugs', () => {
    expect(slugify(' Qué es: la Idempotencia? ')).toBe('que-es-la-idempotencia');
  });
});

describe('browser compatibility', () => {
  test('light-dark() pairs also ship as plain values, and the modern form sits behind @supports', () => {
    const css = withSchemeFallback(':root {\n  --bg: light-dark(#ffffff, #000000);\n  --head: serif;\n}\n');
    expect(css).toContain('--head: serif;');
    expect(css).toContain(':root { --bg: #ffffff; }');
    expect(css).toContain('@media (prefers-color-scheme: dark) { :root:not([data-theme="light"]) { --bg: #000000; } }');
    expect(css).toMatch(/@supports \(color: light-dark\(#000, #fff\)\) \{[\s\S]*--bg: light-dark\(#ffffff, #000000\);/);
  });

  test('only the folio look fetches fonts, with its local fallbacks kept', async () => {
    const { indexHtml } = await build(example, join(temp, 'folio'), 'folio');
    const html = readFileSync(indexHtml, 'utf8');
    expect(html).toContain('<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Newsreader');
    expect(html).toContain('Newsreader, "Iowan Old Style"');
    const plain = readFileSync((await build(example, join(temp, 'plain'))).indexHtml, 'utf8');
    expect(plain).not.toContain('fonts.googleapis.com');
  });

  test('every page declares both schemes and applies a saved theme before paint', async () => {
    const { indexHtml } = await build(example, join(temp, 'compat'));
    const html = readFileSync(indexHtml, 'utf8');
    expect(html).toContain('<meta name="color-scheme" content="light dark">');
    expect(html.indexOf('localStorage.getItem(\'illustrate-theme\')')).toBeLessThan(html.indexOf('<body>'));
    expect(html).toContain('@supports (color: light-dark(#000, #fff))');
  });
});

describe('scroll template', () => {
  test('the template and the Harness example pass the check', () => {
    expect(checkScroll(readFileSync(SCROLL_TEMPLATE, 'utf8'))).toEqual([]);
    expect(checkScroll(readFileSync(join(SKILL_DIR, 'examples', 'scroll.harness.html'), 'utf8'))).toEqual([]);
  });

  test('the check catches the usual breakage', () => {
    const base = readFileSync(SCROLL_TEMPLATE, 'utf8');
    const has = (html: string, text: string) => checkScroll(html).join('\n').includes(text);
    expect(has(base.replace('"skip":"Saltar al contenido",', ''), 'missing in es')).toBe(true);
    expect(has(base.replace('data-k="brand"', 'data-k="nope"'), 'no entry in the dictionary')).toBe(true);
    expect(has(base.replace('</head>', '<link rel="stylesheet" href="https://x.test/a.css"></head>'), 'external resource')).toBe(true);
    expect(has(base.replace('</head>', '<script src="https://x.test/a.js"></script></head>'), 'script src')).toBe(true);
    expect(has(base, 'external resource')).toBe(false);
    // plain navigation links are allowed
    expect(has(base.replace('</main>', '<a href="https://example.test/" target="_blank" rel="noopener">x</a></main>'), 'external resource')).toBe(false);
    expect(has(base.replace('"Tu título"', '"¿Tu título?"'), 'closes questions')).toBe(true);
    expect(has(base.replace('<h1 ', '<h2 '), 'exactly one <h1>')).toBe(true);
  });

  test('the template loads the Google Fonts it names, with real fallbacks', () => {
    const html = readFileSync(SCROLL_TEMPLATE, 'utf8');
    expect(html).toContain('href="https://fonts.googleapis.com/css2?family=Newsreader');
    expect(html).toContain('display=swap');
    expect(html).toContain('<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>');
    expect(html).toContain('Newsreader,"Iowan Old Style"');
    expect(html).toContain('"IBM Plex Sans",system-ui');
    expect(html).toContain('<meta name="claude:search"');
  });

  test('the template ships the command palette, keyboard-first and phone-friendly', () => {
    const html = readFileSync(SCROLL_TEMPLATE, 'utf8');
    expect(html).toContain('<dialog class="pal" id="palette" closedby="any"');
    expect(html).toContain('aria-keyshortcuts="Control+K Meta+K /"');
    expect(html).toContain('role="combobox"');
    expect(html).toContain('id="bSearch"');
    expect(html).toContain('k0===\'/\'');
    expect(html).toContain('CSS.highlights');
  });

  test('keys listed in enOnly may be missing in es, others may not', () => {
    const base = readFileSync(SCROLL_TEMPLATE, 'utf8');
    const without = base.replace('"skip":"Saltar al contenido",', '');
    expect(checkScroll(without).join()).toContain('missing in es');
    const allowed = without.replace(/\n \}\n\}\n<\/script>/, '\n },\n "enOnly": ["skip"]\n}\n</script>');
    expect(checkScroll(allowed).join()).not.toContain('missing in es');
  });

  test('new --format scroll copies the template under the output root, check passes', async () => {
    const home = join(temp, 'scroll-home');
    const made = await run(['new', 'Mi Doc', '--format', 'scroll'], home);
    expect(made.code).toBe(0);
    expect(made.stdout).toMatch(/scroll-home\/\d{4}-\d\d-\d\d-mi-doc\/index\.html$/);
    expect((await run(['check', made.stdout], home)).code).toBe(0);
  });
});

describe('hologram look and gallery', () => {
  const page = join(SKILL_DIR, 'examples', 'kit.page.js');

  test('the HUD layer is bundled only for hologram, which opens dark', async () => {
    const out = join(temp, 'holo');
    const holo = readFileSync((await build(page, out, 'hologram')).indexHtml, 'utf8');
    expect(holo).toContain('holo-telemetry');
    expect(holo).toContain('dataset.theme=\'dark\'');
    expect(readFileSync((await build(page, out, 'developer')).indexHtml, 'utf8')).not.toContain('holo-telemetry');
  });

  test('gallery writes one file per look and an index that links each', async () => {
    const out = join(temp, 'gallery');
    const index = readFileSync((await gallery(page, out)).indexHtml, 'utf8');
    expect(readdirSync(out).sort()).toEqual([...LOOKS.map(l => `${l}.html`), 'index.html'].sort());
    for (const look of LOOKS) { expect(index).toContain(`href="${look}.html"`); }
  });
});
