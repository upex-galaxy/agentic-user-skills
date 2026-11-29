import type { CdpParams } from './cdp.ts';
import type { Flow, RecordResult } from './record.ts';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, test } from 'bun:test';
import { ciLimit } from '../engine/ci-limit.ts';
import { describeTarget, FlowError, jpegSize, loadFlow, normalizeBase, parseFlow, publicUrl, recordClip, recordCommand, resolveUrl } from './record.ts';

const EXAMPLE = join(import.meta.dir, '..', 'examples', 'release-demo');
const APP = join(EXAMPLE, 'app');
const FLOWS = join(EXAMPLE, 'flows');
const SENTINEL = 'sentinel-secret-7f3a91c2';

const temps: string[] = [];
const temp = () => {
  const d = mkdtempSync(join(tmpdir(), 'explain-record-'));
  temps.push(d);
  return d;
};
afterAll(() => { for (const d of temps) { rmSync(d, { recursive: true, force: true }); } });

const readClip = (dir: string, clip: string) => JSON.parse(readFileSync(join(dir, 'footage', clip, 'clip.json'), 'utf8'));
const filesUnder = (dir: string) => readdirSync(dir, { recursive: true, withFileTypes: true }).filter(e => e.isFile()).map(e => join(e.parentPath, e.name));
const errorOf = async (p: Promise<unknown>) => p.then(() => '', (e: Error) => e.message);

