import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, describe, expect, test } from 'bun:test';
import { build, kitSymbols, loadPage } from './build.ts';
import { checkPage } from './page.ts';
import { SKILL_DIR } from './paths.ts';

const tmp = mkdtempSync(join(tmpdir(), 'illustrate-kit-'));
afterAll(() => rmSync(tmp, { recursive: true, force: true }));

const example = join(SKILL_DIR, 'examples', 'kit.page.js');

describe('example page built with the kit', () => {
  test('passes the page checks with no overlap warning, wide and narrow', async () => {
    const report = checkPage(await loadPage(example));
    expect(report.errors).toEqual([]);
    expect(report.warnings.filter(w => w.includes('overlaps'))).toEqual([]);
  });

  test('builds an offline page with only the kit icons it names', async () => {
    const { indexHtml } = await build(example, join(tmp, 'kit'));
    const html = readFileSync(indexHtml, 'utf8');
    expect(html).toContain('id="i-laptop"');
    expect(html).toContain('id="i-queue"');
    expect(html).not.toContain('id="i-firewall"');
    expect(html).not.toMatch(/(?:src|href)="https?:/);
  });

  test('a screen is a few lines of data: the overview screen draws four nodes and three edges', async () => {
    const page = await loadPage(example);
    const svg = page.screens[0].draw({ state: {}, narrow: false });
    expect(svg.match(/<rect /g)).toHaveLength(4);
    expect(svg.match(/data-draw/g)).toHaveLength(3);
    const narrow = page.screens[0].draw({ state: {}, narrow: true });
    expect(Number(/viewBox="[-\d.]+ [-\d.]+ ([\d.]+)/.exec(narrow)![1])).toBeLessThanOrEqual(360);
  });
});

describe('diagram example pages', () => {
  for (const name of ['flow', 'steps', 'compare', 'timeline', 'map', 'sequence', 'motion']) {
    test(`kit-${name}.page.js passes every check with no overlap warning, and builds`, async () => {
      const file = join(SKILL_DIR, 'examples', `kit-${name}.page.js`);
      const report = checkPage(await loadPage(file));
      expect(report.errors).toEqual([]);
      expect(report.warnings.filter(w => w.includes('overlaps'))).toEqual([]);
      const { indexHtml } = await build(file, join(tmp, `ex-${name}`));
      expect(readFileSync(indexHtml, 'utf8')).not.toMatch(/(?:src|href)="https?:/);
    });
  }
});

describe('kit import and icons', () => {
  const pageWith = (imports: string, body: string) => `${imports}
export default { lang: 'en', preset: 'concept', title: 'T', source: 'Invented.', screens: ['metaphor', 'rule', 'case', 'limit'].map(role => ({ id: role, role, title: 'Hello', draw: () => ${body} })) };`;

  test('illustrate/kit/dagre resolves and lays out a graph in the page', async () => {
    const file = join(tmp, 'dagre.page.js');
    writeFileSync(file, pageWith(
      'import { layeredDagre } from \'illustrate/kit/dagre\';\nimport { links, nodes, scene } from \'illustrate/kit\';',
      '(() => { const L = layeredDagre([\'a\', \'b\', \'c\'], [[\'a\', \'b\'], [\'a\', \'c\']], { dir: \'down\', w: 80, h: 40, x: 0, y: 0 }); return scene(\'Graph\', L.bounds, nodes(L, { a: \'A\', b: \'B\', c: \'C\' }) + links(L)); })()',
    ));
    const report = checkPage(await loadPage(file));
    expect(report.errors).toEqual([]);
    const { indexHtml } = await build(file, join(tmp, 'dagre'));
    expect(readFileSync(indexHtml, 'utf8')).toContain('layout');
  });

  test('a page that does not import dagre does not carry it', async () => {
    const { indexHtml } = await build(example, join(tmp, 'kit2'));
    expect(readFileSync(indexHtml, 'utf8').length).toBeLessThan(120_000);
    expect(readFileSync(indexHtml, 'utf8')).not.toContain('network-simplex');
  });

  test('a bad kit name is a build error, not a blank page', async () => {
    const file = join(tmp, 'bad.page.js');
    writeFileSync(file, pageWith('import { nope } from \'illustrate/kitt\';', 'nope()'));
    const failed = await loadPage(file).then(() => false, () => true);
    expect(failed).toBe(true);
  });

  test('kitSymbols keeps a symbol only when the code names it', () => {
    expect(kitSymbols('icon("queue")')).toContain('id="i-queue"');
    expect(kitSymbols('x = "#i-cloud"')).toContain('id="i-cloud"');
    expect(kitSymbols('location.search')).toBe('');
  });
});
