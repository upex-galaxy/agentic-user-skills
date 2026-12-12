import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, describe, expect, test } from 'bun:test';
import { findChrome, systemChromePaths } from './chrome.ts';
import { clippedText, finalize, findingFrom } from './finalize.ts';
import { SKILL_DIR } from './paths.ts';

const tmp = mkdtempSync(join(tmpdir(), 'illustrate-finalize-'));
afterAll(() => rmSync(tmp, { recursive: true, force: true }));

describe('rule codes', () => {
  const cases: Array<[string, string]> = [
    ['screen a: 50 visible words, the cap is 45: move detail into more', 'WORDS_OVER_CAP'],
    ['screen a: 30 visible words, the goal is 25', 'WORDS_OVER_GOAL'],
    ['screen a: text "x" overlaps "y": text is centered by default', 'TEXT_OVERLAP'],
    ['screen a: on a phone the viewBox is 500 wide, the limit is 360: redraw it when ctx.narrow', 'NARROW_VIEWBOX'],
    ['screen a: font-size 9 in the drawing, the minimum is 13', 'FONT_TOO_SMALL'],
    ['screen a: data-step="3" is outside steps: 1', 'STEP_RANGE'],
    ['screen a: the <svg> needs a viewBox', 'SVG_ATTRS'],
    ['screen a: jump target "zzz" names no screen id', 'BAD_JUMP'],
    ['screen a: "go" has no entry in actions', 'MISSING_HANDLER'],
    ['preset concept: needs screens with role metaphor, rule, case, limit in that order; "rule" is missing or out of place', 'ROLES_MISSING'],
    ['Spanish text closes questions and exclamations only: remove the opening marks', 'SPANISH_MARKS'],
    ['screen a: rendering throws: boom', 'DRAW_THROWS'],
    ['screen a: an external resource: the page makes no requests', 'FORBIDDEN_MARKUP'],
    ['something new', 'BUILD_ERROR'],
  ];
  for (const [message, code] of cases) {
    test(`${code}`, () => {
      const f = findingFrom(message, 'error');
      expect(f.code).toBe(code);
      expect(f.fix.length).toBeGreaterThan(10);
    });
  }

  test('the screen goes to `where` and out of the message', () => {
    const f = findingFrom('screen intro: 50 visible words, the cap is 45', 'error');
    expect(f.where).toBe('screen intro');
    expect(f.message).toBe('50 visible words, the cap is 45');
  });
});

describe('clippedText', () => {
  test('finds text outside the viewBox and keeps the rest', () => {
    const svg = '<svg viewBox="0 0 100 50"><text x="50" y="20">ok</text><text x="50" y="20">far too long to fit in here</text><text x="5" y="20" class="start">fits?</text></svg>';
    expect(clippedText(svg)).toEqual(['far too long to fit in here']);
  });
});

describe('finalize without a browser', () => {
  test('a good page: ok, a receipt file, the browser said not run', async () => {
    const r = await finalize(join(SKILL_DIR, 'examples/forms/steps.page.js'), { out: join(tmp, 'ok'), browser: false });
    expect(r.ok).toBe(true);
    expect(r.screens).toBe(4);
    expect(r.browser.ran).toBe(false);
    expect((JSON.parse(readFileSync(join(tmp, 'ok', 'receipt.json'), 'utf8')) as { ok: boolean }).ok).toBe(true);
  });

  test('a bad page: not built, findings carry codes and fixes', async () => {
    const file = join(tmp, 'bad.page.js');
    writeFileSync(file, 'export default { lang: \'en\', preset: \'concept\', title: \'T\', source: \'x\', screens: [{ id: \'a\', role: \'metaphor\', title: \'A\', say: \'one two three \'.repeat(20), draw: () => \'<svg viewBox="0 0 500 100" aria-label="x"><text x="5" y="20">hi</text></svg>\' }] };');
    const r = await finalize(file, { out: join(tmp, 'bad'), browser: false });
    expect(r.ok).toBe(false);
    expect(r.indexHtml).toBeUndefined();
    const codes = r.findings.map(f => f.code);
    expect(codes).toContain('WORDS_OVER_CAP');
    expect(codes).toContain('NARROW_VIEWBOX');
    expect(codes).toContain('ROLES_MISSING');
  });

  test('a page that does not bundle is a BUILD_FAILED finding, not a crash', async () => {
    const file = join(tmp, 'broken.page.js');
    writeFileSync(file, 'export default {{{');
    const r = await finalize(file, { out: join(tmp, 'broken'), browser: false });
    expect(r.ok).toBe(false);
    expect(r.findings[0].code).toBe('BUILD_FAILED');
  });

  test('a label that runs outside its drawing is a TEXT_CLIPPED warning', async () => {
    const file = join(tmp, 'clip.page.js');
    writeFileSync(file, `const svg = () => '<svg viewBox="0 0 120 60" role="group" aria-label="x"><text x="60" y="30">this label is far wider than the drawing</text></svg>';
export default { lang: 'en', preset: 'concept', title: 'T', source: 'x', screens: ['metaphor', 'rule', 'case', 'limit'].map(role => ({ id: role, role, title: 'A', draw: svg })) };`);
    const r = await finalize(file, { out: join(tmp, 'clip'), browser: false });
    expect(r.ok).toBe(true);
    expect(r.findings.some(f => f.code === 'TEXT_CLIPPED')).toBe(true);
  });
});

describe('chrome lookup', () => {
  test('ILLUSTRATE_CHROME must exist and wins; macOS and Windows paths are listed', () => {
    expect(() => findChrome({ ILLUSTRATE_CHROME: '/no/such/chrome' })).toThrow('does not exist');
    expect(findChrome({ ILLUSTRATE_CHROME: process.execPath })).toBe(process.execPath);
    expect(systemChromePaths('darwin', {}, '/h')[1]).toBe('/h/Applications/Google Chrome.app/Contents/MacOS/Google Chrome');
    expect(systemChromePaths('win32', { PROGRAMFILES: 'C:\\P' }, 'C:\\h')[0]).toContain('Google\\Chrome\\Application\\chrome.exe');
    expect(systemChromePaths('linux')).toEqual([]);
  });
});

describe.skipIf(process.env.ILLUSTRATE_E2E !== '1')('finalize in a real browser', () => {
  test('a good page passes with a screenshot per screen, size and theme, and a small receipt', async () => {
    const r = await finalize(join(SKILL_DIR, 'examples/kit-motion.page.js'), { out: join(tmp, 'browser') });
    expect(r.browser.ran).toBe(true);
    expect(r.browser.shots).toBe(16);
    expect(r.findings.filter(f => f.severity === 'error')).toEqual([]);
    expect(JSON.stringify(r).length).toBeLessThan(3000);
  }, 240_000);
});
