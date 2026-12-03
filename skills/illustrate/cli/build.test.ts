import type { Page, Screen } from './page.ts';
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, describe, expect, test } from 'bun:test';
import strings from '../engine/strings.json';
import { build, defaultOutDir, PageError } from './build.ts';
import { checkPage, countWords, LOOKS } from './page.ts';
import { isInside, SKILL_DIR, slugify } from './paths.ts';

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
    ['SMIL animation', { draw: () => drawing('<animateMotion dur="1s"/>') }, 'reduced motion'],
    ['an external image', { more: '<img src="https://example.com/a.png">' }, 'external resource'],
    ['a handler', { more: '<b onclick="x()">x</b>' }, 'on* handler'],
    ['buttons under role=img', { draw: () => '<svg viewBox="0 0 360 1" role="img" aria-label="a"><g data-do="reset"/></svg>' }, 'role="img"'],
    ['a throwing draw', { draw: () => { throw new Error('boom'); } }, 'boom'],
  ] as [string, Partial<Screen>, string][])('rejects %s', (_name, over, message) => {
    expect(errors(page(over))).toContain(message);
  });

  test('Spanish closes questions only, also in panels', () => {
    const p = page({ panels: { k: '¿Si?' } }, { lang: 'es' });
    expect(errors(p)).toContain('opening marks');
    expect(errors({ ...p, lang: 'en' })).toBe('');
  });

  test('preset roles must be present and in order, and later presets are refused', () => {
    expect(errors(page({}, { screens: [screen('a', 'rule'), screen('b', 'metaphor'), screen('c', 'case'), screen('d', 'limit')] }))).toContain('"rule" is missing or out of place');
    expect(errors(page({}, { preset: 'system' }))).toContain('preset must be one of concept');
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
  test('the example builds into one file with no requests, in both languages of the shell', async () => {
    const { indexHtml, report } = await build(example, join(temp, 'example'));
    expect(report.errors).toEqual([]);
    expect(report.warnings).toEqual([]);
    const html = readFileSync(indexHtml, 'utf8');
    expect(html).toStartWith('<!doctype html>\n<html lang="es">');
    expect(html).not.toMatch(/(src|href)="https?:|url\(\s*["']?https?:|@import/);
    expect(html).toContain('id="i-person"');
    expect(html).toContain('prefers-reduced-motion');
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

  test('new then build lands under ILLUSTRATE_HOME and leaves the cwd alone', async () => {
    const home = join(temp, 'cli-home');
    const cwd = mkdtempSync(join(temp, 'cwd-'));
    const made = await run(['new', 'Mi Página!'], home, cwd);
    expect(made.code).toBe(0);
    expect(made.stdout).toMatch(/cli-home\/\d{4}-\d\d-\d\d-mi-pagina\/page\.js$/);
    const built = await run(['build', join(made.stdout, '..'), '--look', 'clay'], home, cwd);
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
