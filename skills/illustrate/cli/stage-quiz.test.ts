import type { Page, Question, Screen } from './page.ts';
// Static checks of the stage and the quiz, the inverse preset and the mockup word rule. The browser side: stage-quiz.e2e.test.ts.
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, describe, expect, test } from 'bun:test';
import { build, loadPage } from './build.ts';
import { checkPage, countWords, PRESETS } from './page.ts';
import { SKILL_DIR } from './paths.ts';

const temp = mkdtempSync(join(tmpdir(), 'illustrate-stage-'));
afterAll(() => rmSync(temp, { recursive: true, force: true }));

const drawing = (body = '') => `<svg viewBox="0 0 360 200" aria-label="a box">${body}</svg>`;
const screen = (id: string, role?: string, over: Partial<Screen> = {}): Screen => ({ id, role, title: 'A title', draw: () => drawing(), ...over });
const page = (first: Partial<Screen> = {}): Page => ({ lang: 'en', preset: 'concept', title: 'T', source: 'Invented', screens: [screen('a', 'metaphor', first), screen('b', 'rule'), screen('c', 'case'), screen('d', 'limit')] });
const errors = (p: Page) => checkPage(p).errors.join('\n');
const quiz = (q: Question | Question[], over: Partial<Screen> = {}) => page({ quiz: q, ...over });

const opts = [{ label: 'Right', ok: true, feedback: 'because' }, { label: 'Wrong', feedback: 'not that' }];

describe('stage and quiz checks', () => {
  test('valid quizzes of every kind pass', () => {
    const all: Question[] = [
      { prompt: 'Q', options: opts },
      { kind: 'scenario', situation: 'A case', prompt: 'Q', options: opts },
      { kind: 'order', prompt: 'Q', items: ['a', 'b', 'c'] },
      { kind: 'point', prompt: 'Q', hits: { x: { ok: true, feedback: 'f' }, y: { feedback: 'g' } } },
      { kind: 'fill', prompt: 'Q', slots: { s: 'A' }, distractors: ['B'], feedback: { A: 'a', B: 'b' }, draw: () => drawing('<g data-slot="s"/>') },
    ];
    expect(errors(quiz(all.slice(0, 3), { stage: true }))).toBe('');
    expect(errors(quiz(all.slice(3), { draw: () => drawing('<g data-hit="x"/><g data-hit="y"/>') }))).toBe('');
  });

  test.each([
    ['no right option', { prompt: 'Q', options: [{ label: 'a', feedback: 'x' }, { label: 'b', feedback: 'y' }] }, 'exactly one option with ok: true'],
    ['two right options', { prompt: 'Q', options: [{ label: 'a', ok: true, feedback: 'x' }, { label: 'b', ok: true, feedback: 'y' }] }, 'exactly one option with ok: true'],
    ['an option without a reason', { prompt: 'Q', options: [{ label: 'a', ok: true, feedback: 'x' }, { label: 'b', feedback: '' }] }, 'feedback that says why'],
    ['an option that points at others', { prompt: 'Q', options: [{ label: 'a', ok: true, feedback: 'x' }, { label: 'All of the above', feedback: 'y' }] }, 'points at other options'],
    ['an option "A and B"', { prompt: 'Q', options: [{ label: 'a', ok: true, feedback: 'x' }, { label: 'B and C', feedback: 'y' }] }, 'points at other options'],
    ['a scenario without a situation', { kind: 'scenario', prompt: 'Q', options: opts }, 'needs a situation'],
    ['too few order items', { kind: 'order', prompt: 'Q', items: ['a', 'b'] }, '3 to 7 items'],
    ['a point hit missing from the drawing', { kind: 'point', prompt: 'Q', hits: { nope: { ok: true, feedback: 'f' }, y: { feedback: 'g' } } }, 'data-hit="nope"'],
    ['a point without a right hit', { kind: 'point', prompt: 'Q', hits: { a: { feedback: 'f' }, b: { feedback: 'g' } } }, 'exactly one hit with ok: true'],
    ['a fill without distractors', { kind: 'fill', prompt: 'Q', slots: { s: 'A' }, feedback: { A: 'a' }, draw: () => drawing('<g data-slot="s"/>') }, 'at least one distractor'],
    ['a fill label without a reason', { kind: 'fill', prompt: 'Q', slots: { s: 'A' }, distractors: ['B'], feedback: { A: 'a' }, draw: () => drawing('<g data-slot="s"/>') }, 'feedback is missing for the label "B"'],
    ['a fill drawing without the slot', { kind: 'fill', prompt: 'Q', slots: { s: 'A' }, distractors: ['B'], feedback: { A: 'a', B: 'b' }, draw: () => drawing() }, 'data-slot="s"'],
    ['a fill drawing too wide for a phone', { kind: 'fill', prompt: 'Q', slots: { s: 'A' }, distractors: ['B'], feedback: { A: 'a', B: 'b' }, draw: () => '<svg viewBox="0 0 800 200" aria-label="a"><g data-slot="s"/></svg>' }, 'on a phone'],
    ['an unknown kind', { kind: 'nope' as never, prompt: 'Q' }, 'kind must be one of'],
    ['markup that runs', { prompt: 'Q <script>x()</script>', options: opts }, '<script>'],
  ] as [string, Question, string][])('rejects %s', (_name, q, message) => {
    expect(errors(quiz(q))).toContain(message);
  });

  test('more than three questions, or none, is an error', () => {
    const q: Question = { prompt: 'Q', options: opts };
    expect(errors(quiz([q, q, q, q]))).toContain('3 or fewer');
    expect(errors(quiz([]))).toContain('at least one question');
  });

  test('Spanish quiz text with opening marks fails like the rest of the page', () => {
    const p = quiz({ prompt: '¿Qué pasa?', options: opts });
    p.lang = 'es';
    expect(errors(p)).toContain('opening');
  });
});

