import type { ClipMeta, Criterion, Demo, RawSeg, VoiceLengths } from './demo.ts';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, utimesSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, describe, expect, spyOn, test } from 'bun:test';
import { ciLimit } from '../engine/ci-limit.ts';
import { checkCoverage, checkFreshness, criteriaFingerprint, deliverable, demoCommand, DemoError, evidenceText, expectedRecordingHash, exportedMp4, FOOTAGE_AT, footagePlan, GENERATED_HEADER, generateScene, guardScene, loadClips, loadDemo, mergedFlow, minute, planCriterion, planSceneAt, proofTime, recordDemo, RecordDemoError, resolveSay, reviewCriteria, sceneGeneratedFrom, sceneStaleness, sha256File, validateDemo } from './demo.ts';
import { inspectPage } from './headless.ts';
import { ensureBuilt, footageDir, resolveTarget } from './index.ts';
import { loadFlow, recordCommand, recordingHash } from './record.ts';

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

/** The recording hash the recorder writes for the example's flows (no demo-level auth): the flow, its storage file's bytes and the viewport. */
const hashFor = (dir: string, id: string): string => {
  const flow = loadFlow(join(dir, 'flows', `${id}.flow.json`));
  const storage = flow.storage === undefined ? null : readFileSync(join(dir, 'flows', flow.storage));
  return recordingHash({ flow, storage, viewport: { w: 1440, h: 900, dpr: 2 } });
};