describe('flow validation', () => {
  const step = (s: object) => () => parseFlow({ steps: [s] });

  test('the example flows are valid and each starts with a chapter', () => {
    for (const n of ['ac1', 'ac2', 'ac3']) {
      const flow = loadFlow(join(FLOWS, `${n}.flow.json`));
      expect(flow.steps[0].do).toBe('chapter');
      expect(flow.steps[0].id).toBe(n);
    }
  });

  test('unknown "do", missing target and missing fields name the step and the problem', () => {
    expect(() => parseFlow({ steps: [{ do: 'goto', url: 'a.html' }, { do: 'clik', target: { testid: 'x' } }] })).toThrow(/step 2: unknown "do": "clik" \(known: goto, click/);
    expect(step({ do: 'click' })).toThrow('step 1 (click): missing "target"');
    expect(step({ do: 'click', target: {} })).toThrow('exactly one of');
    expect(step({ do: 'click', target: { testid: 'a', css: 'b' } })).toThrow('testid + css');
    expect(step({ do: 'goto' })).toThrow('missing "url"');
    expect(step({ do: 'chapter', id: 'a' })).toThrow('needs "id" and "label"');
    expect(step({ do: 'press', key: 'Enterr' })).toThrow('"key" must be');
    expect(step({ do: 'waitFor' })).toThrow('exactly one of target, text, url, idle, ms (found 0)');
    expect(step({ do: 'waitFor', text: 'a', ms: 5 })).toThrow('(found 2)');
    expect(step({ do: 'scroll' })).toThrow('exactly one of "y" or "target"');
    expect(() => parseFlow({ steps: [] })).toThrow('non-empty "steps"');
    expect(() => parseFlow('{nope')).toThrow('not valid JSON');
  });

  test('value with valueEnv (and text with textEnv) together is an error, one of them is required', () => {
    const t = { testid: 'pw' };
    expect(step({ do: 'fill', target: t, value: 'a', valueEnv: 'PW' })).toThrow('"value" and "valueEnv" together');
    expect(step({ do: 'fill', target: t })).toThrow('needs "value" or "valueEnv"');
    expect(step({ do: 'type', text: 'a', textEnv: 'PW' })).toThrow('"text" and "textEnv" together');
    expect(step({ do: 'fill', target: t, valueEnv: 'not a name' })).toThrow('environment variable name');
    expect(parseFlow({ steps: [{ do: 'fill', target: t, valueEnv: 'PW' }] }).steps[0].valueEnv).toBe('PW');
  });

  test('backstage must close, and headersEnv is checked', () => {
    expect(() => parseFlow({ steps: [{ do: 'backstage', id: 'a', what: 'b' }] })).toThrow('never closed');
    expect(() => parseFlow({ steps: [{ do: 'backstage-end' }] })).toThrow('no open backstage');
    expect(() => parseFlow({ steps: [{ do: 'pause', ms: 1 }], headersEnv: { 'x-a': 'lower name' } })).toThrow(FlowError);
    expect(parseFlow({ steps: [{ do: 'pause', ms: 1 }], headersEnv: { 'x-a': 'TOKEN' } }).headersEnv).toEqual({ 'x-a': 'TOKEN' });
  });

  test('publicUrl keeps a file: URL to its last two parts and drops queries and fragments', () => {
    expect(publicUrl('file:///home/someone/projects/demo/app/login.html')).toBe('file:///app/login.html');
    expect(publicUrl('file:///C:/work/app/index.html?x=1')).toBe('file:///app/index.html');
    expect(publicUrl('https://preview.example.com/cursos/1?token=abc#x')).toBe('https://preview.example.com/cursos/1');
  });

  test('helpers: target text, URL resolution, JPEG size', () => {
    expect(describeTarget({ role: 'button', name: 'Entrar', nth: 1 })).toBe('role=button name="Entrar" #1');
    expect(resolveUrl('a.html', 'file:///x/app/')).toBe('file:///x/app/a.html');
    expect(resolveUrl('https://e.com/a', undefined)).toBe('https://e.com/a');
    expect(() => resolveUrl('a.html', undefined)).toThrow('no base URL');
    expect(normalizeBase(APP)).toBe(`file://${APP}/`);
    expect(jpegSize(new Uint8Array([1, 2, 3, 4]))).toBeNull();
    expect(jpegSize(new Uint8Array([0xFF, 0xD8, 0xFF, 0xC0, 0, 17, 8, 0x02, 0x58, 0x03, 0xE8, 3, 0, 0, 0, 0, 0, 0, 0, 0]))).toEqual({ w: 1000, h: 600 });
  });
});

describe('record the example app (real Chrome)', () => {
  const base = normalizeBase(APP)!;

  describe('ac2: enrollment', () => {
    const dir = temp();
    let result: RecordResult;
    let clip: CdpParams;
    let wall = 0;
    beforeAll(async () => {
      const t = performance.now();
      const flow = loadFlow(join(FLOWS, 'ac2.flow.json'));
      // Keep the payment wait as an event even when a loaded machine returns from it in under 0.15 s.
      for (const s of flow.steps) { if (s.do === 'waitFor' && s.target?.testid === 'enroll-success') { s.keep = true; } }
      result = await recordClip({ dir, clip: 'ac2', flow, flowDir: FLOWS, url: APP });
      wall = performance.now() - t;
      clip = readClip(dir, 'ac2');
    }, 60_000);

    test('clip.json has the documented shape', () => {
      expect(clip.version).toBe(1);
      expect(clip.clip).toBe('ac2');
      expect(clip.url).toBe('file:///app/courses.html');
      // The machine's folders never reach a clip: the repo is public and clips become fixtures.
      const text = readFileSync(join(dir, 'footage', 'ac2', 'clip.json'), 'utf8');
      expect(text).not.toContain(APP);
      expect(text).not.toContain(homedir());
      expect(clip.viewport).toEqual({ w: 1440, h: 900 });
      expect(clip.dpr).toBe(2);
      expect(clip.size).toEqual({ w: 2880, h: 1800 });
      expect(clip.duration).toBeGreaterThan(4);
      expect(clip.duration).toBeLessThan(ciLimit(15, 3));
      expect(Array.isArray(clip.events)).toBe(true);
      expect(result.frames).toBe(clip.frames.length);
      expect(wall).toBeLessThan(ciLimit(20_000, 3));
    });

    test('frames exist, ascend, stay under 30 fps and are exactly width x dpr by height x dpr', () => {
      const frames: { t: number, f: string }[] = clip.frames;
      expect(frames.length).toBeGreaterThan(30);
      expect(frames[0].t).toBe(0);
      for (let i = 0; i < frames.length; i++) {
        const path = join(dir, 'footage', 'ac2', 'frames', frames[i].f);
        expect(existsSync(path)).toBe(true);
        expect(frames[i].f).toBe(`${String(i + 1).padStart(6, '0')}.jpg`);
        if (i > 0) { expect(frames[i].t - frames[i - 1].t).toBeGreaterThanOrEqual(1 / 30 - 1e-3); }
        expect(jpegSize(readFileSync(path))).toEqual({ w: 2880, h: 1800 });
      }
      expect(frames.at(-1)!.t).toBeLessThanOrEqual(clip.duration);
    });

    test('events: chapter first, click with a rect, wait, proof and backstage windows, nothing before the clip starts', () => {
      const ev: CdpParams[] = clip.events;
      expect(ev[0]).toMatchObject({ type: 'chapter', id: 'ac2', label: 'Matrícula en un curso' });
      for (let i = 1; i < ev.length; i++) { expect(ev[i].t).toBeGreaterThanOrEqual(ev[i - 1].t); }
      const click = ev.find(e => e.type === 'step' && e.do === 'click' && e.label === 'Matricularme')!;
      expect(click.rect.w).toBeGreaterThan(50);
      expect(click.point.x).toBeCloseTo(click.rect.x + click.rect.w / 2, 0);
      expect(click.end).toBeGreaterThan(click.t);
      const wait = ev.find(e => e.type === 'wait')!;
      expect(wait.end).toBeGreaterThan(wait.t);
      // The 3 s payment starts at the confirm click; under load the wait may begin late, so assert on the timeline.
      const confirm = ev.find(e => e.type === 'step' && e.do === 'click' && e.label === 'Confirmar matrícula')!;
      expect(ev.find(e => e.type === 'proof')!.t - confirm.end).toBeGreaterThan(2.5);
      expect(wait.keep).toBe(true);
      const proof = ev.find(e => e.type === 'proof')!;
      expect(proof).toMatchObject({ label: 'Matrícula confirmada' });
      expect(proof.rect.w).toBeGreaterThan(100);
      const stage = ev.find(e => e.type === 'backstage')!;
      expect(stage).toMatchObject({ id: 'payment' });
      expect(stage.t).toBeLessThanOrEqual(wait.t);
      expect(stage.end).toBeGreaterThanOrEqual(wait.end);
      expect(ev.some(e => e.type === 'nav' && e.url.endsWith('/course.html'))).toBe(true);
      expect(ev.some(e => e.type === 'error')).toBe(false);
    });

    test('the temp folder is gone and only the clip is left', () => {
      expect(readdirSync(join(dir, 'footage'))).toEqual(['ac2']);
    });
  });

  test('a valueEnv secret and a headersEnv value never reach a file; the header does reach the server', async () => {
    const seen: (string | null)[] = [];
    const server = Bun.serve({
      port: 0,
      fetch(req) {
        seen.push(req.headers.get('x-demo-token'));
        const name = new URL(req.url).pathname.slice(1);
        const type = name.endsWith('.css') ? 'text/css' : name.endsWith('.js') ? 'text/javascript' : 'text/html';
        const f = Bun.file(join(APP, name));
        if (!existsSync(join(APP, name))) { return new Response('missing', { status: 404 }); }
        return new Response(f, { headers: { 'content-type': type } });
      },
    });
    const dir = temp();
    try {
      const flow: Flow = parseFlow({
        headersEnv: { 'x-demo-token': 'DEMO_TOKEN' },
        steps: [
          { do: 'chapter', id: 's', label: 'Secretos' },
          { do: 'goto', url: 'login.html' },
          { do: 'fill', target: { label: 'Correo electrónico' }, value: 'lucia@correo.com' },
          { do: 'fill', target: { placeholder: 'Tu contraseña' }, valueEnv: 'DEMO_PASSWORD' },
          { do: 'type', textEnv: 'DEMO_PASSWORD' },
          { do: 'press', key: 'Enter' },
          { do: 'waitFor', url: 'courses.html' },
          { do: 'waitFor', target: { testid: 'course-grid' } },
        ],
      });
      await recordClip({ dir, clip: 's', flow, url: `http://127.0.0.1:${server.port}/`, env: { DEMO_TOKEN: SENTINEL, DEMO_PASSWORD: `${SENTINEL}-pw` } });
    }
    finally { void server.stop(true); }
    expect(seen.length).toBeGreaterThan(0);
    expect(seen.every(h => h === SENTINEL)).toBe(true);
    const files = filesUnder(dir);
    expect(files.length).toBeGreaterThan(5);
    for (const f of files) {
      const bytes = readFileSync(f);
      expect(bytes.includes(SENTINEL)).toBe(false);
    }
    const ev: CdpParams[] = readClip(dir, 's').events;
    const fills = ev.filter(e => e.type === 'step' && (e.do === 'fill' || e.do === 'type'));
    expect(fills.map(e => e.text)).toEqual(['lucia@correo.com', '••••••', '••••••']);
    expect(ev.some(e => e.type === 'nav' && e.url.endsWith('/courses.html'))).toBe(true);
  }, 60_000);

  test('a missing environment variable fails by name before Chrome starts', async () => {
    const dir = temp();
    const flow = parseFlow({ headersEnv: { 'x-demo-token': 'NOT_SET_ANYWHERE' }, steps: [{ do: 'pause', ms: 1 }] });
    const msg = await errorOf(recordClip({ dir, clip: 'x', flow, env: { OTHER: SENTINEL } }));
    expect(msg).toContain('NOT_SET_ANYWHERE');
    expect(msg).not.toContain(SENTINEL);
    const flow2 = parseFlow({ steps: [{ do: 'type', textEnv: 'ALSO_NOT_SET' }] });
    expect(await errorOf(recordClip({ dir, clip: 'x', flow: flow2, env: {} }))).toContain('ALSO_NOT_SET');
    expect(existsSync(join(dir, 'footage', 'x'))).toBe(false);
  });

  test('a failing step names the step, saves a screenshot and leaves no clip folder', async () => {
    const dir = temp();
    const flow = parseFlow({
      steps: [
        { do: 'chapter', id: 'f', label: 'Falla' },
        { do: 'goto', url: 'login.html' },
        { do: 'click', target: { testid: 'login-submit' } },
        { do: 'click', target: { testid: 'does-not-exist' }, timeout: 800 },
      ],
    });
    const msg = await errorOf(recordClip({ dir, clip: 'fail', flow, url: base }));
    expect(msg).toContain('step 4 (click testid=does-not-exist)');
    expect(msg).toContain('timed out after 800 ms');
    expect(readdirSync(join(dir, 'footage'))).toEqual(['fail.fail.png']);
    expect(readFileSync(join(dir, 'footage', 'fail.fail.png')).subarray(1, 4).toString()).toBe('PNG');
  }, 60_000);

  test('ac3 loads the storage file, and a new clip replaces an older one of that name', async () => {
    const dir = temp();
    mkdirSync(join(dir, 'footage', 'ac3'), { recursive: true });
    writeFileSync(join(dir, 'footage', 'ac3', 'stale.txt'), 'old');
    const flowPath = join(FLOWS, 'ac3.flow.json');
    const exit = await silently(async () => recordCommand([dir], { flow: flowPath, clip: 'ac3', url: APP }));
    expect(exit).toBe(0);
    expect(existsSync(join(dir, 'footage', 'ac3', 'stale.txt'))).toBe(false);
    const clip = readClip(dir, 'ac3');
    expect(clip.events.find((e: CdpParams) => e.type === 'proof')).toMatchObject({ label: 'El curso aparece en Mis cursos' });
    expect(clip.events.some((e: CdpParams) => e.type === 'step' && e.do === 'hover' && e.rect)).toBe(true);
  }, 60_000);
});

describe('record command', () => {
  test('usage problems exit 2, a bad flow file or a run failure exits 1', async () => {
    expect(await silently(async () => recordCommand([], { flow: 'a', clip: 'b' }))).toBe(2);
    expect(await silently(async () => recordCommand(['x'], { clip: 'b' }))).toBe(2);
    expect(await silently(async () => recordCommand(['x'], { flow: 'a', clip: true }))).toBe(2);
    expect(await silently(async () => recordCommand(['x'], { flow: 'a', clip: 'b', dpr: 'two' }))).toBe(2);
    expect(await silently(async () => recordCommand([temp()], { flow: join(temp(), 'missing.json'), clip: 'b' }))).toBe(2);
    const bad = join(temp(), 'bad.json');
    writeFileSync(bad, '{"steps":[{"do":"nope"}]}');
    expect(await silently(async () => recordCommand([temp()], { flow: bad, clip: 'b' }))).toBe(1);
  });
});

async function silently(fn: () => Promise<number>): Promise<number> {
  const log = console.log;
  const err = console.error;
  console.log = () => {};
  console.error = () => {};
  try { return await fn(); }
  finally {
    console.log = log;
    console.error = err;
  }
}