describe('inverse preset and mockup words', () => {
  test('inverse needs problem, solution, tradeoff in order', () => {
    expect(PRESETS.inverse.roles).toEqual(['problem', 'solution', 'tradeoff']);
    const p: Page = { lang: 'en', preset: 'inverse', title: 'T', source: 'Invented', screens: [screen('a', 'problem'), screen('b', 'tradeoff'), screen('c', 'solution')] };
    expect(errors(p)).toContain('needs screens with role problem, solution, tradeoff');
    p.screens = [screen('a', 'problem'), screen('b', 'solution'), screen('c', 'tradeoff')];
    expect(errors(p)).toBe('');
  });

  test('mockup text (class mk) is chrome: it is not counted as page copy', () => {
    const copy = '<text x="1" y="20">one two three</text>';
    const chrome = `<text x="1" y="40" class="mk start">${'word '.repeat(80)}</text>`;
    const p = page({ draw: () => drawing(copy + chrome) });
    expect(checkPage(p).errors).toEqual([]);
    expect(checkPage(p).words.a).toBeLessThan(10);
    expect(countWords(copy + chrome)).toBeGreaterThan(80);
  });
});

describe('example pages', () => {
  for (const name of ['inverse.page.js', 'mockup-github.page.js']) {
    test(`${name} passes with no overlap warning and builds an offline page`, async () => {
      const file = join(SKILL_DIR, 'examples', name);
      const report = checkPage(await loadPage(file));
      expect(report.errors).toEqual([]);
      expect(report.warnings.filter(w => w.includes('overlaps'))).toEqual([]);
      const { indexHtml } = await build(file, join(temp, name));
      const html = readFileSync(indexHtml, 'utf8');
      expect(html).not.toMatch(/(?:src|href)="https?:/);
      const markup = html.replace(/<(script|style)\b[\s\S]*?<\/\1>/g, '');
      expect(markup).toContain('data-stage-open');
      expect(markup).toContain('data-quiz-open');
    });
  }

  test('the mockup page uses all five quiz formats', async () => {
    const p = await loadPage(join(SKILL_DIR, 'examples', 'mockup-github.page.js'));
    const kinds = new Set(p.screens.flatMap(s => [s.quiz ?? []].flat()).map(q => q.kind ?? 'choice'));
    expect([...kinds].toSorted()).toEqual(['choice', 'fill', 'order', 'point', 'scenario']);
  });

  test('a page without stage or quiz carries no stage or quiz controls', async () => {
    const { indexHtml } = await build(join(SKILL_DIR, 'examples', 'concept.page.js'), join(temp, 'plain'));
    const html = readFileSync(indexHtml, 'utf8').replace(/<(script|style)\b[\s\S]*?<\/\1>/g, '');
    expect(html).not.toContain('data-stage-open');
    expect(html).not.toContain('data-quiz-open');
    expect(html).not.toContain('class="stage-bar"');
  });
});

describe('new --preset inverse', () => {
  test('copies the inverse starting page, whose roles are in order', async () => {
    const p = Bun.spawn(['bun', join(import.meta.dir, 'index.ts'), 'new', 'why-flags', '--preset', 'inverse'], { stdout: 'pipe', stderr: 'pipe', env: { ...process.env, ILLUSTRATE_HOME: join(temp, 'home') } });
    const out = (await new Response(p.stdout).text()).trim();
    expect(await p.exited).toBe(0);
    const src = readFileSync(out, 'utf8');
    expect(src).toContain('preset: \'inverse\'');
    expect([...src.matchAll(/role: '(\w+)'/g)].map(m => m[1])).toEqual(['problem', 'solution', 'tradeoff']);
  });
});