/** The freshness fields a recorder writes (the contract). */
const fresh = (dir: string, id: string, c: ClipMeta): ClipMeta => ({
  ...c,
  flowHash: hashFor(dir, id),
  // publicUrl keeps the last two parts of a file URL, so a clip never records the machine's folder layout.
  baseUrl: 'file:///release-demo/app',
  recordedAt: '2026-11-29T10:00:00.000Z',
  storage: null,
});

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
    expect(demo.criteria[1].backstage?.steps).toEqual(['Pago en proceso', 'Pago simulado completado', 'Matrícula guardada']);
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
    { type: 'step', do: 'fill', t: 0.2, end: 0.3 },
    { type: 'step', do: 'fill', t: 0.4, end: 0.5 },
    { type: 'step', do: 'click', t: 0.6, end: 0.7 },
    { type: 'step', do: 'click', t: 1, end: 1.1 },
    { type: 'step', do: 'click', t: 1.5, end: 1.6 },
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
    const errors = checkCoverage(demo, clips).errors.filter(e => !e.includes(' say['));
    expect(errors).toEqual([
      expect.stringContaining('ac1: no footage'),
      expect.stringContaining('ac2: the clip has no proof event'),
      expect.stringContaining('ac3: the clip has no chapter event'),
    ]);
  });

  test('a declared backstage needs a backstage event; an undeclared one is a warning', () => {
    const clips = fullClips(demo);
    clips.ac2 = clip({ events: [{ type: 'chapter', t: 0 }, { type: 'proof', t: 1, rect: { x: 0, y: 0, w: 1, h: 1 } }] });
    expect(checkCoverage(demo, clips).errors.filter(e => !e.includes(' say['))).toEqual([expect.stringContaining('ac2: demo.json declares a backstage but the clip has no backstage event')]);
    const clips2 = fullClips(demo);
    clips2.ac1.events.push({ type: 'backstage', t: 1, end: 2 });
    expect(checkCoverage(demo, clips2)).toEqual({ errors: [], warnings: [expect.stringContaining('ac1: the clip has a backstage event but demo.json has no "backstage"')] });
  });

  test('an exception, a console error or an HTTP 5xx blocks; an HTTP 4xx is a warning; allowing app errors turns the blockers into warnings', () => {
    const clips = fullClips(demo);
    clips.ac2.events.push(
      { type: 'error', t: 4.26, kind: 'http', status: 503, text: 'GET /api' },
      { type: 'error', t: 5, kind: 'console', text: 'boom' },
      { type: 'error', t: 6, kind: 'exception', text: 'Uncaught TypeError' },
      { type: 'error', t: 7, kind: 'http', status: 404, text: 'GET /missing' },
    );
    const strict = checkCoverage(demo, clips);
    expect(strict.errors).toHaveLength(3);
    expect(strict.errors[0]).toContain('ac2: http error (HTTP 503) at 4.3 s: GET /api');
    expect(strict.errors[1]).toContain('ac2: console error at 5.0 s: boom');
    expect(strict.errors[2]).toContain('ac2: exception error at 6.0 s: Uncaught TypeError');
    expect(strict.errors[0]).toContain('--allow-app-errors');
    // The verdict words the message names are the ones the video of this demo shows.
    expect(strict.errors[0]).toContain('show "Revisar" instead of "Cumple"');
    const english = checkCoverage({ ...demo, lang: 'en' }, clips).errors.find(e => e.includes('--allow-app-errors'))!;
    expect(english).toContain('show "Review" instead of "Meets"');
    expect(strict.warnings).toEqual(['ac2: http error (HTTP 404) at 7.0 s: GET /missing']);
    const allowed = checkCoverage(demo, clips, { allowAppErrors: true });
    expect(allowed.errors).toEqual([]);
    expect(allowed.warnings).toHaveLength(4);
    expect(allowed.warnings[1]).toContain('[allowed: the verdict says review]');
    expect([...reviewCriteria(demo, clips)]).toEqual(['ac2']);
    // A 4xx alone never makes a criterion "review".
    const only404 = fullClips(demo);
    only404.ac1.events.push({ type: 'error', t: 2, kind: 'http', status: 401, text: 'GET /me' });
    expect(checkCoverage(demo, only404).errors).toEqual([]);
    expect(reviewCriteria(demo, only404).size).toBe(0);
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
    // 0.6 s offset + 12 s of footage (no waits to cut) + a 0.1 s narration hold (the first fill comes too early for its beat) + 1.5 s tail.
    // The stub proof is at 8 s: the card needs 6.55 s after it (camera hold and move back, the card and a tail), more than the footage.
    expect(spec.scenes[1].dur).toBeGreaterThanOrEqual(14.2);
    // The proof also moves later: the opening hold and the travel holds before the first fills and the click add scene time.
    expect(spec.scenes[1].dur).toBeGreaterThan(8.1 + 6.55);
    expect(spec.scenes[2].say).toHaveLength(4);
    // ac2 has a backstage: the engine adds a 4.5 s hold at its start.
    expect(spec.scenes[2].dur).toBeGreaterThanOrEqual(18.6);

    for (const sc of spec.scenes) {
      const calls: Array<[string, Record<string, unknown>]> = [];
      const footage = {
        end: 12,
        backstages: [{ id: 'b', what: 'w', at: 3.5, end: 9 }],
        // Clip seconds 3 to 3.5 are cut; the rest plays at 1x.
        sceneAt: (c: number) => (c >= 3 && c < 3.5 ? null : c),
        toScene: (r: { x: number, y: number, w: number, h: number }) => ({ x: r.x, y: r.y + 300, w: r.w, h: r.h }),
      };
      const target: Record<string, unknown> = {
        area: { x: 80, y: 244, w: 1760, h: 636 },
        style: { defaults: { nodePx: 40, labelPx: 36 }, font: () => '' },
        W: 1920,
        // An 8 px character; the outro's footer is made too wide to fit, so it falls back to the pointer.
        ctx: { font: '', measureText: (txt: string) => ({ width: txt.length * (sc.name === 'outro' ? 100 : 8) }) },
        voice: [{ at: 0.6, end: 2 }, { at: 3, end: 5 }, { at: 6, end: 8 }, { at: 9, end: 11 }],
        reg: { get: () => ({ x: 200, y: 300, w: 1000, h: 600 }) },
      };
      const s = new Proxy(target, {
        get: (tg, k: string) => tg[k] ?? ((o: Record<string, unknown>) => { calls.push([k, o]); return k === 'footage' ? footage : k === 'follow' ? { resets: [{ at: 1, dur: 0.6 }], focuses: [{ at: 0.5, dur: 0.6 }] } : undefined; }),
      });
      sc.build(s);
      const names = calls.map(c => c[0]);
      const sources = demo.sources.join('; ');
      if (sc.name === 'intro') {
        // Heading, footer, intent, table, then a box per row on the beats after the opening one (stub voice: 4 beats).
        expect(names).toEqual(['heading', 'sourceFooter', 'kineticText', 'table', 'scribble', 'scribble', 'scribble']);
        expect(calls[1][1].text).toBe(sources);
        // The literal criterion wording is on screen from the start: columns ID and Criterio, not the short title.
        expect(calls[3][1]).toMatchObject({ columns: ['ID', 'Criterio'], rows: demo.criteria.map(c => [c.id, c.text]) });
        // The title shows complete within 0.6 s.
        expect((calls[0][1] as { at: number, typeDur: number }).at + (calls[0][1] as { typeDur: number }).typeDur).toBeLessThanOrEqual(0.6);
        // Row k is boxed when beat k + 1 starts, and its box is gone before the next one starts.
        const boxes = calls.filter(c => c[0] === 'scribble').map(c => c[1] as { at: number, until: number });
        expect(boxes.map(x => x.at)).toEqual([3, 6, 9]);
        expect(boxes[0].until).toBeLessThanOrEqual(boxes[1].at - 0.35 + 1e-9);
      }
      else if (sc.name === 'outro') {
        expect(names).toEqual(['heading', 'sourceFooter', 'table', 'label', 'node', 'node', 'node']);
        expect(calls[0][1].text).toBe('Resumen');
        // The sources do not fit on one line at the footer size: a pointer to evidence.md instead, with no prefix added.
        expect(calls[1][1]).toMatchObject({ text: 'Fuentes: ver evidence.md', prefix: '' });
        expect(calls[2][1].rows).toEqual(demo.criteria.map(c => [c.id, c.text]));
        // 3 rows and the header appear within 1.5 s, and each row's verdict lands in turn from the first beat.
        const tb = calls[2][1] as { at: number, step: number };
        expect(tb.at + 4 * tb.step).toBeLessThanOrEqual(1.5);
        const states = calls.filter(c => c[0] === 'node').map(c => c[1] as { text: string, at: number });
        expect(states.map(x => x.text)).toEqual(['Cumple', 'Cumple', 'Cumple']);
        expect(states.map(x => Math.round(x.at * 100) / 100)).toEqual([0.6, 1.05, 1.5]);
      }
      else {
        const title = demo.criteria.find(c => c.id === sc.name)!.title;
        // No heading: the section tag carries the title; the browser takes the whole content area.
        expect(names).not.toContain('heading');
        expect(names.slice(0, 3)).toEqual(['sectionTag', 'footage', 'follow']);
        expect(calls[0][1]).toMatchObject({ index: Number(sc.name.slice(2)), total: 3, name: title, zoomFade: 0.03 });
        expect(calls[1][1]).toEqual({ id: 'cam', clip: sc.name, frame: 'browser', segments: expect.any(Array), timeSkip: true, at: FOOTAGE_AT, area: { x: 80, y: 120, w: 1760, h: 870 } });
        expect(calls[2][1]).toEqual({ footage: 'cam', zoom: 1.4, finalReset: false });
        expect(names.filter(n => n === 'stamp')).toHaveLength(1);
        expect(names.at(-1)).toBe('sourceFooter');
        // One short source line: the criterion's backstage source when it has one, else the first source; it fades with the zoom.
        const crit = demo.criteria.find(c => c.id === sc.name)!;
        expect(calls.at(-1)![1]).toMatchObject({ text: crit.backstage?.source ?? demo.sources[0], zoomFade: 0.03 });
        if (sc.name === 'ac2') {
          expect(names).toEqual(['sectionTag', 'footage', 'follow', 'backstage', 'label', 'flow', 'exit', 'scribble', 'backstage', 'node', 'stamp', 'label', 'label', 'sourceFooter']);
          // The window comes from the footage item, not from raw clip times.
          expect(calls[3][1]).toEqual({ footage: 'cam', at: 3.5, until: 9 });
          const label = calls[4][1] as { text: string, rect: { y: number }, at: number };
          const flow = calls[5][1] as { steps: string[], at: number, runAt: number, per: number, step: number, dwell: number, area: { y: number } };
          expect(label.text).toBe('El pago se procesa y se guarda la matrícula');
          expect(label.rect.y).toBeLessThan(flow.area.y);
          expect(flow.steps).toEqual(['Pago en proceso', 'Pago simulado completado', 'Matrícula guardada']);
          // The last link ends at least 1.5 s before the window does.
          const done = flow.runAt + (flow.steps.length - 2) * (flow.per + flow.dwell) + flow.per;
          expect(done).toBeLessThanOrEqual(9 - 1.5);
          expect(calls[6][1]).toMatchObject({ targets: ['bs', 'bs-what'], at: 8.8 });
        }
        else { expect(names.filter(n => n === 'backstage')).toHaveLength(1); }
        const box = calls.find(c => c[0] === 'scribble')![1] as { kind: string, color: string, at: number, until: number, target: { x: number, y: number, w: number, h: number } };
        // The proof is boxed in the page (proof rect { x: 100, y: 50, w: 200, h: 40 } moved by toScene, then kept 24 px inside the page { x: 200, w: 1000 }: x from 224, so w 76), timed with the proof.
        expect(box).toMatchObject({ kind: 'box', color: 'good', target: { x: 224, y: 350, w: 76, h: 40 } });
        expect(box.at).toBeCloseTo(8.15, 5);
        // The verdict card comes once the box has been held 1.6 s and the camera's last reset (here 1.6 s) is over; the page dims without blur.
        const dim = calls.filter(c => c[0] === 'backstage').at(-1)![1] as { at: number, until: number, blur: number, dim: number };
        expect(dim.at).toBeCloseTo(8.15 + 1.7 + 0.3, 5);
        // The dim stays to the end of the scene, with the card.
        expect(dim).toMatchObject({ blur: 0 });
        expect('until' in dim).toBe(false);
        expect(dim.dim).toBeCloseTo(0.55, 5);
        // The box has faded out (0.35 s) before the stamp lands, and was held at least 1.6 s.
        expect(box.until).toBeCloseTo(dim.at - 0.4, 5);
        expect(box.until - box.at).toBeGreaterThanOrEqual(1.6 - 1e-9);
        // The box is completely gone (until + its 0.35 s fade) before the stamp lands: no overlap frame with the card.
        expect(box.until + 0.35).toBeLessThanOrEqual((calls.find(c => c[0] === 'stamp')![1] as { at: number }).at);
        const card = calls.find(c => c[0] === 'stamp')![1] as { text: string, at: number };
        expect(card.text).toBe('Cumple');
        // The card is in at once: the panel is opaque within a frame and the dim ramp is 0.2 s.
        expect(card.at).toBeCloseTo(dim.at + 0.03, 5);
        expect(dim).toMatchObject({ ramp: 0.2 });
        expect((calls.find(c => c[0] === 'node' && (c[1] as { id: string }).id === 'vc-card')![1] as { dur: number }).dur).toBeLessThanOrEqual(0.05);
        // The card holds the literal criterion text (and its id) over the browser.
        const labels = calls.filter(c => c[0] === 'label').map(c => (c[1] as { text: string }).text);
        expect(labels).toEqual(expect.arrayContaining([sc.name, crit.text]));
        // Nothing exits: the card stays to the end of the scene.
        expect(calls.some(c => c[0] === 'exit' && (c[1] as { targets: string[] }).targets.includes('vc-card'))).toBe(false);
      }
    }
  });

  test('the verdict card starts only after the last camera move that ends the proof zoom', async () => {
    const dir = temp();
    writeFileSync(join(dir, 'scene.js'), source);
    const mod = await import(join(dir, 'scene.js')) as { default: (kit: unknown) => { scenes: Array<{ name: string, build: (s: unknown) => void }> } };
    const sc = mod.default({ scene: (d: unknown) => d, clamp: (v: number, a: number, b: number) => Math.min(b, Math.max(a, v)) }).scenes.find(x => x.name === 'ac1')!;
    const calls: Array<[string, Record<string, unknown>]> = [];
    const footage = { end: 12, backstages: [], sceneAt: (c: number) => c, toScene: (r: { x: number, y: number, w: number, h: number }) => ({ ...r, y: r.y + 300 }) };
    const target: Record<string, unknown> = { area: {}, style: { defaults: { nodePx: 40 } }, reg: { get: () => ({ x: 200, y: 300, w: 1000, h: 600 }) } };
    // A long proof hold: the camera only returns to 1x at 14.6 s.
    const s = new Proxy(target, { get: (tg, k: string) => tg[k] ?? ((o: Record<string, unknown>) => { calls.push([k, o]); return k === 'footage' ? footage : k === 'follow' ? { resets: [{ at: 14, dur: 0.6 }], focuses: [] } : undefined; }) });
    sc.build(s);
    const dim = calls.filter(c => c[0] === 'backstage').at(-1)![1] as { at: number };
    expect(dim.at).toBeCloseTo(14.6 + 0.3, 5);
  });

  test('the proof zoom stays until the verdict card, which is HUD; the camera goes back to 1x behind it', async () => {
    const dir = temp();
    writeFileSync(join(dir, 'scene.js'), source);
    const mod = await import(join(dir, 'scene.js')) as { default: (kit: unknown) => { scenes: Array<{ name: string, build: (s: unknown) => void }> } };
    const sc = mod.default({ scene: (d: unknown) => d, clamp: (v: number, a: number, b: number) => Math.min(b, Math.max(a, v)) }).scenes.find(x => x.name === 'ac1')!;
    const calls: Array<[string, Record<string, unknown>]> = [];
    const made: Record<string, Record<string, unknown>> = {};
    const footage = { end: 12, backstages: [], sceneAt: (c: number) => c, toScene: (r: { x: number, y: number, w: number, h: number }) => ({ ...r, y: r.y + 300 }) };
    const target: Record<string, unknown> = {
      area: {},
      style: { defaults: { nodePx: 40 } },
      reg: { get: () => ({ x: 200, y: 300, w: 1000, h: 600 }) },
      camera: { focus: (...a: unknown[]) => calls.push(['camera.focus', { a }]), reset: (...a: unknown[]) => calls.push(['camera.reset', { a }]) },
    };
    const s = new Proxy(target, {
      get: (tg, k: string) => tg[k] ?? ((o: Record<string, unknown>) => {
        calls.push([k, o]);
        if (k === 'footage') { return footage; }
        if (k === 'follow') { return { resets: [], focuses: [{ id: 'cam.focus-1', at: 8, dur: 0.6 }] }; }
        made[(o.id as string | undefined) ?? k] = {};
        return made[(o.id as string | undefined) ?? k];
      }),
    });
    sc.build(s);
    // follow does not reset after the last proof ...
    expect(calls.find(c => c[0] === 'follow')![1]).toMatchObject({ finalReset: false });
    // ... the card items are HUD (unscaled over the whole page, camera still zoomed) ...
    for (const id of ['vc-card', 'vc-stamp', 'vc-id', 'vc-text']) { expect(made[id].hud).toBe(true); }
    // ... and the camera keeps the proof framing as a plain framing until the card is up, then resets behind it.
    const dim = calls.filter(c => c[0] === 'backstage').at(-1)![1] as { at: number };
    const focus = calls.find(c => c[0] === 'camera.focus')![1] as { a: [unknown, number, number, { zoom: number }] };
    const reset = calls.find(c => c[0] === 'camera.reset')![1] as { a: [number, number] };
    expect(focus.a[1]).toBeCloseTo(dim.at - 0.03, 5);
    expect(reset.a[0]).toBeCloseTo(dim.at + 0.1, 5);
    expect(reset.a[0]).toBeGreaterThan(dim.at);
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
      writeFileSync(join(dir, 'footage', id, 'clip.json'), JSON.stringify(fresh(dir, id, c)));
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
    expect(text).toContain('- ac2: Ejemplo ilustrativo: pago simulado');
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

describe('deliverable: one answer for deliver and receipt (real Chrome)', () => {
  const dir = exampleDir();
  const demo = loadDemo(dir);
  const verdicts = new Map<string, { pass: boolean, findings: unknown[] }>();
  let reviewId = '';
  let noMp4 = false;
  /** review/review.json as review writes it (hash of the exported MP4 when there is one, the scene's generation), then the verdicts after it. */
  const freshReview = async (): Promise<void> => {
    const mp4 = await exportedMp4(dir);
    mkdirSync(join(dir, 'review', 'verdicts'), { recursive: true });
    // A review is of an exported video: make one when the test has none yet.
    if (!existsSync(mp4) && !noMp4) { writeFileSync(mp4, 'first export'); }
    reviewId = `review-${Date.now()}-${Math.random()}`;
    writeFileSync(join(dir, 'review', 'review.json'), JSON.stringify({ version: 1, mp4: existsSync(mp4) ? { file: mp4, sha256: sha256File(mp4) } : null, generatedFrom: sceneGeneratedFrom(dir), criteria: criteriaFingerprint(loadDemo(dir)), reviewId }));
    for (const [verifier, v] of verdicts) { writeFileSync(join(dir, 'review', 'verdicts', `round-1-${verifier}.json`), JSON.stringify({ verifier, ...v, reviewId })); }
  };
  const setVerdict = (verifier: string, pass: boolean, findings: unknown[] = []) => { verdicts.set(verifier, { pass, findings }); };
  const ago = (file: string, seconds: number) => {
    const d = new Date(Date.now() - seconds * 1000);
    utimesSync(file, d, d);
  };

  test('blocks without review/ or verdicts, passes with them, and reports states, minutes, commit and the gate', async () => {
    const out = spyOn(console, 'log').mockImplementation(() => {});
    const err = spyOn(console, 'error').mockImplementation(() => {});
    try {
      expect(await recordCommand([dir], {})).toBe(0);
      expect(await demoCommand([dir], {})).toBe(0);
      expect(await demoCommand([dir], { evidence: true })).toBe(0);
      const blocked = await deliverable(dir);
      expect(blocked.ok).toBe(false);
      expect(blocked.problems.some(p => p.startsWith('no review/'))).toBe(true);
      expect(blocked.problems.some(p => p.includes('the gate has no verdict from coverage, craft, comprehension, truth'))).toBe(true);
      expect(blocked.criteria.map(r => r.minute)).toEqual([null, null, null]);

      for (const v of ['coverage', 'comprehension', 'truth']) { setVerdict(v, true); }
      setVerdict('craft', true, [{ severity: 'minor', issue: 'the stamp is a little big' }]);
      await freshReview();
      const ok = await deliverable(dir);
      expect(ok.problems).toEqual([]);
      expect(ok.ok).toBe(true);
      expect(ok.state).toBe('Cumple');
      expect(ok.gate).toMatchObject({ present: true, passed: true, missing: [], stale: [], rounds: 1, open: ['minor: the stamp is a little big'] });
      expect(ok.commit).toBeNull();
      expect(ok.warnings).toContain('demo.json has no "commit": this video cannot be tied to a pull request commit');
      expect(ok.title).toBe(demo.title);
      expect(ok.preview).toBe('file:///release-demo/app');
      expect(ok.recordedAt!.from <= ok.recordedAt!.to).toBe(true);
      // The minutes are the ones evidence.md has.
      const md = readFileSync(join(dir, 'evidence.md'), 'utf8');
      expect(ok.criteria.map(r => r.id)).toEqual(['ac1', 'ac2', 'ac3']);
      for (const r of ok.criteria) {
        expect(r.state).toBe('Cumple');
        expect(r.text).toBe(demo.criteria.find(c => c.id === r.id)!.text);
        expect(md).toContain(`| ${r.id} | ${r.text} | ${r.minute} | Cumple |`);
        expect(r.t).toBeGreaterThan(0);
      }

      // A gate that did not pass does not block delivery: the total says so.
      setVerdict('craft', false, [{ severity: 'major', issue: 'the cursor misses the button' }]);
      await freshReview();
      const failed = await deliverable(dir);
      expect(failed.ok).toBe(true);
      expect(failed.state).toBe('No pasó la revisión del video');
      expect(failed.gate).toMatchObject({ passed: false, open: ['major: the cursor misses the button'] });

      // A hand-made scene is refused, or allowed and then every verdict says Revisar.
      setVerdict('craft', true);
      const scene = readFileSync(join(dir, 'scene.js'), 'utf8');
      writeFileSync(join(dir, 'scene.js'), scene.replace(/^export const generatedFrom = .*$/m, ''));
      await freshReview();
      const refused = await deliverable(dir);
      expect(refused.ok).toBe(false);
      expect(refused.problems[0]).toContain('scene.js has no generatedFrom');
      const hand = await deliverable(dir, { allowHandScene: true });
      expect(hand.ok).toBe(true);
      expect(hand.handScene).toBe(true);
      expect(hand.state).toBe('Revisar');
      expect(hand.criteria.every(r => r.state === 'Revisar')).toBe(true);
      writeFileSync(join(dir, 'scene.js'), scene);
      await freshReview();

      // A clip recorded again after the scene: the scene is older than it.
      const file = join(dir, 'footage', 'ac2', 'clip.json');
      const clip = JSON.parse(readFileSync(file, 'utf8')) as ClipMeta;
      writeFileSync(file, JSON.stringify({ ...clip, recordedAt: '2099-01-01T00:00:00.000Z' }));
      expect((await deliverable(dir)).problems.some(p => p.includes('scene.js is older than the clips of ac2'))).toBe(true);
      writeFileSync(file, JSON.stringify(clip));
      await freshReview();
      expect((await deliverable(dir)).problems).toEqual([]);
    }
    finally { out.mockRestore(); err.mockRestore(); }
  }, 240_000);

  test('B2: a review or a verdict made for an older video does not count', async () => {
    const mp4 = await exportedMp4(dir);
    const review = join(dir, 'review', 'review.json');
    const out = spyOn(console, 'log').mockImplementation(() => {});
    const err = spyOn(console, 'error').mockImplementation(() => {});
    try {
      for (const v of ['coverage', 'craft', 'comprehension', 'truth']) { setVerdict(v, true); }
      await freshReview();
      expect((await deliverable(dir)).ok).toBe(true);

      // review/ older than scene.js, or than a clip.
      ago(review, 600);
      let d = await deliverable(dir);
      expect(d.ok).toBe(false);
      expect(d.problems.some(p => p.includes('review/ is older than scene.js') && p.includes('run review'))).toBe(true);
      expect(d.problems.some(p => p.includes('review/ is older than the clips of ac1, ac2, ac3'))).toBe(true);
      // ... and every verdict is then older than review.json's mtime once review is rewritten without them.
      await freshReview();
      ago(join(dir, 'review', 'verdicts', 'round-1-craft.json'), 600);
      d = await deliverable(dir);
      expect(d.ok).toBe(false);
      expect(d.gate).toMatchObject({ present: false, passed: false, missing: ['craft'], stale: ['craft'] });
      expect(d.problems.some(p => p.includes('the verdicts of craft are older than review/'))).toBe(true);
      expect(d.state).toBe('No pasó la revisión del video');
      await freshReview();

      // A review made before any export has no MP4 hash: it did not review a video, so it clears none.
      rmSync(mp4);
      noMp4 = true;
      await freshReview();
      noMp4 = false;
      writeFileSync(mp4, 'first export');
      d = await deliverable(dir);
      expect(d.ok).toBe(false);
      expect(d.problems.some(p => p.includes('review/ has no MP4 hash') && p.includes('export'))).toBe(true);
      await freshReview();
      expect((await deliverable(dir)).ok).toBe(true);
      writeFileSync(mp4, 'second export, different bytes');
      d = await deliverable(dir);
      expect(d.ok).toBe(false);
      expect(d.problems.some(p => p.includes('review/ was made for another video (the MP4 it reviewed differs'))).toBe(true);

      // The scene was generated again from other clips: the review names another generation.
      writeFileSync(mp4, 'first export');
      await freshReview();
      writeFileSync(review, JSON.stringify({ version: 1, mp4: { sha256: sha256File(mp4) }, generatedFrom: { ac1: { flowHash: 'x', recordedAt: 'y' } }, criteria: criteriaFingerprint(loadDemo(dir)), reviewId }));
      for (const [verifier, v] of verdicts) { writeFileSync(join(dir, 'review', 'verdicts', `round-1-${verifier}.json`), JSON.stringify({ verifier, ...v, reviewId })); }
      expect((await deliverable(dir)).problems).toEqual([expect.stringContaining('review/ was made for another generation of scene.js')]);
      rmSync(mp4);
      await freshReview();
    }
    finally { out.mockRestore(); err.mockRestore(); }
  }, 120_000);

  test('a review with a null or missing MP4 hash is refused; deliverable checks the MP4 it is given, never the default one', async () => {
    const out = spyOn(console, 'log').mockImplementation(() => {});
    const err = spyOn(console, 'error').mockImplementation(() => {});
    try {
      for (const v of ['coverage', 'craft', 'comprehension', 'truth']) { setVerdict(v, true); }
      const review = join(dir, 'review', 'review.json');
      const mp4 = await exportedMp4(dir);
      await freshReview();
      const base = JSON.parse(readFileSync(review, 'utf8')) as Record<string, unknown>;
      const rewrite = (over: Record<string, unknown>) => {
        writeFileSync(review, JSON.stringify({ ...base, ...over }));
        for (const [verifier, v] of verdicts) { writeFileSync(join(dir, 'review', 'verdicts', `round-1-${verifier}.json`), JSON.stringify({ verifier, ...v, reviewId })); }
      };
      // "mp4": null, "mp4" missing, an empty hash: none of them reviewed a video.
      for (const over of [{ mp4: null }, { mp4: undefined }, { mp4: { sha256: '' } }, { mp4: { file: 'x' } }]) {
        rewrite(over);
        const d = await deliverable(dir);
        expect(d.ok).toBe(false);
        expect(d.problems.some(p => p.includes('review/ has no MP4 hash'))).toBe(true);
      }
      // A delivered MP4 outside the default path: the review made for exactly that file clears it; the default one does not.
      const other = join(temp(), 'delivered.mp4');
      writeFileSync(other, 'the video that is delivered');
      rewrite({ mp4: { file: other, sha256: sha256File(other) } });
      expect((await deliverable(dir, { mp4: other })).ok).toBe(true);
      const viaDefault = await deliverable(dir);
      expect(viaDefault.ok).toBe(false);
      expect(viaDefault.problems.some(p => p.includes('review/ was made for another video'))).toBe(true);
      // The other way round: reviewed the default file, delivering another one is refused (no fallback to the default).
      rewrite({ mp4: { file: mp4, sha256: sha256File(mp4) } });
      expect((await deliverable(dir)).ok).toBe(true);
      const elsewhere = await deliverable(dir, { mp4: other });
      expect(elsewhere.ok).toBe(false);
      expect(elsewhere.problems.some(p => p.includes('review/ was made for another video') && p.includes(other))).toBe(true);
      // A delivered MP4 that does not exist cannot match any review.
      expect((await deliverable(dir, { mp4: join(dir, 'nope.mp4') })).problems.some(p => p.includes('another video') && p.includes('no MP4'))).toBe(true);
      await freshReview();
    }
    finally { out.mockRestore(); err.mockRestore(); }
  }, 120_000);

  test('demo.json criteria edited after review (id, text or title) are not what the video shows: refused until demo, export and review run again', async () => {
    const out = spyOn(console, 'log').mockImplementation(() => {});
    const err = spyOn(console, 'error').mockImplementation(() => {});
    const original = readFileSync(join(dir, 'demo.json'), 'utf8');
    try {
      for (const v of ['coverage', 'craft', 'comprehension', 'truth']) { setVerdict(v, true); }
      await freshReview();
      expect((await deliverable(dir)).ok).toBe(true);
      const edit = (fn: (c: Record<string, unknown>) => void) => {
        const raw = JSON.parse(original) as { criteria: Array<Record<string, unknown>> };
        fn(raw.criteria[1]);
        writeFileSync(join(dir, 'demo.json'), JSON.stringify(raw));
      };
      edit((c) => { c.text = 'Otro texto del criterio'; });
      let d = await deliverable(dir);
      expect(d.ok).toBe(false);
      expect(d.problems.some(p => p.includes('demo.json\'s criteria no longer match what the video shows') && p.includes('run demo') && p.includes('export and review again'))).toBe(true);
      edit((c) => { c.title = 'Otro titulo aqui'; });
      expect((await deliverable(dir)).problems.some(p => p.includes('demo.json\'s criteria no longer match'))).toBe(true);
      // A review from before the fingerprint existed does not match either.
      writeFileSync(join(dir, 'demo.json'), original);
      const review = join(dir, 'review', 'review.json');
      const manifest = JSON.parse(readFileSync(review, 'utf8')) as Record<string, unknown>;
      delete manifest.criteria;
      writeFileSync(review, JSON.stringify(manifest));
      for (const [verifier, v] of verdicts) { writeFileSync(join(dir, 'review', 'verdicts', `round-1-${verifier}.json`), JSON.stringify({ verifier, ...v, reviewId })); }
      d = await deliverable(dir);
      expect(d.problems.some(p => p.includes('demo.json\'s criteria no longer match'))).toBe(true);
      await freshReview();
      expect((await deliverable(dir)).ok).toBe(true);
    }
    finally { writeFileSync(join(dir, 'demo.json'), original); out.mockRestore(); err.mockRestore(); }
  }, 120_000);

  test('a verdict stamped with another review id, or with none (copied back from an older review), does not count', async () => {
    const out = spyOn(console, 'log').mockImplementation(() => {});
    const err = spyOn(console, 'error').mockImplementation(() => {});
    try {
      for (const v of ['coverage', 'craft', 'comprehension', 'truth']) { setVerdict(v, true); }
      await freshReview();
      const verdictFile = (v: string) => join(dir, 'review', 'verdicts', `round-1-${v}.json`);
      // The runner stamps the review id: the right one counts, another one is the verdict of an older review.
      writeFileSync(verdictFile('craft'), JSON.stringify({ verifier: 'craft', pass: true, findings: [], reviewId }));
      expect((await deliverable(dir)).gate).toMatchObject({ present: true, stale: [] });
      writeFileSync(verdictFile('craft'), JSON.stringify({ verifier: 'craft', pass: true, findings: [], reviewId: 'an-older-review' }));
      const d = await deliverable(dir);
      expect(d.ok).toBe(false);
      expect(d.gate).toMatchObject({ present: false, missing: ['craft'], stale: ['craft'] });
      // An unstamped verdict (a `cp -p` of an old one keeps a fresh-looking mtime) does not count either.
      writeFileSync(verdictFile('craft'), JSON.stringify({ verifier: 'craft', pass: true, findings: [] }));
      const u = await deliverable(dir);
      expect(u.ok).toBe(false);
      expect(u.gate).toMatchObject({ present: false, missing: ['craft'], stale: ['craft'] });
      await freshReview();
    }
    finally { out.mockRestore(); err.mockRestore(); }
  }, 120_000);

  test('B2, the reviewer case: an old review, a clip recorded again, demo and export again: deliver refuses until review and the gate run again', async () => {
    const out = spyOn(console, 'log').mockImplementation(() => {});
    const err = spyOn(console, 'error').mockImplementation(() => {});
    try {
      const mp4 = await exportedMp4(dir);
      writeFileSync(mp4, 'export of the first video');
      await freshReview();
      expect((await deliverable(dir)).ok).toBe(true);
      // The app changed: ac1 is recorded again, the scene regenerated, the MP4 exported again. review/ and its verdicts stay.
      expect(await recordCommand([dir], { clip: 'ac1' })).toBe(0);
      expect(await demoCommand([dir], {})).toBe(0);
      const old = new Date(Date.now() - 5000);
      utimesSync(mp4, old, old);
      writeFileSync(mp4, 'export of the second video');
      const d = await deliverable(dir);
      expect(d.ok).toBe(false);
      expect(d.problems.some(p => p.includes('review/ is older than'))).toBe(true);
      expect(d.problems.some(p => p.includes('review/ was made for another video'))).toBe(true);
      // review itself refuses an MP4 older than the scene or a clip, telling to export first.
      const oldMp4 = new Date(Date.now() - 600_000);
      utimesSync(mp4, oldMp4, oldMp4);
      const { reviewDemo } = await import('./review.ts');
      const refused = await reviewDemo(dir).then(() => '', (e: Error) => e.message);
      expect(refused).toContain('is older than scene.js and the clips of ac1');
      expect(refused).toContain('first');
      // Export again, review again (it records the MP4's hash and the scene's generation), then the gate: deliverable.
      writeFileSync(mp4, 'export of the second video, again');
      await reviewDemo(dir);
      const manifest = JSON.parse(readFileSync(join(dir, 'review', 'review.json'), 'utf8')) as { mp4: { sha256: string, bytes: number } | null, generatedFrom: unknown };
      expect(manifest.mp4).toMatchObject({ sha256: sha256File(mp4), bytes: 'export of the second video, again'.length });
      expect(manifest.generatedFrom).toEqual(sceneGeneratedFrom(dir));
      // review also records the criteria as the video shows them and its own identity.
      expect((manifest as unknown as { criteria: string, reviewId: string }).criteria).toBe(criteriaFingerprint(loadDemo(dir)));
      expect((manifest as unknown as { reviewId: string }).reviewId).toMatch(/^[0-9a-f-]{36}$/);
      expect((await deliverable(dir)).problems.some(p => p.includes('the gate has no verdict'))).toBe(true);
      await freshReview();
      expect((await deliverable(dir)).ok).toBe(true);
    }
    finally { out.mockRestore(); err.mockRestore(); }
  }, 240_000);

  test('a clip of another commit blocks delivery', async () => {
    const raw = JSON.parse(readFileSync(join(dir, 'demo.json'), 'utf8')) as Record<string, unknown>;
    raw.commit = 'abcdef1234567';
    raw.repo = 'o/n';
    writeFileSync(join(dir, 'demo.json'), JSON.stringify(raw));
    const d = await deliverable(dir);
    expect(d.ok).toBe(false);
    expect(d.problems.filter(p => p.includes('recorded for commit none but demo.json says abcdef1234567')).map(p => p.split(':')[0])).toEqual(['ac1', 'ac2', 'ac3']);
    expect(d.commit).toEqual({ repo: 'o/n', sha: 'abcdef1234567' });
    delete raw.commit;
    delete raw.repo;
    writeFileSync(join(dir, 'demo.json'), JSON.stringify(raw));
  });
});

describe('narration anchors', () => {
  const crit = (say: unknown): Criterion => ({ id: 'x', text: 't', title: 'Dos palabras', flow: 'f', say: say as Criterion['say'] });
  const staged = clip({
    duration: 12,
    events: [
      { type: 'chapter', t: 0, id: 'x' },
      { type: 'step', do: 'fill', t: 1, end: 2 },
      { type: 'step', do: 'click', t: 3, end: 3.2 },
      { type: 'step', do: 'click', t: 4, end: 4.2 },
      { type: 'backstage', t: 6, end: 9, id: 'b', what: 'w' },
      { type: 'proof', t: 10, rect: { x: 0, y: 0, w: 1, h: 1 } },
    ],
  });
  const beats = (...on: Array<string | undefined>) => on.map((o, i) => ({ text: `beat ${i}`, ...(o === undefined ? {} : { on: o }) }));
  const resolve = (say: unknown, c = staged) => resolveSay(crit(say), c) as unknown as Array<Record<string, unknown>>;

  test('validation accepts the anchors and refuses unknown ones, "on" with "at", and anchors outside a criterion', () => {
    const v = (say: unknown, key = 'criteria') => validateDemo(base({ [key]: key === 'criteria' ? [{ id: 'a', text: 't', title: 'Dos palabras', flow: 'flows/ac1.flow.json', say }] : say }), EXAMPLE);
    for (const on of ['start', 'click', 'click:2', 'fill:1', 'select:3', 'backstage', 'proof']) { expect(() => v(beats(on))).not.toThrow(); }
    for (const on of ['clicks', 'click:0', 'click:-1', 'click:x', 'hover:1', 'proof:2', '']) { expect(message(() => v(beats(on)))).toContain('criteria[0].say[0].on" must be one of start, click:N'); }
    expect(message(() => v([{ text: 'a', on: 'start', at: 1 }]))).toContain('"on" and "at"');
    // Intro and outro have no footage to anchor to.
    expect(message(() => v({ say: beats('start') }, 'intro'))).toContain('unknown field "intro.say[0].on"');
  });

  test('an anchor becomes at: the event scene time minus 0.3 s, never before the transition in ends, and "on" is stripped', () => {
    const quick: VoiceLengths = () => 0.3;
    const plan = planCriterion(crit([{ on: 'start', text: 'a' }, { on: 'fill:1', text: 'b', key: 'k', hold: 0.1 }, { on: 'click', text: 'c' }, { on: 'click:2', text: 'd', spoken: 'e' }, { on: 'backstage', text: 'f' }, { on: 'proof', text: 'g' }]), staged, quick);
    const r = plan.say as unknown as Array<Record<string, unknown>>;
    const { segs } = footagePlan(staged, plan.segments);
    const at = (ct: number) => Math.round((planSceneAt(segs, ct)! - 0.3) * 100) / 100;
    // The first beat waits for the incoming transition (0.5 s) plus 0.1 s; the others sit 0.3 s before their event.
    expect(r.map(b => b.at)).toEqual([0.6, 0.7 + 0.6 - 0.3 > 0.6 ? at(1) : 0.6, at(3), at(4), at(6), at(10)]);
    expect(r[0].at).toBe(0.6);
    for (const b of r) { expect('on' in b).toBe(false); }
    // Other fields reach the scene untouched.
    expect(r[1]).toMatchObject({ text: 'b', key: 'k', hold: 0.1 });
    expect(r[3]).toMatchObject({ spoken: 'e' });
    // Short lines never overlap: no hold was needed beyond the first fill (it comes 0.2 s too early).
    expect(plan.segments.filter(s => s.hold !== undefined && s.backstage === undefined).length).toBeLessThanOrEqual(1);
  });

  test('the picture waits for the voice: long beats put a hold right before the next anchored event and shift the rest', () => {
    const long: VoiceLengths = () => 3;
    const free = planCriterion(crit([{ on: 'fill:1', text: 'a' }, { on: 'click', text: 'b' }, { on: 'backstage', text: 'c' }, { on: 'proof', text: 'd' }]), staged, () => 0.1);
    const plan = planCriterion(crit([{ on: 'fill:1', text: 'a' }, { on: 'click', text: 'b' }, { on: 'backstage', text: 'c' }, { on: 'proof', text: 'd' }]), staged, long);
    const beats = plan.say as unknown as Array<{ at: number }>;
    // No beat starts before the previous one ends (3 s) plus the 0.25 s gap.
    for (let i = 1; i < beats.length; i++) { expect(beats[i].at).toBeGreaterThanOrEqual(beats[i - 1].at + 3.25 - 1e-6); }
    expect(beats[0].at).toBeGreaterThanOrEqual(0.6);
    // The holds are frozen frames 0.1 s before the delayed events: clip times 2.9 (click) and 5.9 (backstage), only where needed.
    const holds = plan.segments.filter(s => s.hold !== undefined && s.backstage === undefined).map(s => s.from);
    expect(holds).toContain(2.9);
    expect(holds).toContain(5.9);
    // The proof needs none: the 4.5 s backstage hold already gives the backstage beat its time.
    expect(holds).not.toContain(9.9);
    // The anchored events are where the beats say (at + 0.3 s), in the plan the scene plays.
    const { segs, play } = footagePlan(staged, plan.segments);
    for (const [i, ct] of [[0, 1], [1, 3], [2, 6], [3, 10]] as const) { expect(planSceneAt(segs, ct)! - 0.3).toBeCloseTo(Math.max(beats[i].at, 0.3), 1); }
    // Later times shift: the proof is later than with short beats, and the play length grew by the holds.
    const freeSegs = footagePlan(staged, free.segments).segs;
    expect(planSceneAt(segs, 10)!).toBeGreaterThan(planSceneAt(freeSegs, 10)! + 1);
    expect(play).toBeCloseTo(footagePlan(staged, free.segments).play + plan.segments.filter(s => s.hold !== undefined && s.backstage === undefined).reduce((n, s) => n + s.hold!, 0) - free.segments.filter(s => s.hold !== undefined && s.backstage === undefined).reduce((n, s) => n + s.hold!, 0), 5);
    expect(plan.play).toBe(play);
    // The proof time of the evidence uses the same segments.
    expect(proofTime(staged, { name: 'x', start: 10 }, plan.segments)).toBeCloseTo(10 + planSceneAt(segs, 10)!, 5);
    expect(proofTime(staged, { name: 'x', start: 10 })).toBeLessThan(proofTime(staged, { name: 'x', start: 10 }, plan.segments)!);
  });

  test('a hold splits the segment that plays the event and keeps the time skip of a compressed wait on its first part', () => {
    const waited = clip({
      duration: 20,
      events: [
        { type: 'chapter', t: 0, id: 'x' },
        { type: 'step', do: 'click', t: 1, end: 1.1 },
        { type: 'wait', t: 2, end: 12 },
        { type: 'step', do: 'click', t: 13, end: 13.1 },
        { type: 'proof', t: 14, rect: { x: 0, y: 0, w: 1, h: 1 } },
      ],
    });
    const plan = planCriterion(crit([{ on: 'click:1', text: 'a' }, { on: 'click:2', text: 'b' }]), waited, () => 4);
    const skip = plan.segments.filter(s => s.skip !== undefined);
    expect(skip).toHaveLength(1);
    const beats = plan.say as unknown as Array<{ at: number }>;
    expect(beats[1].at).toBeGreaterThanOrEqual(beats[0].at + 4.25 - 1e-6);
    // The segments stay contiguous in clip time apart from the holds: nothing was lost or repeated.
    const played = plan.segments.filter(s => s.hold === undefined);
    for (let i = 1; i < played.length; i++) { expect(played[i].from).toBeCloseTo(played[i - 1].to, 5); }
  });

  test('holds that give the cursor time: the first action waits 1.2 s after the transition, and a click or fill needs 0.7 s after the previous step', () => {
    const typed = clip({
      duration: 12,
      events: [
        { type: 'chapter', t: 0, id: 'x' },
        { type: 'step', do: 'goto', t: 0.1, end: 0.3 },
        { type: 'step', do: 'click', t: 0.4, end: 0.5 },
        { type: 'step', do: 'fill', t: 1.2, end: 3 },
        { type: 'step', do: 'click', t: 3.25, end: 3.3 },
        { type: 'step', do: 'hover', t: 6, end: 6.1 },
        { type: 'proof', t: 8, rect: { x: 0, y: 0, w: 1, h: 1 } },
      ],
    });
    const plan = planCriterion(crit('one line'), typed);
    const { segs } = footagePlan(typed, plan.segments);
    const at = (ct: number) => planSceneAt(segs, ct)!;
    // First action: at least 0.5 s (transition) + 1.2 s after the scene starts.
    expect(at(0.4)).toBeGreaterThanOrEqual(0.5 + 1.2 - 1e-6);
    // Fill after a click that ended 0.7 s earlier: nothing added there beyond what the gap already gives; the last click came 0.25 s after the fill ended.
    expect(at(3.25) - at(3)).toBeGreaterThanOrEqual(0.7 - 1e-6);
    expect(at(1.2) - at(0.5)).toBeGreaterThanOrEqual(0.7 - 1e-6);
    // A hover is not an action that needs travel time: no hold before it.
    expect(plan.segments.some(s => s.hold !== undefined && Math.abs(s.from - 5.9) < 0.01)).toBe(false);
    // The holds are frozen frames just before the delayed events, merged with a narration hold at the same moment.
    const holds = plan.segments.filter(s => s.hold !== undefined);
    expect(holds.some(h => h.from <= 0.4 && h.from >= 0.3)).toBe(true);
    expect(holds.some(h => Math.abs(h.from - 3.15) < 0.01)).toBe(true);
    expect(plan.play).toBe(footagePlan(typed, plan.segments).play);
    // Two holds at the same moment are one: anchoring a beat to that click adds to it instead of stacking a second.
    const merged = planCriterion(crit([{ on: 'click:2', text: 'x'.repeat(20) }]), typed, () => 5).segments.filter(s => s.hold !== undefined && Math.abs(s.from - 3.15) < 0.01);
    expect(merged).toHaveLength(1);
  });

  test('beat lengths: the cached length wins over the estimate at 14 characters per second, and the estimate is counted', () => {
    const c = crit([{ on: 'start', text: 'a'.repeat(28) }, { on: 'click', text: 'b'.repeat(14) }]);
    const guessed = planCriterion(c, staged);
    expect(guessed.beats).toBe(2);
    expect(guessed.estimated).toBe(2);
    const cached = planCriterion(c, staged, beat => (beat.text[0] === 'a' ? 5 : undefined));
    expect(cached.estimated).toBe(1);
    const b = cached.say as unknown as Array<{ at: number }>;
    // The first line lasts 5 s (not 2 s), so the click beat starts after it.
    expect(b[1].at).toBeGreaterThanOrEqual(b[0].at + 5.25 - 1e-6);
    expect((guessed.say as unknown as Array<{ at: number }>)[1].at).toBeLessThan(b[1].at);
    // A beat of a string say is one beat; without anchors the plan is the engine's auto plan.
    const plain = planCriterion(crit('one line'), staged);
    expect(plain.beats).toBe(1);
    expect(plain.say).toBe('one line');
  });

  test('a beat without "on" is unchanged (it follows the previous beat); a string or a list without anchors passes through', () => {
    const r = resolve([{ on: 'proof', text: 'a' }, { text: 'b' }]);
    expect(r[1]).toEqual({ text: 'b' });
    const plain = [{ text: 'a' }];
    expect(resolveSay(crit(plain), staged)).toBe(plain);
    expect(resolveSay(crit('one line'), staged)).toBe('one line');
  });

  test('errors name the criterion: an N past the events, a missing event, anchors out of order', () => {
    expect(message(() => resolve(beats('click:3')))).toBe('x: say[0] on "click:3": the clip has 2 click events');
    expect(message(() => resolve(beats('select')))).toBe('x: say[0] on "select": the clip has 0 select events');
    expect(message(() => resolve(beats('fill:2')))).toContain('the clip has 1 fill event');
    expect(message(() => resolve(beats('proof'), clip({ events: [{ type: 'chapter', t: 0 }] })))).toBe('x: say[0] on "proof": the clip has no proof event');
    expect(message(() => resolve(beats('click:2', 'click:1')))).toContain('x: say[1] on "click:1": out of order');
    expect(message(() => resolve(beats('start', 'start')))).toContain('out of order');
  });

  test('checkCoverage reports the anchor errors and generateScene embeds the resolved beats without "on"', () => {
    const demo = validateDemo(base({ criteria: [{ id: 'x', text: 't', title: 'Dos palabras', flow: 'flows/ac1.flow.json', say: beats('click:9') }] }), EXAMPLE);
    expect(checkCoverage(demo, { x: staged }).errors).toEqual(['x: say[0] on "click:9": the clip has 2 click events']);
    const ok = validateDemo(base({ criteria: [{ id: 'x', text: 't', title: 'Dos palabras', flow: 'flows/ac1.flow.json', say: beats('click:2', undefined) }] }), EXAMPLE);
    const src = generateScene(ok, { x: staged });
    expect(src).not.toContain('"on"');
    expect(src).toMatch(/"at":\d/);
    expect(() => generateScene(demo, { x: staged })).toThrow('the clip has 2 click events');
  });

  test('the example narration anchors fit the example clips: no errors and each anchored beat is in order', () => {
    const demo = loadDemo(EXAMPLE);
    const ac2 = demo.criteria[1];
    expect(ac2.say).toHaveLength(4);
    expect((ac2.say as Array<{ on?: string }>).map(b => b.on)).toEqual(['start', 'click:2', 'backstage', 'proof']);
    expect(demo.intro?.say).toBeDefined();
    expect(demo.outro?.say).toBeDefined();
  });
});

describe('freshness: a clip is only evidence for the flow and the app it was recorded from', () => {
  const folder = (): { dir: string, demo: Demo, clips: Record<string, ClipMeta> } => {
    const dir = exampleDir();
    const demo = loadDemo(dir);
    const clips = Object.fromEntries(Object.entries(fullClips(demo)).map(([id, c]) => [id, fresh(dir, id, c)]));
    for (const [id, c] of Object.entries(clips)) {
      mkdirSync(join(dir, 'footage', id), { recursive: true });
      writeFileSync(join(dir, 'footage', id, 'clip.json'), JSON.stringify(c));
    }
    return { dir, demo, clips };
  };
  const quiet = () => ({ out: spyOn(console, 'log').mockImplementation(() => {}), err: spyOn(console, 'error').mockImplementation(() => {}) });

  test('fresh clips pass; each kind of staleness is named per criterion', () => {
    const { dir, demo, clips } = folder();
    expect(checkFreshness(dir, demo, clips)).toEqual([]);
    // No flowHash (an older recorder).
    const { flowHash: _drop, ...noHash } = clips.ac1;
    expect(checkFreshness(dir, demo, { ...clips, ac1: noHash })).toEqual([expect.stringContaining('ac1: footage/ac1/clip.json has no flowHash')]);
    // A step of the flow changed after the clip was recorded (a byte-only change, like a trailing newline, is not a change).
    const flow = join(dir, 'flows', 'ac2.flow.json');
    writeFileSync(flow, `${readFileSync(flow, 'utf8')}\n`);
    expect(checkFreshness(dir, demo, clips)).toEqual([]);
    const edited = JSON.parse(readFileSync(flow, 'utf8')) as { steps: Array<Record<string, unknown>> };
    edited.steps.push({ do: 'pause', ms: 10 });
    writeFileSync(flow, JSON.stringify(edited));
    expect(checkFreshness(dir, demo, clips)).toEqual([expect.stringContaining('ac2: the flow, its storage file, demo.json\'s auth or viewport changed after the clip was recorded')]);
    // Recorded against another app.
    const other = { ...clips, ac3: { ...clips.ac3, baseUrl: 'https://staging.example.test/app/' } };
    expect(checkFreshness(dir, demo, other).at(-1)).toContain('ac3: the clip was recorded against https://staging.example.test/app/ but demo.json points at file://');
    // No baseUrl at all.
    const { baseUrl: _b, ...noBase } = clips.ac3;
    expect(checkFreshness(dir, demo, { ...clips, ac3: noBase }).at(-1)).toContain('ac3: footage/ac3/clip.json has no baseUrl');
    // A missing clip is the coverage check's error, not a freshness one.
    expect(checkFreshness(dir, demo, { ...clips, ac1: undefined })).toEqual([expect.stringContaining('ac2: the flow, its storage file')]);
  });

  test('a failed later recording leaves its .fail.png newer than the old clip: the clip is refused', () => {
    const { dir, demo, clips } = folder();
    const clipFile = join(dir, 'footage', 'ac2', 'clip.json');
    const old = new Date(Date.now() - 60_000);
    utimesSync(clipFile, old, old);
    writeFileSync(join(dir, 'footage', 'ac2.fail.png'), 'png');
    expect(checkFreshness(dir, demo, clips)).toEqual([expect.stringContaining('ac2: a later recording failed (footage/ac2.fail.png is newer than the clip)')]);
    // A .fail.png older than the clip (a failure fixed by a later success) is fine.
    utimesSync(join(dir, 'footage', 'ac2.fail.png'), new Date(Date.now() - 120_000), new Date(Date.now() - 120_000));
    expect(checkFreshness(dir, demo, clips)).toEqual([]);
  });

  test('demo, demo --evidence and review refuse a stale clip (the reviewer case: the old clip stayed after a failed record)', async () => {
    const { dir } = folder();
    const old = new Date(Date.now() - 60_000);
    utimesSync(join(dir, 'footage', 'ac2', 'clip.json'), old, old);
    writeFileSync(join(dir, 'footage', 'ac2.fail.png'), 'png');
    const { out, err } = quiet();
    try {
      expect(await demoCommand([dir], {})).toBe(1);
      expect(String(err.mock.calls.at(-1)?.[0])).toContain('ac2: a later recording failed');
      expect(existsSync(join(dir, 'scene.js'))).toBe(false);
      writeFileSync(join(dir, 'scene.js'), '// generated by explain demo: edit freely; demo --force rewrites it\n');
      expect(await demoCommand([dir], { evidence: true })).toBe(1);
      expect(existsSync(join(dir, 'evidence.md'))).toBe(false);
      const { reviewDemo } = await import('./review.ts');
      expect(await reviewDemo(dir).then(() => '', (e: Error) => e.message)).toContain('ac2: a later recording failed');
    }
    finally { out.mockRestore(); err.mockRestore(); }
  });

  test('app errors make demo exit 1 naming them; --allow-app-errors writes a scene whose verdict says Revisar', async () => {
    const { dir, demo, clips } = folder();
    clips.ac2.events.push({ type: 'error', t: 5, kind: 'console', text: 'boom' }, { type: 'error', t: 6, kind: 'http', status: 404, text: 'GET /x' });
    writeFileSync(join(dir, 'footage', 'ac2', 'clip.json'), JSON.stringify(clips.ac2));
    const { out, err } = quiet();
    try {
      expect(await demoCommand([dir], {})).toBe(1);
      const msg = String(err.mock.calls.at(-1)?.[0]);
      expect(msg).toContain('ac2: console error at 5.0 s: boom');
      expect(msg).not.toContain('HTTP 404');
      expect(existsSync(join(dir, 'scene.js'))).toBe(false);
      expect(await demoCommand([dir], { 'allow-app-errors': true })).toBe(0);
      const scene = readFileSync(join(dir, 'scene.js'), 'utf8');
      expect(scene).toContain('"review":"Revisar"');
      expect(scene).toMatch(/"id":"ac2"[\s\S]*?"review":true/);
      expect(scene).toMatch(/"id":"ac1"[\s\S]*?"review":false/);
    }
    finally { out.mockRestore(); err.mockRestore(); }
    // The generated scene: the review criterion's card and outro row use the warning color and "Revisar".
    const src = generateScene(demo, clips);
    const calls = await buildCriterionCalls(src, 'ac2');
    expect(calls.filter(c => c[0] === 'stamp').map(c => c[1])).toEqual([expect.objectContaining({ text: 'Revisar', color: 'warn' })]);
    expect(calls.filter(c => c[0] === 'scribble').every(c => c[1].color === 'warn')).toBe(true);
    const ok = await buildCriterionCalls(src, 'ac1');
    expect(ok.filter(c => c[0] === 'stamp').map(c => c[1])).toEqual([expect.objectContaining({ text: 'Cumple', color: 'good' })]);
    const outro = await buildCriterionCalls(src, 'outro');
    expect(outro.filter(c => c[0] === 'node').map(c => [c[1].text, c[1].color])).toEqual([['Cumple', 'good'], ['Revisar', 'warn'], ['Cumple', 'good']]);
  });

  test('evidence lists the app errors as warnings, the state Revisar, the recording date and base URL, and the saved state', () => {
    const { demo, clips } = folder();
    clips.ac2.events.push({ type: 'error', t: 5, kind: 'console', text: 'boom' });
    clips.ac3.storage = 'enrolled.storage.json';
    const warnings = checkCoverage(demo, clips, { allowAppErrors: true }).warnings;
    const md = evidenceText(demo, clips, [{ name: 'ac1', start: 6.5 }, { name: 'ac2', start: 20 }, { name: 'ac3', start: 80 }], warnings);
    expect(md).toContain('- ac2: console error at 5.0 s: boom [allowed: the verdict says review]');
    expect(md).toMatch(/\| ac2 \| [^|]+ \| \d\d:\d\d \| Revisar \| - \|/);
    expect(md).toMatch(/\| ac3 \| [^|]+ \| \d\d:\d\d \| Cumple \| enrolled\.storage\.json \|/);
    expect(md).toContain('## Grabación');
    expect(md).toContain('- ac1: grabado 2026-11-29T10:00:00.000Z contra file://');
    expect(md).toContain('- ac3: grabado 2026-11-29T10:00:00.000Z contra file://');
    expect(md).toContain('Parte de un estado guardado: enrolled.storage.json.');
    const en = evidenceText({ ...demo, lang: 'en' }, clips, [], []);
    expect(en).toContain('| ID | Criterion | Minute | State | Saved state |');
    expect(en).toContain('Starts from saved state: enrolled.storage.json.');
  });

  test('a criterion that started from a saved state says so in its chapter: a HUD chip, and nowhere else', async () => {
    const { demo, clips } = folder();
    clips.ac3.storage = 'enrolled.storage.json';
    const src = generateScene(demo, clips);
    expect(src).toContain('"storage":"enrolled.storage.json"');
    expect(src).toContain('"saved":"Parte de un estado guardado"');
    const chip = (await buildCriterionCalls(src, 'ac3')).filter(c => c[0] === 'chip');
    expect(chip).toHaveLength(1);
    expect(chip[0][1]).toMatchObject({ text: 'Parte de un estado guardado', hud: true, zoomFade: 0.03 });
    expect((await buildCriterionCalls(src, 'ac1')).some(c => c[0] === 'chip')).toBe(false);
    expect((await buildCriterionCalls(generateScene({ ...demo, lang: 'en' }, clips), 'ac3')).find(c => c[0] === 'chip')![1].text).toBe('Starts from saved state');
  });
});

describe('recordDemo continues past a failure (real Chrome)', () => {
  test('the other criteria are recorded, the failure is named, the clips carry the flow hash, and demo then exits 1', async () => {
    const dir = exampleDir();
    const demo = loadDemo(dir);
    // The reviewer case: ac2 used to be approved from an old clip after its recording failed.
    mkdirSync(join(dir, 'footage', 'ac2'), { recursive: true });
    writeFileSync(join(dir, 'footage', 'ac2', 'clip.json'), JSON.stringify(fresh(dir, 'ac2', fullClips(demo).ac2)));
    // ac2 now waits for something the app never shows.
    const flowFile = join(dir, 'flows', 'ac2.flow.json');
    const flow = JSON.parse(readFileSync(flowFile, 'utf8')) as { steps: Array<Record<string, unknown>> };
    flow.steps.splice(2, 0, { do: 'waitFor', target: { testid: 'never-shown' }, timeout: 300 });
    writeFileSync(flowFile, JSON.stringify(flow));

    const done: string[] = [];
    const failure = await recordDemo(dir, demo, { onResult: r => done.push(r.clip) }).then(() => undefined, (e: unknown) => e);
    expect(failure).toBeInstanceOf(RecordDemoError);
    const err = failure as RecordDemoError;
    // ac1 and ac3 were recorded although ac2 failed in between.
    expect(done).toEqual(['ac1', 'ac3']);
    expect(err.results.map(r => r.clip)).toEqual(['ac1', 'ac3']);
    expect(err.failures.map(f => f.id)).toEqual(['ac2']);
    expect(err.message).toContain('1 of 3 recordings failed');
    expect(err.message).toContain('- ac2: ');
    // The flowHash is of the flow file's bytes (not of its parsed form), so a later edit is detected.
    for (const id of ['ac1', 'ac3']) {
      const meta = JSON.parse(readFileSync(join(dir, 'footage', id, 'clip.json'), 'utf8')) as ClipMeta;
      // What the recorder wrote is what demo expects: the freshness check and the recorder agree on a real recording.
      expect(meta.flowHash).toBe(expectedRecordingHash(dir, demo, demo.criteria.find(c => c.id === id)!));
      expect(meta.recordedAt).toMatch(/^\d{4}-\d\d-\d\dT/);
    }
    const out = spyOn(console, 'log').mockImplementation(() => {});
    const errs = spyOn(console, 'error').mockImplementation(() => {});
    try {
      // Whatever is left of ac2 (nothing, or the old clip beside a newer .fail.png) is not approved.
      expect(await demoCommand([dir], {})).toBe(1);
      expect(String(errs.mock.calls.at(-1)?.[0])).toContain('ac2:');
      expect(existsSync(join(dir, 'scene.js'))).toBe(false);
    }
    finally { out.mockRestore(); errs.mockRestore(); }
  }, 90_000);
});

/** An explainer folder with the example's flows (and storage files) and fresh hand-made clips. */
function freshFolder(): { dir: string, demo: Demo, clips: Record<string, ClipMeta> } {
  const dir = exampleDir();
  const demo = loadDemo(dir);
  const clips = Object.fromEntries(Object.entries(fullClips(demo)).map(([id, c]) => [id, fresh(dir, id, c)]));
  for (const [id, c] of Object.entries(clips)) {
    mkdirSync(join(dir, 'footage', id), { recursive: true });
    writeFileSync(join(dir, 'footage', id, 'clip.json'), JSON.stringify(c));
  }
  return { dir, demo, clips };
}

describe('freshness covers what the recording ran: storage, auth, viewport and the demo itself', () => {
  const rewrite = (dir: string, over: (d: Record<string, unknown>) => void) => {
    const d = JSON.parse(readFileSync(join(dir, 'demo.json'), 'utf8')) as Record<string, unknown>;
    over(d);
    writeFileSync(join(dir, 'demo.json'), JSON.stringify(d));
    return loadDemo(dir);
  };
  const stale = (dir: string, demo: Demo, clips: Record<string, ClipMeta>) => checkFreshness(dir, demo, clips).map(e => e.split(':')[0]);

  test('nothing changed: every clip is fresh (a flow file touched without changing a step is not a change)', () => {
    const { dir, demo, clips } = freshFolder();
    expect(stale(dir, demo, clips)).toEqual([]);
  });

  test('an emptied or missing storage file makes the criterion that started from it stale', () => {
    const { dir, demo, clips } = freshFolder();
    writeFileSync(join(dir, 'flows', 'enrolled.storage.json'), '{"cookies":[],"origins":[]}');
    expect(stale(dir, demo, clips)).toEqual(['ac3']);
    rmSync(join(dir, 'flows', 'enrolled.storage.json'));
    expect(stale(dir, demo, clips)).toEqual(['ac3']);
  });

  test('a changed demo.json auth (headersEnv, storage) or viewport makes the clips it reaches stale', () => {
    const { dir, clips } = freshFolder();
    // New header for every request: all three flows get it merged in.
    let demo = rewrite(dir, (d) => { d.auth = { headersEnv: { 'x-demo-key': 'DEMO_KEY' } }; });
    expect(stale(dir, demo, clips)).toEqual(['ac1', 'ac2', 'ac3']);
    // A demo-level storage reaches only the flows without their own (ac1 here).
    writeFileSync(join(dir, 'flows', 'start.storage.json'), '{"cookies":[],"origins":[]}');
    demo = rewrite(dir, (d) => { d.auth = { storage: 'flows/start.storage.json' }; });
    expect(stale(dir, demo, clips)).toEqual(['ac1']);
    // The same file with other bytes is a different starting state.
    writeFileSync(join(dir, 'flows', 'start.storage.json'), '{"cookies":[{"name":"s","value":"v","domain":"x","path":"/"}],"origins":[]}');
    expect(stale(dir, demo, clips)).toEqual(['ac1']);
    // A different viewport changes what the page looked like.
    demo = rewrite(dir, (d) => { delete d.auth; d.viewport = { w: 1280, h: 720, dpr: 1 }; });
    expect(stale(dir, demo, clips)).toEqual(['ac1', 'ac2', 'ac3']);
    // Back to the recorded settings: fresh again.
    demo = rewrite(dir, (d) => { d.viewport = { w: 1440, h: 900, dpr: 2 }; });
    expect(stale(dir, demo, clips)).toEqual([]);
  });

  test('a clip recorded with --flow outside the demo (no demo auth, other viewport) is stale', () => {
    const { dir, clips } = freshFolder();
    const demo = rewrite(dir, (d) => { d.auth = { headersEnv: { 'x-demo-key': 'DEMO_KEY' } }; });
    // What record <dir> --flow flows/ac1.flow.json --clip ac1 writes: the flow alone, the recorder's default viewport.
    const outside = { ...clips, ac1: { ...clips.ac1, flowHash: recordingHash({ flow: loadFlow(join(dir, 'flows', 'ac1.flow.json')), storage: null, viewport: { w: 1440, h: 900, dpr: 2 } }) } };
    expect(stale(dir, demo, outside)).toEqual(['ac1', 'ac2', 'ac3']);
    // Without the demo's auth the same clip would be fine, which is why the hash has to include it.
    const plain = rewrite(dir, (d) => { delete d.auth; });
    expect(stale(dir, plain, outside)).toEqual([]);
  });
});

describe('a scene.js older than its clips is refused', () => {
  const written = async () => {
    const f = freshFolder();
    const out = spyOn(console, 'log').mockImplementation(() => {});
    const err = spyOn(console, 'error').mockImplementation(() => {});
    expect(await demoCommand([f.dir], {})).toBe(0);
    return { ...f, out, err };
  };

  test('a scene follows its clips until one is recorded again; the message names the criteria', async () => {
    const { dir, demo, out, err } = await written();
    try {
      expect(sceneStaleness(dir)).toBeUndefined();
      expect(readFileSync(join(dir, 'scene.js'), 'utf8')).toMatch(/^export const generatedFrom = \{"ac1":\{"flowHash":"[0-9a-f]{16}","recordedAt":"2026-11-29T10:00:00.000Z"\}/m);
      // ac2 is recorded again (new recordedAt) and ac3's flow hash changes.
      for (const [id, over] of [['ac2', { recordedAt: '2026-11-30T09:00:00.000Z' }], ['ac3', { flowHash: 'ffffffffffffffff' }]] as const) {
        const file = join(dir, 'footage', id, 'clip.json');
        writeFileSync(file, JSON.stringify({ ...(JSON.parse(readFileSync(file, 'utf8')) as ClipMeta), ...over }));
      }
      expect(sceneStaleness(dir)).toBe(`scene.js is older than the clips of ac2, ac3: run demo ${dir} again`);
      // Running demo again writes a scene that follows the clips.
      expect(await demoCommand([dir], {})).toBe(1); // ac3's hash no longer matches its flow: stale clip, nothing written
      expect(loadDemo(dir).criteria).toHaveLength(demo.criteria.length);
    }
    finally { out.mockRestore(); err.mockRestore(); }
  });

  test('the reviewer case: an exception recorded after demo ran; evidence and review refuse the old scene instead of "Cumple"', async () => {
    const { dir, out, err } = await written();
    try {
      const file = join(dir, 'footage', 'ac2', 'clip.json');
      const clip = JSON.parse(readFileSync(file, 'utf8')) as ClipMeta;
      clip.events.push({ type: 'error', t: 5, kind: 'exception', text: 'Uncaught TypeError' });
      writeFileSync(file, JSON.stringify({ ...clip, recordedAt: '2026-11-30T09:00:00.000Z' }));
      expect(await demoCommand([dir], { 'evidence': true, 'allow-app-errors': true })).toBe(1);
      expect(String(err.mock.calls.at(-1)?.[0])).toContain('scene.js is older than the clips of ac2');
      expect(existsSync(join(dir, 'evidence.md'))).toBe(false);
      const { reviewDemo } = await import('./review.ts');
      expect(await reviewDemo(dir).then(() => '', (e: Error) => e.message)).toContain('scene.js is older than the clips of ac2');
      // check, export, stills and sheet refuse it too (the wiring in index.ts).
      const { main } = await import('./index.ts');
      for (const cmd of ['check', 'export', 'stills', 'sheet']) {
        expect(await main([cmd, dir])).toBe(1);
        expect(String(err.mock.calls.at(-1)?.[0])).toContain('scene.js is older than the clips of ac2');
      }
    }
    finally { out.mockRestore(); err.mockRestore(); }
  });

  test('P1: with a demo.json, a scene without generatedFrom is refused whatever its first line says; --allow-hand-scene marks it hand-made', async () => {
    const { dir, out, err } = await written();
    try {
      const scene = readFileSync(join(dir, 'scene.js'), 'utf8');
      // The generated header is only a comment: dropping the constant (or faking the header) must not get the scene through.
      writeFileSync(join(dir, 'scene.js'), scene.replace(/^export const generatedFrom = .*$/m, ''));
      expect(guardScene(dir)).toMatchObject({ ok: false, handMade: true });
      expect(sceneStaleness(dir)).toContain('scene.js has no generatedFrom');
      writeFileSync(join(dir, 'scene.js'), '// mine\n');
      expect(guardScene(dir).ok).toBe(false);
      expect(guardScene(dir, { allowHandScene: true })).toEqual({ ok: true, handMade: true });
      expect(sceneStaleness(dir, { allowHandScene: true })).toBeUndefined();
      // No demo.json: not a release demo, nothing to check.
      rmSync(join(dir, 'demo.json'));
      expect(guardScene(dir)).toEqual({ ok: true, handMade: false });
    }
    finally { out.mockRestore(); err.mockRestore(); }
  });

  test('P1 and P2: check, export, stills, sheet, build, preview, review and --evidence refuse a hand-made scene; the flag lets build through', async () => {
    const { dir, out, err } = await written();
    try {
      writeFileSync(join(dir, 'scene.js'), 'export default ({ scene }) => ({ title: \'x\', scenes: [scene({ name: \'a\', dur: 3, build(s) { s.heading({ text: \'x\' }); } })] });\n');
      const { main } = await import('./index.ts');
      for (const cmd of ['check', 'export', 'stills', 'sheet', 'build', 'preview']) {
        expect(await main([cmd, dir])).toBe(1);
        expect(String(err.mock.calls.at(-1)?.[0])).toContain('scene.js has no generatedFrom');
      }
      const { reviewDemo } = await import('./review.ts');
      expect(await reviewDemo(dir).then(() => '', (e: Error) => e.message)).toContain('scene.js has no generatedFrom');
      expect(await demoCommand([dir], { evidence: true })).toBe(1);
      expect(String(err.mock.calls.at(-1)?.[0])).toContain('scene.js has no generatedFrom');
      // Explicitly allowed, a build goes through.
      expect(await main(['build', dir, '--allow-hand-scene'])).toBe(0);
    }
    finally { out.mockRestore(); err.mockRestore(); }
  });
});

describe('commit: the video belongs to the deployed commit demo.json names', () => {
  const SHA = '0123456789abcdef0123456789abcdef01234567';

  test('commit is 7 to 40 hex characters and repo is owner/name; both are optional', () => {
    expect(validateDemo(base()).commit).toBeUndefined();
    const demo = validateDemo(base({ commit: SHA.toUpperCase(), repo: 'upex-galaxy/dojoteca' }), EXAMPLE);
    expect(demo.commit).toBe(SHA);
    expect(demo.repo).toBe('upex-galaxy/dojoteca');
    expect(validateDemo(base({ commit: '0123abc' }), EXAMPLE).commit).toBe('0123abc');
    for (const bad of ['abc123', 'g'.repeat(10), `${SHA}0`, 12345678, '']) { expect(message(() => validateDemo(base({ commit: bad })))).toContain('"commit" must be a hex commit SHA of 7 to 40 characters'); }
    for (const bad of ['dojoteca', 'a/b/c', '/x', 3]) { expect(message(() => validateDemo(base({ repo: bad })))).toContain('"repo" must be owner/name'); }
  });

  test('freshness refuses a clip of another commit (or with none) when demo.json names one; an abbreviation of the same commit passes', () => {
    const { dir, clips } = freshFolder();
    const demo = loadDemo(dir);
    expect(checkFreshness(dir, demo, clips)).toEqual([]);
    const named = { ...demo, commit: SHA };
    expect(checkFreshness(dir, named, clips).map(e => e.split(':')[0])).toEqual(['ac1', 'ac2', 'ac3']);
    expect(checkFreshness(dir, named, clips)[0]).toContain(`the clip was recorded for commit none but demo.json says ${SHA}`);
    const same = Object.fromEntries(Object.entries(clips).map(([id, c]) => [id, { ...c, commit: SHA.slice(0, 9) }]));
    expect(checkFreshness(dir, named, same)).toEqual([]);
    const other = { ...same, ac2: { ...same.ac2, commit: 'fedcba9876' } };
    expect(checkFreshness(dir, named, other)).toEqual([expect.stringContaining(`ac2: the clip was recorded for commit fedcba9876 but demo.json says ${SHA}`)]);
    // Too short to name a commit: refused.
    expect(checkFreshness(dir, named, { ...same, ac1: { ...same.ac1, commit: '0123' } }).map(e => e.split(':')[0])).toEqual(['ac1']);
  });

  test('evidence.md shows the commit (and repo), or says the video cannot serve as PR evidence', () => {
    const { demo, clips } = freshFolder();
    const scenes = [{ name: 'ac1', start: 6.5 }, { name: 'ac2', start: 20 }, { name: 'ac3', start: 80 }];
    expect(evidenceText(demo, clips, scenes, [])).toContain('Commit: ninguno. Este video no se puede ligar a un commit de un PR.');
    expect(evidenceText({ ...demo, commit: SHA, repo: 'o/n' }, clips, scenes, [])).toContain(`Commit: ${SHA} (o/n)`);
    expect(evidenceText({ ...demo, lang: 'en' }, clips, scenes, [])).toContain('Commit: none. This video cannot be tied to a pull request commit.');
  });

  test('demo warns once, without a commit, that the video cannot serve as PR evidence; with one it does not', async () => {
    const { dir } = freshFolder();
    const out = spyOn(console, 'log').mockImplementation(() => {});
    const err = spyOn(console, 'error').mockImplementation(() => {});
    try {
      expect(await demoCommand([dir], {})).toBe(0);
      const warns = err.mock.calls.map(c => String(c[0])).filter(m => m.includes('cannot be tied to a pull request commit'));
      expect(warns).toHaveLength(1);
      expect(warns[0]).toContain('demo.json has no "commit"');
    }
    finally { out.mockRestore(); err.mockRestore(); }
  });

  test('recordDemo passes the commit and repo to the recorder, so clip.json carries them (real Chrome)', async () => {
    const dir = exampleDir();
    const raw = JSON.parse(readFileSync(join(dir, 'demo.json'), 'utf8')) as Record<string, unknown>;
    raw.commit = SHA;
    raw.repo = 'o/n';
    writeFileSync(join(dir, 'demo.json'), JSON.stringify(raw));
    const demo = loadDemo(dir);
    await recordDemo(dir, demo, { only: 'ac3' });
    const meta = JSON.parse(readFileSync(join(dir, 'footage', 'ac3', 'clip.json'), 'utf8')) as ClipMeta;
    expect(meta.commit).toBe(SHA);
    expect(meta.repo).toBe('o/n');
    expect(checkFreshness(dir, demo, { ac3: meta }).filter(e => e.includes('commit'))).toEqual([]);
  }, 60_000);
});

describe('P7: moving the explainer folder does not make a clip stale', () => {
  test('a demo-level storage reaches the hash as a path relative to the flow, not an absolute one', () => {
    const { dir, clips } = freshFolder();
    writeFileSync(join(dir, 'flows', 'start.storage.json'), '{"cookies":[],"origins":[]}');
    const raw = JSON.parse(readFileSync(join(dir, 'demo.json'), 'utf8')) as Record<string, unknown>;
    raw.auth = { storage: 'flows/start.storage.json' };
    writeFileSync(join(dir, 'demo.json'), JSON.stringify(raw));
    const demo = loadDemo(dir);
    // What the recorder hashes for ac1: its flow with the storage as the flow's folder sees it.
    const merged = mergedFlow(dir, demo, demo.criteria[0]);
    expect(merged.flow.storage).toBe('start.storage.json');
    const at = { ...clips, ac1: { ...clips.ac1, flowHash: expectedRecordingHash(dir, demo, demo.criteria[0]) } };
    expect(checkFreshness(dir, demo, at).filter(e => e.startsWith('ac1:') && e.includes('flowHash'))).toEqual([]);
    // The whole folder moves: the same clip is still fresh.
    const moved = temp();
    cpSync(dir, moved, { recursive: true });
    const demo2 = loadDemo(moved);
    expect(expectedRecordingHash(moved, demo2, demo2.criteria[0])).toBe(at.ac1.flowHash);
    expect(checkFreshness(moved, demo2, at).filter(e => e.startsWith('ac1:') && e.includes('flowHash'))).toEqual([]);
  });
});

/* eslint-disable ts/no-explicit-any */
describe('every click, fill and select gets its zoom (the real cursa clips and the plan the generator writes)', () => {
  const CURSA = join(import.meta.dir, '..', 'engine', 'fixtures', 'cursa');
  const AREA = { x: 80, y: 120, w: 1760, h: 870 };

  /** Build a criterion's scene the way a generated scene.js does (explicit segments from the plan, follow at zoom 1.4) and return what follow did. */
  async function follow(id: string, over?: (segments: RawSeg[], meta: ClipMeta) => RawSeg[]) {
    const { createAssets } = await import('../engine/assets.js');
    const { createEngine, kit } = await import('../engine/index.js');
    const { installRoughStub, makeStubCtx } = await import('../engine/stub-ctx.ts');
    const { hologram } = await import('../engine/test-presets.ts');
    const meta = JSON.parse(readFileSync(join(CURSA, `${id}.clip.json`), 'utf8')) as ClipMeta;
    const criterion = loadDemo(EXAMPLE).criteria.find(c => c.id === id)!;
    const plan = planCriterion(criterion, meta);
    const segments = over ? over(plan.segments, meta) : plan.segments;
    const stub = makeStubCtx(0.55);
    installRoughStub(stub.log);
    const assets = createAssets({ clips: { [id]: meta } }, { fetch: async (u: string) => ({ ok: true, status: 200, blob: async () => u }), decode: async (u: string) => ({ u }) });
    const made: any = {};
    createEngine({ canvas: stub.canvas, style: hologram, spec: { title: 't', scenes: [kit.scene({ name: 'a', dur: plan.play + 8, build: (s: any) => {
      made.f = s.footage({ id: 'cam', clip: id, frame: 'browser', segments, timeSkip: true, at: FOOTAGE_AT, area: AREA });
      made.follow = s.follow({ footage: 'cam', zoom: 1.4 });
    } })] }, assets } as any);
    return { meta, f: made.f, follow: made.follow, plan };
  }

  const actions = (meta: ClipMeta) => meta.events.filter(e => e.type === 'step' && ['click', 'fill', 'select'].includes(e.do ?? ''));

  for (const id of ['ac1', 'ac2', 'ac3']) {
    test(`${id}: each click, fill and select that maps to a scene time has a follow focus`, async () => {
      const { meta, f, follow: fol } = await follow(id);
      let checked = 0;
      for (const e of actions(meta)) {
        if (f.sceneAt(e.t) === null) { continue; }
        expect(fol.focuses.some((x: any) => x.event.type === 'step' && x.event.t === e.t)).toBe(true);
        checked++;
      }
      expect(checked > 0 || id === 'ac3').toBe(true);
    });
  }

  test('ac2: the confirm click before the backstage window has its focus, held and reset before the window starts', async () => {
    const { meta, f, follow: fol, plan } = await follow('ac2');
    const click = actions(meta).filter(e => e.do === 'click').at(-1)!;
    const te = f.sceneAt(click.t) as number;
    const focus = fol.focuses.find((x: any) => x.event.t === click.t);
    expect(focus).toBeDefined();
    const [win] = f.backstages as Array<{ at: number }>;
    const reset = fol.resets.find((r: any) => r.at >= focus.at + focus.dur - 1e-9);
    // The camera has arrived by the click, and is back at 1x before the window starts: nothing is cut short.
    expect(focus.at + focus.dur).toBeLessThanOrEqual(te - 0.3);
    expect(reset.at + reset.dur).toBeLessThanOrEqual(win.at + 1e-9);
    expect(reset.at).toBeGreaterThanOrEqual(te + 0.2);
    // The room came from a frozen frame right after the click (a hold in the plan), not from moving the click.
    expect(plan.segments.some(s => s.hold !== undefined && s.backstage === undefined && s.from >= click.t - 1e-9 && s.from <= (click.end ?? click.t) + 0.06)).toBe(true);
  });

  test('the defect: on the plain auto segments (no generator holds) ac2 has clicks with no zoom', async () => {
    const { meta, f, follow: fol } = await follow('ac2', (_segments, clipMeta) => footagePlan(clipMeta).segs.map(({ at: _at, end: _end, ...s }) => s));
    const missing = actions(meta).filter(e => f.sceneAt(e.t) !== null && !fol.focuses.some((x: any) => x.event.type === 'step' && x.event.t === e.t));
    expect(missing.length).toBeGreaterThan(0);
  });
});

/** Run one scene of a generated scene.js against a recording builder; its calls as [name, options]. */
async function buildCriterionCalls(source: string, name: string): Promise<Array<[string, Record<string, any>]>> {
  const file = join(temp(), 'scene.js');
  writeFileSync(file, source);
  const calls: Array<[string, Record<string, any>]> = [];
  const footage = { end: 12, backstages: [{ id: 'b', what: 'w', at: 3.5, end: 9 }], sceneAt: (c: number) => c, toScene: (r: { x: number, y: number, w: number, h: number }) => ({ ...r, y: r.y + 300 }) };
  const target: Record<string, unknown> = {
    area: { x: 80, y: 244, w: 1760, h: 636 },
    style: { defaults: { nodePx: 40, labelPx: 36 }, font: () => '' },
    W: 1920,
    ctx: { font: '', measureText: (txt: string) => ({ width: txt.length * 8 }) },
    voice: [],
    reg: { get: () => ({ x: 200, y: 300, w: 1000, h: 600 }) },
  };
  const s = new Proxy(target, {
    get: (tg, k: string) => tg[k] ?? ((o: Record<string, any>) => { calls.push([k, o]); return k === 'footage' ? footage : k === 'follow' ? { resets: [{ at: 1, dur: 0.6 }], focuses: [] } : undefined; }),
  });
  const mod = await import(file) as { default: (kit: unknown) => { scenes: Array<{ name: string, build: (s: unknown) => void }> } };
  mod.default({ scene: (d: unknown) => d, clamp: (v: number, a: number, b: number) => Math.min(b, Math.max(a, v)) }).scenes.find(x => x.name === name)!.build(s);
  return calls;
}

describe('verifiers.md asks every verdict to carry the reviewId', () => {
  const doc = readFileSync(join(import.meta.dir, '..', 'references', 'verifiers.md'), 'utf8');
  test('the verdict schema and each of the four prompts name reviewId', () => {
    expect(doc).toContain('"reviewId"');
    for (const v of ['coverage', 'craft', 'comprehension', 'truth']) {
      expect(doc).toMatch(new RegExp(`verdict JSON \\(verifier "${v}", and "reviewId": "<reviewId>"\\)`));
    }
  });
});
