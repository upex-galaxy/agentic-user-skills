import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { afterAll, describe, expect, test } from 'bun:test';
import { build, loadPage } from './build.ts';
import { audienceLook, FORMS, getForm, guide } from './forms.ts';
import { main } from './index.ts';
import { checkPage, PRESETS } from './page.ts';
import { SKILL_DIR } from './paths.ts';

const tmp = mkdtempSync(join(tmpdir(), 'illustrate-forms-'));
const home = process.env.ILLUSTRATE_HOME;
process.env.ILLUSTRATE_HOME = tmp;
afterAll(() => {
  if (home === undefined) { delete process.env.ILLUSTRATE_HOME; }
  else { process.env.ILLUSTRATE_HOME = home; }
  rmSync(tmp, { recursive: true, force: true });
});

describe('catalog', () => {
  test('nine forms, each with a known preset, an existing starting page and keywords', () => {
    expect(FORMS.map(f => f.name)).toEqual(['flow', 'steps', 'map', 'comparison', 'timeline', 'architecture', 'concept', 'motion-walkthrough', 'mockup']);
    for (const f of FORMS) {
      expect(PRESETS[f.preset]).toBeDefined();
      expect(existsSync(join(SKILL_DIR, f.example))).toBe(true);
      expect(f.keywords.length).toBeGreaterThan(5);
    }
  });

  for (const f of FORMS) {
    test(`${f.name}: the starting page passes every check with no overlap warning, matches its preset, and builds`, async () => {
      const file = join(SKILL_DIR, f.example);
      const page = await loadPage(file);
      expect(page.preset).toBe(f.preset);
      const report = checkPage(page);
      expect(report.errors).toEqual([]);
      expect(report.warnings.filter(w => w.includes('overlaps'))).toEqual([]);
      const { indexHtml } = await build(file, join(tmp, `out-${f.name}`));
      expect(readFileSync(indexHtml, 'utf8')).not.toMatch(/(?:src|href)="https?:/);
    });
  }
});

describe('guide', () => {
  const cases: Array<[string, string]> = [
    ['How a request flows through the gateway to the queue', 'flow'],
    ['Rollback a bad release step by step', 'steps'],
    ['REST vs GraphQL: which one to choose', 'comparison'],
    ['Roadmap and milestones for next quarter', 'timeline'],
    ['The architecture of our microservices and who owns each zone', 'architecture'],
    ['Qué es la idempotencia', 'concept'],
    ['Cuál elegir: comparar las opciones de base de datos', 'comparison'],
    ['El flujo de un mensaje por la cola', 'flow'],
    ['Un panorama de las áreas de la plataforma', 'map'],
  ];
  for (const [topic, form] of cases) {
    test(`"${topic}" goes to ${form}`, () => {
      expect(guide(topic).form.name).toBe(form);
    });
  }

  test('no keyword: the default, and it says it is not sure', () => {
    const g = guide('zzz qqq');
    expect(g.form.name).toBe('concept');
    expect(g.sure).toBe(false);
  });

  test('a second form that scored becomes the secondary', () => {
    expect(guide('compare the request flow and the queue options').secondary).toBeDefined();
  });
});

describe('audience', () => {
  test('look by audience: a team reads flows in developer, others in executive; the rest in mentor', () => {
    expect(audienceLook('team', getForm('flow'))).toBe('developer');
    expect(audienceLook('team', getForm('comparison'))).toBe('executive');
    expect(audienceLook('me', getForm('flow'))).toBe('mentor');
    expect(audienceLook('other')).toBe('mentor');
  });
});

describe('cli', () => {
  const run = async (...args: string[]) => {
    const lines: string[] = [];
    const log = console.log;
    console.log = (...a: unknown[]) => { lines.push(a.join(' ')); };
    try { return { code: await main(args), out: lines.join('\n') }; }
    finally { console.log = log; }
  };

  test('guide prints the form, structure and components', async () => {
    const r = await run('guide', 'How a request flows through the queue');
    expect(r.code).toBe(0);
    expect(r.out).toContain('form: flow');
    expect(r.out).toContain('preset: system');
  });

  test('guide --json is parseable', async () => {
    const r = await run('guide', 'Rollback step by step', '--json');
    expect((JSON.parse(r.out) as { form: string }).form).toBe('steps');
  });

  test('new --form copies the starting page and --audience sets the look', async () => {
    const r = await run('new', 'checkout', '--form', 'comparison', '--audience', 'other');
    expect(r.code).toBe(0);
    const src = readFileSync(r.out.trim(), 'utf8');
    expect(src).toContain('preset: \'pitch\'');
    expect(src).toContain('look: \'mentor\'');
  });

  test('--look wins over --audience; bad values are usage errors', async () => {
    const r = await run('new', 'look-wins', '--form', 'flow', '--audience', 'other', '--look', 'playful');
    expect(readFileSync(r.out.trim(), 'utf8')).toContain('look: \'playful\'');
    expect((await run('new', 'bad1', '--form', 'nope')).code).toBe(2);
    expect((await run('new', 'bad2', '--form', 'flow', '--audience', 'nope')).code).toBe(2);
    expect((await run('new', 'bad3', '--form', 'flow', '--preset', 'system')).code).toBe(2);
    expect((await run('guide')).code).toBe(2);
  });

  test('presets lists the forms', async () => {
    expect((await run('presets')).out).toContain('Forms (--form)');
  });
});

describe('skill documents', () => {
  const read = (rel: string) => readFileSync(join(SKILL_DIR, rel), 'utf8');

  test('SKILL.md stays under 5 KB', () => {
    expect(Buffer.byteLength(read('SKILL.md'))).toBeLessThan(5000);
  });

  test('every relative link in SKILL.md and the references resolves', () => {
    const files = ['SKILL.md', ...readdirSync(join(SKILL_DIR, 'references')).filter(f => f.endsWith('.md')).map(f => `references/${f}`)];
    for (const rel of files) {
      for (const m of read(rel).matchAll(/\]\((?!https?:|#)([^)#\s]+)/g)) {
        expect(existsSync(resolve(dirname(join(SKILL_DIR, rel)), m[1])), `${rel} links to ${m[1]}`).toBe(true);
      }
    }
  });

  test('the rubric names every form and its starting page', () => {
    const rubric = read('references/forms.md');
    for (const f of FORMS) {
      expect(rubric).toContain(`\`${f.name}\``);
      expect(rubric).toContain(f.example);
    }
  });
});
