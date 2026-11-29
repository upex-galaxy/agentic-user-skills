import type { ClipMeta, Demo } from './demo.ts';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, describe, expect, spyOn, test } from 'bun:test';
import { ciLimit } from '../engine/ci-limit.ts';
import { checkCoverage, demoCommand, DemoError, evidenceText, FOOTAGE_AT, footagePlan, GENERATED_HEADER, generateScene, loadClips, loadDemo, minute, planSceneAt, proofTime, validateDemo } from './demo.ts';
import { inspectPage } from './headless.ts';
import { ensureBuilt, footageDir, resolveTarget } from './index.ts';
import { recordCommand } from './record.ts';

const EXAMPLE = join(import.meta.dir, '..', 'examples', 'release-demo');
const SENTINEL = 'sentinel-secret-7f3a91c2';

const temps: string[] = [];
const temp = () => {
  const d = mkdtempSync(join(tmpdir(), 'explain-demo-'));
  temps.push(d);
  return d;
};
afterAll(() => { for (const d of temps) { rmSync(d, { recursive: true, force: true }); } });

/** A temp explainer folder with the example's flows and demo.json (flows resolve against it). */
function exampleDir(): string {
  const d = temp();
  cpSync(join(EXAMPLE, 'flows'), join(d, 'flows'), { recursive: true });
  const demo = JSON.parse(readFileSync(join(EXAMPLE, 'demo.json'), 'utf8')) as Record<string, unknown>;
  demo.url = join(EXAMPLE, 'app');
  writeFileSync(join(d, 'demo.json'), JSON.stringify(demo));
  return d;
}

const base = (over: Record<string, unknown> = {}) => ({
  title: 'Demo de prueba',
  lang: 'es',
  intent: 'Probamos el criterio.',
  sources: ['Ejemplo ilustrativo'],
  url: 'app',
  criteria: [{ id: 'ac1', text: 'Se inicia sesión', title: 'Inicio de sesión', flow: 'flows/ac1.flow.json' }],
  ...over,
});
const message = (fn: () => unknown) => {
  try { fn(); return ''; }
  catch (e) { return (e as Error).message; }
};

describe('validateDemo', () => {
  test('the example demo.json is valid, with 3 criteria and its flows', () => {
    const demo = loadDemo(EXAMPLE);
    expect(demo.criteria.map(c => c.id)).toEqual(['ac1', 'ac2', 'ac3']);
    expect(demo.criteria[1].backstage?.steps).toEqual(['Pago aprobado', 'Webhook de pagos', 'Matrícula creada']);
    expect(demo.lang).toBe('es');
  });

  test('a minimal demo passes and keeps optional fields', () => {
    const demo = validateDemo(base({ preset: 'studio', viewport: { w: 1280, h: 800, dpr: 1 }, auth: { headersEnv: { 'x-demo': 'DEMO_HEADER' }, storage: 's.json' }, intro: { say: 'Hola.' } }), EXAMPLE);
    expect(demo.preset).toBe('studio');
    expect(demo.viewport).toEqual({ w: 1280, h: 800, dpr: 1 });
    expect(demo.auth?.headersEnv).toEqual({ 'x-demo': 'DEMO_HEADER' });
  });

  test('errors name the field', () => {
    expect(message(() => validateDemo('{nope'))).toContain('not valid JSON');
    expect(message(() => validateDemo(base({ extra: 1 })))).toContain('unknown field "extra"');
    expect(message(() => validateDemo({ ...base(), title: undefined }))).toContain('"title" is required');
    expect(message(() => validateDemo(base({ lang: 'fr' })))).toContain('"lang"');
    expect(message(() => validateDemo(base({ sources: [] })))).toContain('"sources"');
    expect(message(() => validateDemo(base({ criteria: [] })))).toContain('at least 1 criterion');
    expect(message(() => validateDemo(base({ criteria: [{ id: 'a', text: 't', title: 'Dos palabras', flow: 'f', nope: 1 }] })))).toContain('unknown field "criteria[0].nope"');
    expect(message(() => validateDemo(base({ criteria: [{ id: 'a b', text: 't', title: 'Dos palabras', flow: 'f' }] })))).toContain('"criteria[0].id"');
    expect(message(() => validateDemo(base({ criteria: [{ id: 'a', text: 't', title: 'Una', flow: 'f' }] })))).toContain('2 to 6 words');
    expect(message(() => validateDemo(base({ criteria: [{ id: 'intro', text: 't', title: 'Dos palabras', flow: 'f' }] })))).toContain('cannot be "intro"');
    expect(message(() => validateDemo(base({ criteria: [{ id: 'a', text: 't', title: 'Dos palabras', flow: 'f', backstage: { what: 'w', source: 's', steps: ['uno'] } }] })))).toContain('2 to 5 short');
  });

  test('duplicate ids, more than 8 criteria and a missing flow file', () => {
    const c = (id: string) => ({ id, text: 't', title: 'Dos palabras', flow: 'flows/ac1.flow.json' });
    expect(message(() => validateDemo(base({ criteria: [c('a'), c('a')] })))).toContain('duplicate criterion id "a"');
    const nine = Array.from({ length: 9 }, (_, i) => c(`c${i}`));
    expect(message(() => validateDemo(base({ criteria: nine })))).toContain('split into two videos');
    expect(validateDemo(base({ criteria: nine.slice(0, 8) })).criteria).toHaveLength(8);
    expect(message(() => validateDemo(base({ criteria: [{ ...c('a'), flow: 'flows/missing.flow.json' }] }), EXAMPLE))).toMatch(/criteria\[0\]\.flow" \(a\): flow file not found/);
  });

  test('on-screen text with an opening inverted mark is refused', () => {
    expect(message(() => validateDemo(base({ intent: '¿Funciona?' })))).toContain('opening inverted');
    expect(message(() => validateDemo(base({ intro: { say: '¡Hola!' } })))).toContain('"intro.say"');
  });

  test('a credential-looking field must hold an env var name, and the value is never printed', () => {
    const err = message(() => validateDemo(base({ auth: { headersEnv: { Authorization: 'DEMO_TOKEN' } }, password: SENTINEL })));
    expect(err).toContain('"password" looks like a credential');
    expect(err).not.toContain(SENTINEL);
    for (const key of ['secret', 'Token', 'apiKey', 'api_key', 'API_TOKEN']) {
      const e = message(() => validateDemo({ ...base(), auth: { [key]: SENTINEL } }));
      expect(e).toContain('looks like a credential');
      expect(e).not.toContain(SENTINEL);
    }
    expect(message(() => validateDemo(base({ token: 'lower_case_name' })))).toContain('looks like a credential');
    // A header whose NAME looks like a credential is fine when it maps to an env var name.
    expect(validateDemo(base({ auth: { headersEnv: { 'x-api-token': 'DEMO_TOKEN' } } })).auth?.headersEnv).toEqual({ 'x-api-token': 'DEMO_TOKEN' });
    const bad = message(() => validateDemo(base({ auth: { headersEnv: { Authorization: SENTINEL } } })));
    expect(bad).toContain('NAME of an environment variable');
    expect(bad).not.toContain(SENTINEL);
  });

  test('loadDemo reports a missing demo.json', () => {
    expect(message(() => loadDemo(temp()))).toContain('no demo.json');
  });
});

const clip = (over: Partial<ClipMeta> = {}): ClipMeta => ({
  clip: 'x',
  duration: 12,
  events: [
    { type: 'chapter', t: 0, id: 'x', label: 'X' },
    { type: 'proof', t: 8, rect: { x: 100, y: 50, w: 200, h: 40 }, label: 'ok' },
  ],
  ...over,
});
const fullClips = (demo: Demo): Record<string, ClipMeta> => Object.fromEntries(demo.criteria.map(c => [c.id, clip({
  clip: c.id,
  events: [
    { type: 'chapter', t: 0, id: c.id, label: c.title },
    ...(c.backstage ? [{ type: 'backstage', t: 3, end: 7, id: 'b', what: c.backstage.what }] : []),
    { type: 'proof', t: 8, rect: { x: 100, y: 50, w: 200, h: 40 }, label: 'ok' },
  ],
})]));

describe('checkCoverage', () => {
  const demo = loadDemo(EXAMPLE);

  test('full footage has no errors and no warnings', () => {
    expect(checkCoverage(demo, fullClips(demo))).toEqual({ errors: [], warnings: [] });
  });

  test('lists what is missing per criterion', () => {
    const clips = fullClips(demo) as Record<string, ClipMeta | undefined>;
    clips.ac1 = undefined;
    clips.ac3 = clip({ events: [{ type: 'proof', t: 1, rect: { x: 0, y: 0, w: 1, h: 1 } }] });
    clips.ac2 = clip({ events: [{ type: 'chapter', t: 0 }, { type: 'backstage', t: 1, end: 2 }] });
    const { errors } = checkCoverage(demo, clips);
    expect(errors).toEqual([
      expect.stringContaining('ac1: no footage'),
      expect.stringContaining('ac2: the clip has no proof event'),
      expect.stringContaining('ac3: the clip has no chapter event'),
    ]);
  });

  test('a declared backstage needs a backstage event; an undeclared one is a warning', () => {
    const clips = fullClips(demo);
    clips.ac2 = clip({ events: [{ type: 'chapter', t: 0 }, { type: 'proof', t: 1, rect: { x: 0, y: 0, w: 1, h: 1 } }] });
    expect(checkCoverage(demo, clips).errors).toEqual([expect.stringContaining('ac2: demo.json declares a backstage but the clip has no backstage event')]);
    const clips2 = fullClips(demo);
    clips2.ac1.events.push({ type: 'backstage', t: 1, end: 2 });
    expect(checkCoverage(demo, clips2)).toEqual({ errors: [], warnings: [expect.stringContaining('ac1: the clip has a backstage event but demo.json has no "backstage"')] });
  });

  test('error events become warnings with the clip and the time', () => {
    const clips = fullClips(demo);
    clips.ac2.events.push({ type: 'error', t: 4.26, kind: 'http', text: 'GET /api 500' }, { type: 'error', t: 5, kind: 'console', text: 'boom' });
    const { errors, warnings } = checkCoverage(demo, clips);
    expect(errors).toEqual([]);
    expect(warnings).toEqual(['ac2: http error at 4.3 s: GET /api 500', 'ac2: console error at 5.0 s: boom']);
  });
});

describe('generateScene', () => {
  const demo = loadDemo(EXAMPLE);
  const clips = fullClips(demo);
  const source = generateScene(demo, clips);

  test('starts with the generated header and is deterministic', () => {
    expect(source.split('\n')[0]).toBe(GENERATED_HEADER);
    expect(GENERATED_HEADER).toBe('// generated by explain demo: edit freely; demo --force rewrites it');
    expect(generateScene(demo, clips)).toBe(source);
  });

  test('refuses clips that are not recorded', () => {
    expect(() => generateScene(demo, {})).toThrow(DemoError);
  });

  test('on-screen Spanish has no opening inverted marks', () => {
    expect(source).not.toMatch(/[¿¡]/);
  });

  test('runs against a recording builder: scenes, transitions, durations and calls', async () => {
    const dir = temp();
    writeFileSync(join(dir, 'scene.js'), source);
    const mod = await import(join(dir, 'scene.js')) as { title: string, default: (kit: unknown) => { title: string, lang: string, scenes: Array<{ name: string, dur: number, transition?: { type: string }, say?: unknown, build: (s: unknown) => void }> } };
    const spec = mod.default({ scene: (d: unknown) => d, clamp: (v: number, a: number, b: number) => Math.min(b, Math.max(a, v)) });
    expect(spec.lang).toBe('es');
    expect(spec.scenes.map(s => s.name)).toEqual(['intro', 'ac1', 'ac2', 'ac3', 'outro']);
    expect(spec.scenes.map(s => s.transition?.type)).toEqual(['crossfade', 'light-sweep', 'light-sweep', 'crossfade', undefined]);
    // 0.6 s offset + 12 s of footage (no waits to cut) + 1.5 s tail.
    expect(spec.scenes[1].dur).toBe(14.1);
    expect(spec.scenes[2].say).toHaveLength(2);
    // ac2 has a backstage: the engine adds a 4.5 s hold at its start.
    expect(spec.scenes[2].dur).toBe(18.6);

    for (const sc of spec.scenes) {
      const calls: Array<[string, Record<string, unknown>]> = [];
      const footage = {
        end: 12,
        backstages: [{ id: 'b', what: 'w', at: 3.5, end: 9 }],
        // Clip seconds 3 to 3.5 are cut; the rest plays at 1x.
        sceneAt: (c: number) => (c >= 3 && c < 3.5 ? null : c),
        toScene: (r: { x: number, y: number, w: number, h: number }) => ({ x: r.x, y: r.y + 200, w: r.w, h: r.h }),
      };
      const target: Record<string, unknown> = {
        area: { x: 80, y: 244, w: 1760, h: 636 },
        style: { defaults: { nodePx: 40 } },
        reg: { get: () => ({ x: 200, y: 300, w: 1000, h: 600 }) },
      };
      const s = new Proxy(target, {
        get: (tg, k: string) => tg[k] ?? ((o: Record<string, unknown>) => { calls.push([k, o]); return k === 'footage' ? footage : undefined; }),
      });
      sc.build(s);
      const names = calls.map(c => c[0]);
      const sources = demo.sources.join('; ');
      if (sc.name === 'intro') {
        expect(names).toEqual(['heading', 'sourceFooter', 'kineticText', 'table']);
        expect(calls[1][1].text).toBe(sources);
      }
      else if (sc.name === 'outro') {
        expect(names).toEqual(['heading', 'sourceFooter', 'table']);
        expect(calls[0][1].text).toBe('Resumen');
        expect(calls[1][1].text).toBe(sources);
        expect(calls[2][1].rows).toEqual(demo.criteria.map(c => [c.id, c.text, 'Cumple']));
      }
      else {
        const title = demo.criteria.find(c => c.id === sc.name)!.title;
        // No heading: the section tag carries the title; the browser takes the whole content area.
        expect(names).not.toContain('heading');
        expect(names.slice(0, 3)).toEqual(['sectionTag', 'footage', 'follow']);
        expect(calls[0][1]).toMatchObject({ index: Number(sc.name.slice(2)), total: 3, name: title });
        expect(calls[1][1]).toEqual({ id: 'cam', clip: sc.name, frame: 'browser', segments: 'auto', at: FOOTAGE_AT, area: { x: 80, y: 120, w: 1760, h: 870 } });
        expect(calls[2][1]).toEqual({ footage: 'cam', zoom: 1.4 });
        expect(names.filter(n => n === 'stamp')).toHaveLength(1);
        expect(names.at(-1)).toBe('sourceFooter');
        if (sc.name === 'ac2') {
          expect(names).toEqual(['sectionTag', 'footage', 'follow', 'backstage', 'label', 'flow', 'exit', 'stamp', 'sourceFooter']);
          // The window comes from the footage item, not from raw clip times.
          expect(calls[3][1]).toEqual({ footage: 'cam', at: 3.5, until: 9 });
          const label = calls[4][1] as { text: string, rect: { y: number }, at: number };
          const flow = calls[5][1] as { steps: string[], at: number, runAt: number, per: number, step: number, dwell: number, area: { y: number } };
          expect(label.text).toBe('El pago confirma y se crea la matrícula');
          expect(label.rect.y).toBeLessThan(flow.area.y);
          expect(flow.steps).toEqual(['Pago aprobado', 'Webhook de pagos', 'Matrícula creada']);
          // The last link ends at least 1.5 s before the window does.
          const done = flow.runAt + (flow.steps.length - 2) * (flow.per + flow.dwell) + flow.per;
          expect(done).toBeLessThanOrEqual(9 - 1.5);
          expect(calls[6][1]).toMatchObject({ targets: ['bs', 'bs-what'], at: 8.8 });
        }
        else { expect(names).not.toContain('backstage'); }
        const stamp = calls.find(c => c[0] === 'stamp')![1] as { text: string, at: number, cx: number, cy: number };
        expect(stamp.text).toBe('Cumple');
        expect(stamp.at).toBeCloseTo(8.15, 5);
        // The proof rect is { x: 100, w: 200 } with the page { x: 200, w: 1000 } (scene x = 100 + 300 = 300 to 500): room on the right, so the stamp sits at its right end.
        expect(stamp.cx).toBe(Math.max(330, Math.min(1070, 100 + 200 + 104)));
      }
    }
  });

  test('English uses English words', () => {
    const en = generateScene({ ...demo, lang: 'en' }, clips);
    expect(en).toContain('"meets":"Meets"');
    expect(en).toContain('"criterion":"Criterion"');
    expect(en).toContain('"Summary"');
    expect(en).toContain('lang: "en"');
  });
});

describe('demo command and record --demo', () => {
  test('writes scene.js and explain.json, refuses to overwrite a hand-made scene.js, --force overwrites', async () => {
    const dir = exampleDir();
    const demo = loadDemo(dir);
    for (const [id, c] of Object.entries(fullClips(demo))) {
      mkdirSync(join(dir, 'footage', id), { recursive: true });
      writeFileSync(join(dir, 'footage', id, 'clip.json'), JSON.stringify(c));
    }
    expect(Object.keys(loadClips(dir, demo))).toEqual(['ac1', 'ac2', 'ac3']);
    const out = spyOn(console, 'log').mockImplementation(() => {});
    const err = spyOn(console, 'error').mockImplementation(() => {});
    try {
      // --evidence needs a scene.js to build.
      expect(await demoCommand([dir], { evidence: true })).toBe(1);
      expect(String(err.mock.calls.at(-1)?.[0])).toContain('no scene.js');
      expect(await demoCommand([dir], {})).toBe(0);
      expect(out).toHaveBeenLastCalledWith(join(dir, 'scene.js'));
      expect(readFileSync(join(dir, 'scene.js'), 'utf8').startsWith(GENERATED_HEADER)).toBe(true);
      expect(JSON.parse(readFileSync(join(dir, 'explain.json'), 'utf8'))).toEqual({ preset: 'studio', title: demo.title });
      // A generated scene.js is rewritten; an explain.json that exists is kept.
      writeFileSync(join(dir, 'explain.json'), '{"preset":"sketch"}');
      expect(await demoCommand([dir], {})).toBe(0);
      expect(JSON.parse(readFileSync(join(dir, 'explain.json'), 'utf8'))).toEqual({ preset: 'sketch' });
      // A hand-made one is not.
      writeFileSync(join(dir, 'scene.js'), '// mine\n');
      expect(await demoCommand([dir], {})).toBe(1);
      expect(err.mock.calls.at(-1)?.[0]).toContain('was not generated by explain demo');
      expect(readFileSync(join(dir, 'scene.js'), 'utf8')).toBe('// mine\n');
      expect(await demoCommand([dir], { force: true })).toBe(0);
      expect(readFileSync(join(dir, 'scene.js'), 'utf8').startsWith(GENERATED_HEADER)).toBe(true);
    }
    finally { out.mockRestore(); err.mockRestore(); }
  });

  test('missing footage is exit 1 and lists every criterion; bad usage is exit 2', async () => {
    const dir = exampleDir();
    const err = spyOn(console, 'error').mockImplementation(() => {});
    try {
      expect(await demoCommand([dir], {})).toBe(1);
      const text = String(err.mock.calls.at(-1)?.[0]);
      for (const id of ['ac1', 'ac2', 'ac3']) { expect(text).toContain(`${id}: no footage`); }
      expect(existsSync(join(dir, 'scene.js'))).toBe(false);
      expect(await demoCommand([], {})).toBe(2);
    }
    finally { err.mockRestore(); }
  });
});

describe('footage plan and evidence text', () => {
  const waiting = clip({
    duration: 40,
    events: [
      { type: 'chapter', t: 0, id: 'x' },
      { type: 'wait', t: 2, end: 32 },
      { type: 'proof', t: 36, rect: { x: 1, y: 1, w: 2, h: 2 } },
    ],
  });

  test('footagePlan follows the engine cuts and planSceneAt offsets by the footage start', () => {
    const { segs, play } = footagePlan(waiting);
    expect(segs.length).toBeGreaterThan(1);
    expect(play).toBeLessThan(15);
    expect(segs[0].at).toBe(0);
    // Clip time 36 is after the cut: it lands at the play length minus what follows it, shifted by FOOTAGE_AT.
    expect(planSceneAt(segs, 36)).toBeCloseTo(FOOTAGE_AT + play - 4, 5);
    // A time inside the hard cut moves to the next kept moment instead of failing.
    expect(planSceneAt(segs, 10)).toBeGreaterThan(FOOTAGE_AT);
    expect(planSceneAt(segs, 1000)).toBeNull();
  });

  test('a backstage event adds the engine hold: it counts in play and a time in it maps to the hold start', () => {
    const staged = clip({ duration: 12, events: [{ type: 'backstage', t: 3, end: 7, id: 'b', what: 'w' }] });
    const { segs, play } = footagePlan(staged);
    expect(play).toBe(12 + 4.5);
    expect(planSceneAt(segs, 3)).toBeCloseTo(FOOTAGE_AT + 3, 5);
    // After the hold the clip plays on: clip time 7 is 4.5 s later than without it.
    expect(planSceneAt(segs, 7)).toBeCloseTo(FOOTAGE_AT + 7 + 4.5, 5);
  });

  test('minute formats mm:ss and the proof time adds the scene start', () => {
    expect(minute(0)).toBe('00:00');
    expect(minute(75.9)).toBe('01:15');
    expect(minute(3600)).toBe('60:00');
    expect(proofTime(clip(), { name: 'x', start: 70 })).toBeCloseTo(70 + FOOTAGE_AT + 8, 5);
    expect(proofTime(clip({ events: [] }), { name: 'x', start: 0 })).toBeNull();
  });

  test('evidenceText lists title, intent, rows, warnings and sources in the demo language', () => {
    const demo = loadDemo(EXAMPLE);
    const text = evidenceText(demo, fullClips(demo), [{ name: 'ac1', start: 6.5 }, { name: 'ac2', start: 20 }, { name: 'ac3', start: 80 }], ['ac2: console error at 1.0 s: boom']);
    expect(text).toContain(`# ${demo.title}`);
    expect(text).toContain(demo.intent);
    expect(text).toContain('| ac1 | Una persona registrada inicia sesión con su correo y su clave | 00:15 | Cumple |');
    expect(text).toContain('| ac3 | El curso matriculado aparece en Mis cursos | 01:28 | Cumple |');
    expect(text).toContain('- ac2: console error at 1.0 s: boom');
    expect(text).toContain('- ac2: Ejemplo ilustrativo: flujo de pago de Cursa');
    const en = evidenceText({ ...demo, lang: 'en' }, fullClips(demo), [], []);
    expect(en).toContain('| ID | Criterion | Minute | State |');
    expect(en).toContain('| ac1 | Una persona registrada inicia sesión con su correo y su clave | - | Meets |');
    expect(en).toContain('None.');
  });
});

describe('release demo end to end (real Chrome)', () => {
  const dir = exampleDir();
  const demo = loadDemo(dir);

  test('record all three, demo, build and check in studio: no errors, no warnings; evidence has a minute per criterion', async () => {
    const started = Date.now();
    const out = spyOn(console, 'log').mockImplementation(() => {});
    const err = spyOn(console, 'error').mockImplementation(() => {});
    try {
      // `record <dir>` with a demo.json and no --flow: one JSON line per clip, in criteria order.
      expect(await recordCommand([dir], {})).toBe(0);
      expect(out.mock.calls.map(c => (JSON.parse(String(c[0])) as { clip: string }).clip)).toEqual(['ac1', 'ac2', 'ac3']);
      expect(Date.now() - started).toBeLessThan(ciLimit(30_000, 3));
      expect(await recordCommand([dir], { clip: 'nope' })).toBe(2);
      out.mockClear();

      expect(await demoCommand([dir], {})).toBe(0);
      expect(JSON.parse(readFileSync(join(dir, 'explain.json'), 'utf8')).preset).toBe('studio');

      const target = resolveTarget(dir);
      const build = await ensureBuilt(target, undefined);
      expect(build.preset).toBe('studio');
      const info = await inspectPage(readFileSync(build.index, 'utf8'), undefined, undefined, { assetsDir: footageDir(target) });
      expect(info.qa.errors).toEqual([]);
      expect(info.qa.warnings).toEqual([]);
      expect(info.scenes.map(s => s.name)).toEqual(['intro', 'ac1', 'ac2', 'ac3', 'outro']);

      expect(await demoCommand([dir], { evidence: true })).toBe(0);
      const file = join(dir, 'evidence.md');
      expect(out).toHaveBeenLastCalledWith(file);
      const md = readFileSync(file, 'utf8');
      for (const c of demo.criteria) {
        const m = new RegExp(`\\| ${c.id} \\| .+ \\| (\\d\\d):(\\d\\d) \\| Cumple \\|`).exec(md);
        expect(m).not.toBeNull();
        const seconds = Number(m![1]) * 60 + Number(m![2]);
        const scene = info.scenes.find(s => s.name === c.id)!;
        expect(seconds).toBeGreaterThanOrEqual(Math.floor(scene.start));
        expect(seconds).toBeLessThanOrEqual(scene.end);
      }
      expect(md).toContain('## Fuentes');
      expect(md).toContain('Ninguno.');
    }
    finally { out.mockRestore(); err.mockRestore(); }
  }, 180_000);
});
