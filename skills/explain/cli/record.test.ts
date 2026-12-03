import type { CdpParams } from './cdp.ts';
import type { Flow, RecordResult } from './record.ts';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, test } from 'bun:test';
import { ciLimit } from '../engine/ci-limit.ts';
import { checkCoverage, validateDemo } from './demo.ts';
import { addJsonText, describeTarget, FlowError, jpegSize, loadFlow, normalizeBase, parseFlow, publicUrl, recordClip, recordCommand, recordingHash, resolveUrl, stripUrlQueries } from './record.ts';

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
      expect(clip.flowHash).toMatch(/^[0-9a-f]{16}$/);
      expect(clip.baseUrl).toBe(publicUrl(normalizeBase(APP)!));
      expect(new Date(clip.recordedAt).toISOString()).toBe(clip.recordedAt);
      expect(clip.storage).toBe('loggedin.storage.json');
      expect(clip.commit).toBeNull();
      expect(clip.repo).toBeNull();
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
      const confirm = ev.find(e => e.type === 'step' && e.do === 'click' && e.label === 'Confirmar matrícula')!;
      const wait = ev.find(e => e.type === 'wait' && e.t >= confirm.t)!;
      expect(wait.end).toBeGreaterThan(wait.t);
      // The 3 s payment starts at the confirm click; under load the wait may begin late, so assert on the timeline.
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
    expect(clip.flowHash).toBe(recordingHash({
      flow: loadFlow(flowPath),
      storage: readFileSync(join(FLOWS, 'enrolled.storage.json')),
      viewport: { w: 1440, h: 900, dpr: 2 },
    }));
    expect(clip.storage).toBe('enrolled.storage.json');
    expect(clip.events.find((e: CdpParams) => e.type === 'proof')).toMatchObject({ label: 'El curso aparece en Mis cursos' });
    expect(clip.events.some((e: CdpParams) => e.type === 'step' && e.do === 'hover' && e.rect)).toBe(true);
  }, 60_000);
});

describe('record command', () => {
  test('demo mode prints one line per clip as it lands, so a failing criterion does not hide the ones that recorded (real Chrome)', async () => {
    const dir = temp();
    mkdirSync(join(dir, 'flows'));
    const ok = { steps: [{ do: 'chapter', id: 'c1', label: 'Uno' }, { do: 'goto', url: 'login.html' }, { do: 'proof', target: { testid: 'login-email' }, label: 'Formulario' }] };
    const bad = { steps: [{ do: 'chapter', id: 'c2', label: 'Dos' }, { do: 'goto', url: 'login.html' }, { do: 'click', target: { testid: 'does-not-exist' }, timeout: 300 }] };
    writeFileSync(join(dir, 'flows', 'c1.flow.json'), JSON.stringify(ok));
    writeFileSync(join(dir, 'flows', 'c2.flow.json'), JSON.stringify(bad));
    const criterion = (id: string, title: string) => ({ id, text: `Criterio ${id}`, title, flow: `flows/${id}.flow.json` });
    writeFileSync(join(dir, 'demo.json'), JSON.stringify({ title: 'Prueba', lang: 'es', intent: 'Probar la salida.', sources: ['prueba'], url: APP, criteria: [criterion('c1', 'Criterio uno'), criterion('c2', 'Criterio dos')] }));
    const lines: string[] = [];
    const log = console.log;
    const err = console.error;
    console.log = (...a: unknown[]) => { lines.push(a.join(' ')); };
    console.error = () => {};
    let code: number;
    try { code = await recordCommand([dir], {}); }
    finally {
      console.log = log;
      console.error = err;
    }
    expect(code).toBe(1);
    expect(lines.some(l => l.includes('"clip":"c1"'))).toBe(true);
    expect(lines.some(l => l.includes('"clip":"c2"'))).toBe(false);
  }, ciLimit(60_000, 3));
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

const pageUrl = (html: string) => `data:text/html,${encodeURIComponent(html)}`;
const run = async (steps: object[], env: Record<string, string> = {}, extra: object = {}) => {
  const dir = temp();
  const result = await recordClip({ dir, clip: 'r', flow: parseFlow({ steps, ...extra }), env });
  return { dir, result, ev: readClip(dir, 'r').events as CdpParams[] };
};

describe('review fixes', () => {
  test('B1: starting a recording removes the old clip and its fail.png, even when the run then fails', async () => {
    const dir = temp();
    mkdirSync(join(dir, 'footage', 'old'), { recursive: true });
    writeFileSync(join(dir, 'footage', 'old', 'clip.json'), '{}');
    writeFileSync(join(dir, 'footage', 'old.fail.png'), 'x');
    const flow = parseFlow({ steps: [{ do: 'type', textEnv: 'NOT_SET_ANYWHERE' }] });
    const said: string[] = [];
    const err = console.error;
    console.error = (...a: unknown[]) => { said.push(a.join(' ')); };
    try { expect(await errorOf(recordClip({ dir, clip: 'old', flow, env: {} }))).toContain('NOT_SET_ANYWHERE'); }
    finally { console.error = err; }
    expect(readdirSync(join(dir, 'footage'))).toEqual([]);
    expect(said).toContain('explain: removed the previous clip old');
  });

  test('S1: a proof is exact by default (whole text, case-sensitive); exact: false and other steps keep the substring match', async () => {
    const page = pageUrl('<p>Estado: No inscrito</p><button>Pagar ahora</button>');
    const proof = async (target: object) => run([{ do: 'goto', url: page }, { do: 'proof', label: 'x', timeout: 600, target }]);
    // One run at a time: several Chromes at once make the frame clock slow for reasons this test does not cover.
    const settle = async (p: Promise<unknown>) => (await Promise.allSettled([p]))[0];
    const passes = await settle(run([
      { do: 'goto', url: page },
      { do: 'waitFor', timeout: 600, target: { text: 'INSCRITO' } },
      { do: 'hover', target: { role: 'button', name: 'pagar' } },
      { do: 'proof', label: 'whole text', timeout: 600, target: { text: 'Estado: No inscrito' } },
      { do: 'proof', label: 'asked for a part', timeout: 600, target: { text: 'inscrito', exact: false } },
    ]));
    expect(passes.status === 'rejected' ? String(passes.reason) : 'fulfilled').toBe('fulfilled');
    const partial = await settle(proof({ text: 'Inscrito' }));
    const cased = await settle(proof({ text: 'estado: no inscrito' }));
    const role = await settle(proof({ role: 'button', name: 'Pagar' }));
    for (const r of [partial, cased, role]) {
      expect(r.status).toBe('rejected');
      expect(String((r as PromiseRejectedResult).reason)).toContain('timed out after 600 ms');
    }
  }, 60_000);

  test('S2, S3, S5 and the short secret: storage values and a 3-character env value are masked, goto drops its query, 404 is an http error', async () => {
    const server = Bun.serve({
      port: 0,
      fetch(req) {
        if (new URL(req.url).pathname !== '/page.html') { return new Response('missing', { status: 404 }); }
        const html = `<!doctype html><input data-testid="plain"><img src="/missing.png"><script>console.error('ls=' + localStorage.getItem('tok') + ' ck=' + document.cookie + ' hdr=${req.headers.get('x-tiny')}');</script>`;
        return new Response(html, { headers: { 'content-type': 'text/html' } });
      },
    });
    const flowDir = temp();
    const dir = temp();
    try {
      writeFileSync(join(flowDir, 'state.json'), JSON.stringify({
        cookies: [{ name: 'sid', value: `cookie-${SENTINEL}`, domain: '127.0.0.1', path: '/' }],
        origins: [{ origin: `http://127.0.0.1:${server.port}`, localStorage: [{ name: 'tok', value: `ls-${SENTINEL}` }] }],
      }));
      const flow = parseFlow({ storage: 'state.json', headersEnv: { 'x-tiny': 'TINY' }, steps: [{ do: 'goto', url: `page.html?token=${SENTINEL}` }, { do: 'pause', ms: 300 }] });
      await recordClip({ dir, clip: 's', flow, flowDir, url: `http://127.0.0.1:${server.port}/`, env: { TINY: 'k9z' } });
    }
    finally { void server.stop(true); }
    const text = readFileSync(join(dir, 'footage', 's', 'clip.json'), 'utf8');
    for (const leak of [SENTINEL, 'k9z', 'token=']) { expect(text).not.toContain(leak); }
    const ev: CdpParams[] = JSON.parse(text).events;
    const logged = ev.find(e => e.type === 'error' && e.kind === 'console' && String(e.text).startsWith('ls='))!;
    expect(logged.text).toBe('ls=•••••• ck=sid=•••••• hdr=••••••');
    expect(ev.find(e => e.type === 'step' && e.do === 'goto')!.label).toBe('page.html');
    expect(ev.find(e => e.type === 'error' && e.kind === 'http')).toMatchObject({ status: 404 });
  }, 60_000);

  test('S6: valueEnv or textEnv into a field that is not a password fails the step unless visibleSecret is set', async () => {
    const page = pageUrl('<input data-testid="plain"><input type="password" data-testid="pw">');
    const env = { PW_VALUE: `${SENTINEL}-pw` };
    const plain = { testid: 'plain' };
    const fill = (await Promise.allSettled([run([{ do: 'goto', url: page }, { do: 'fill', target: plain, valueEnv: 'PW_VALUE' }], env)]))[0];
    const typed = (await Promise.allSettled([run([{ do: 'goto', url: page }, { do: 'click', target: plain }, { do: 'type', textEnv: 'PW_VALUE' }], env)]))[0];
    const allowed = (await Promise.allSettled([run([
      { do: 'goto', url: page },
      { do: 'fill', target: plain, valueEnv: 'PW_VALUE', visibleSecret: true },
      { do: 'fill', target: { testid: 'pw' }, valueEnv: 'PW_VALUE' },
    ], env)]))[0];
    for (const r of [fill, typed]) {
      expect(r.status).toBe('rejected');
      const msg = String((r as PromiseRejectedResult).reason);
      expect(msg).toContain('visibleSecret');
      expect(msg).toContain('PW_VALUE');
      expect(msg).not.toContain(SENTINEL);
    }
    expect(allowed.status === 'rejected' ? String(allowed.reason) : 'fulfilled').toBe('fulfilled');
    const fills = (allowed as PromiseFulfilledResult<Awaited<ReturnType<typeof run>>>).value.ev.filter(e => e.do === 'fill');
    expect(fills.map(e => e.text)).toEqual(['••••••', '••••••']);
  }, 60_000);

  test('S7: SIGTERM and SIGINT during a recording kill Chrome, remove the temp folder and the profile, and exit 143 and 130', async () => {
    const script = join(temp(), 'child.ts');
    writeFileSync(script, `import { recordCommand } from ${JSON.stringify(join(import.meta.dir, 'record.ts'))};
process.exit(await recordCommand([process.argv[2]], { flow: process.argv[3], clip: 'sig', url: process.argv[4] }));`);
    const flowFile = join(temp(), 'long.flow.json');
    writeFileSync(flowFile, JSON.stringify({ steps: [{ do: 'goto', url: 'login.html' }, { do: 'pause', ms: 60_000 }] }));
    const profiles = join(homedir(), '.explain', 'chrome-profile');
    const one = async (signal: 'SIGTERM' | 'SIGINT', code: number) => {
      const dir = temp();
      const proc = Bun.spawn(['bun', script, dir, flowFile, APP], { stdout: 'ignore', stderr: 'ignore' });
      const tmp = join(dir, 'footage', `.sig.tmp-${proc.pid}`);
      const deadline = Date.now() + 20_000;
      while (!existsSync(join(tmp, 'frames', '000001.jpg')) && Date.now() < deadline) { await Bun.sleep(100); }
      expect(existsSync(join(tmp, 'frames', '000001.jpg'))).toBe(true);
      proc.kill(signal);
      const exited = await Promise.race([proc.exited, Bun.sleep(20_000).then(() => -1)]);
      expect(exited).toBe(code);
      expect(existsSync(tmp)).toBe(false);
      expect(readdirSync(join(dir, 'footage'))).toEqual([]);
      expect(readdirSync(profiles).filter(p => p.startsWith(`p-${proc.pid}-`))).toEqual([]);
      // Chrome's helper processes follow the browser process out within a moment.
      const alive = () => Bun.spawnSync(['pgrep', '-f', `chrome-profile/p-${proc.pid}-`]).exitCode === 0;
      for (let i = 0; i < 50 && alive(); i++) { await Bun.sleep(100); }
      expect(alive()).toBe(false);
    };
    await one('SIGTERM', 143);
    await one('SIGINT', 130);
  }, 90_000);
});

describe('second review fixes', () => {
  test('recordingHash: stable under key order, sensitive to flow, storage bytes and viewport', () => {
    const flow = parseFlow({ steps: [{ do: 'goto', url: 'a.html' }], headersEnv: { 'x-a': 'TOKEN' }, storage: 's.json' });
    const reordered = { storage: 's.json', headersEnv: { 'x-a': 'TOKEN' }, steps: [{ url: 'a.html', do: 'goto' }] } as Flow;
    const vp = { w: 1440, h: 900, dpr: 2 };
    const base = recordingHash({ flow, storage: '{"a":1}', viewport: vp });
    expect(base).toMatch(/^[0-9a-f]{16}$/);
    expect(recordingHash({ flow: reordered, storage: Buffer.from('{"a":1}'), viewport: { dpr: 2, h: 900, w: 1440 } })).toBe(base);
    expect(recordingHash({ flow, storage: '{}', viewport: vp })).not.toBe(base);
    expect(recordingHash({ flow, storage: null, viewport: vp })).not.toBe(base);
    expect(recordingHash({ flow, storage: '{"a":1}', viewport: { ...vp, w: 1280 } })).not.toBe(base);
    expect(recordingHash({ flow, storage: '{"a":1}', viewport: { ...vp, dpr: 1 } })).not.toBe(base);
    expect(recordingHash({ flow: { ...flow, headersEnv: { 'x-a': 'OTHER' } }, storage: '{"a":1}', viewport: vp })).not.toBe(base);
    expect(recordingHash({ flow: { ...flow, storage: 't.json' }, storage: '{"a":1}', viewport: vp })).not.toBe(base);
  });

  test('record <dir> --url in demo mode is a usage error that points at demo.json', async () => {
    const dir = temp();
    writeFileSync(join(dir, 'demo.json'), '{}');
    const said: string[] = [];
    const err = console.error;
    console.error = (...a: unknown[]) => { said.push(a.join(' ')); };
    try { expect(await recordCommand([dir], { url: 'http://localhost:3000' })).toBe(2); }
    finally { console.error = err; }
    expect(said.join('\n')).toContain('set "url" in demo.json');
  });

  test('1: a missing resource is one http event with its status, not a console error; a refused connection stays a console error', async () => {
    const server = Bun.serve({
      port: 0,
      fetch(req) {
        if (new URL(req.url).pathname !== '/page.html') { return new Response('missing', { status: 404 }); }
        return new Response('<!doctype html><title>t</title><img src="/favicon.ico"><p>hola</p>', { headers: { 'content-type': 'text/html' } });
      },
    });
    const dir = temp();
    try {
      await recordClip({ dir, clip: 'n', flow: parseFlow({ steps: [{ do: 'goto', url: 'page.html' }, { do: 'pause', ms: 300 }] }), url: `http://127.0.0.1:${server.port}/` });
    }
    finally { void server.stop(true); }
    const errors = (readClip(dir, 'n').events as CdpParams[]).filter(e => e.type === 'error');
    expect(errors.length).toBeGreaterThan(0);
    expect(errors.every(e => e.kind === 'http' && e.status === 404)).toBe(true);

    const refused = temp();
    await recordClip({ dir: refused, clip: 'n', flow: parseFlow({ steps: [{ do: 'goto', url: pageUrl('<img src="http://127.0.0.1:1/x.png"><p>hola</p>') }, { do: 'pause', ms: 300 }] }) });
    const kinds = (readClip(refused, 'n').events as CdpParams[]).filter(e => e.type === 'error').map(e => e.kind);
    expect(kinds).toContain('console');
  }, 60_000);

  test('4: JSON leaves of localStorage, the decoded cookie value and URL queries inside error text never reach clip.json', async () => {
    const addr = { port: 0 };
    const server = Bun.serve({
      port: 0,
      fetch(req) {
        if (new URL(req.url).pathname !== '/page.html') { return new Response('missing', { status: 404 }); }
        const html = `<!doctype html><title>t</title><script>
          var prefs = JSON.parse(localStorage.getItem('prefs'));
          console.error('mail=' + prefs.user.mail + ' cookie=' + decodeURIComponent(document.cookie.split('=')[1]));
          console.error('back to http://127.0.0.1:${addr.port}/cb?code=${SENTINEL}#frag-${SENTINEL} now');
          setTimeout(function () { throw new Error('redirect http://127.0.0.1:${addr.port}/cb?code=${SENTINEL}#frag'); }, 50);
        </script>`;
        return new Response(html, { headers: { 'content-type': 'text/html' } });
      },
    });
    addr.port = server.port!;
    const flowDir = temp();
    const dir = temp();
    try {
      writeFileSync(join(flowDir, 'state.json'), JSON.stringify({
        cookies: [{ name: 'sid', value: encodeURIComponent(`a b-${SENTINEL}`), domain: '127.0.0.1', path: '/' }],
        origins: [{ origin: `http://127.0.0.1:${server.port}`, localStorage: [{ name: 'prefs', value: JSON.stringify({ user: { mail: `leaf-${SENTINEL}@x.com` } }) }] }],
      }));
      const flow = parseFlow({ storage: 'state.json', steps: [{ do: 'goto', url: 'page.html' }, { do: 'pause', ms: 400 }] });
      await recordClip({ dir, clip: 'l', flow, flowDir, url: `http://127.0.0.1:${server.port}/` });
    }
    finally { void server.stop(true); }
    const text = readFileSync(join(dir, 'footage', 'l', 'clip.json'), 'utf8');
    for (const leak of [SENTINEL, 'code=', 'frag']) { expect(text).not.toContain(leak); }
    const ev: CdpParams[] = JSON.parse(text).events;
    expect(ev.find(e => e.kind === 'console' && String(e.text).startsWith('mail='))!.text).toBe('mail=•••••• cookie=••••••');
    expect(ev.find(e => e.kind === 'console' && String(e.text).startsWith('back to'))!.text).toBe(`back to http://127.0.0.1:${text.match(/127\.0\.0\.1:(\d+)\/cb/)![1]}/cb now`);
    expect(ev.some(e => e.kind === 'exception' && String(e.text).includes('/cb'))).toBe(true);
  }, 60_000);
});

describe('delivery fixes', () => {
  test('P3: URL queries and fragments go from every form of URL in error text', () => {
    expect(stripUrlQueries('open wss://h.example/socket?token=SECRET-1 now')).toBe('open wss://h.example/socket now');
    expect(stripUrlQueries('WS://h/s?t=1 and HTTPS://H/CB?CODE=1#f and FILE:///a/b?x=1')).toBe('WS://h/s and HTTPS://H/CB and FILE:///a/b');
    // The secret holds ) ' and [: the cut runs to the next whitespace or double quote.
    expect(stripUrlQueries('see https://h/cb?code=a[b)c\'d tail')).toBe('see https://h/cb tail');
    expect(stripUrlQueries('(https://h/cb?code=abc) after')).toBe('(https://h/cb after');
    expect(stripUrlQueries('GET /callback?code=abc123 failed')).toBe('GET /callback failed');
    expect(stripUrlQueries('at "./next/step?state=zz#frag" end')).toBe('at "./next/step" end');
    expect(stripUrlQueries('#frag-only /callback#access_token=zz')).toBe('#frag-only /callback');
    // Ordinary text is left alone.
    expect(stripUrlQueries('what? c# and /plain/path and https://h/a/b.js:12:34')).toBe('what? c# and /plain/path and https://h/a/b.js:12:34');
  });

  test('P7: the storage folder is not part of the hash, its file name and bytes are', () => {
    const vp = { w: 1440, h: 900, dpr: 2 };
    const at = (storage: string) => recordingHash({ flow: parseFlow({ steps: [{ do: 'pause', ms: 1 }], storage }), storage: '{"a":1}', viewport: vp });
    expect(at('/home/a/demo/auth.json')).toBe(at('/tmp/moved/elsewhere/auth.json'));
    expect(at('C:\\work\\demo\\auth.json')).toBe(at('auth.json'));
    expect(at('/home/a/demo/other.json')).not.toBe(at('/home/a/demo/auth.json'));
  });

  test('P4 and P5: nested, numeric and re-encoded storage leaves are masked in text; short ones stay in URLs, long ones do not; commit and repo are stored', async () => {
    const server = Bun.serve({
      port: 0,
      fetch(req) {
        if (!new URL(req.url).pathname.endsWith('/page.html')) { return new Response('missing', { status: 404 }); }
        const html = `<!doctype html><title>t</title><script>
          var p = JSON.parse(localStorage.getItem('prefs'));
          console.error('n=' + p.n + ' id=' + p.deep.list[1].id + ' enc=' + encodeURIComponent(p.enc) + ' esc=' + JSON.stringify(p.enc) + ' in=' + JSON.parse(p.blob).inner);
          console.error('seg=' + localStorage.getItem('seg'));
        </script>`;
        return new Response(html, { headers: { 'content-type': 'text/html' } });
      },
    });
    const addr = server.port;
    const flowDir = temp();
    const dir = temp();
    const longId = 'longtoken-123456';
    try {
      writeFileSync(join(flowDir, 'state.json'), JSON.stringify({
        cookies: [],
        origins: [{
          origin: `http://127.0.0.1:${addr}`,
          localStorage: [
            { name: 'prefs', value: JSON.stringify({ n: 98765, deep: { list: ['x', { id: 4242 }] }, enc: `say "hi" ${SENTINEL}`, blob: JSON.stringify({ inner: `nested-${SENTINEL}` }) }) },
            { name: 'seg', value: 'app' },
            { name: 'long', value: longId },
          ],
        }],
      }));
      const flow = parseFlow({ storage: 'state.json', steps: [{ do: 'goto', url: 'app/page.html' }, { do: 'goto', url: `${longId}/page.html` }, { do: 'pause', ms: 200 }] });
      await recordClip({ dir, clip: 'p', flow, flowDir, url: `http://127.0.0.1:${addr}/`, commit: 'a'.repeat(40), repo: 'owner/name' });
    }
    finally { void server.stop(true); }
    const text = readFileSync(join(dir, 'footage', 'p', 'clip.json'), 'utf8');
    for (const leak of [SENTINEL, '98765', '4242', longId]) { expect(text).not.toContain(leak); }
    const clip = JSON.parse(text);
    expect(clip.commit).toBe('a'.repeat(40));
    expect(clip.repo).toBe('owner/name');
    const ev: CdpParams[] = clip.events;
    expect(ev.find(e => e.kind === 'console' && String(e.text).startsWith('n='))!.text).toBe('n=•••••• id=•••••• enc=•••••• esc="••••••" in=••••••');
    // A short value ("app") is still masked in free text, but a URL keeps its path segment.
    expect(ev.find(e => e.kind === 'console' && String(e.text).startsWith('seg='))!.text).toBe('seg=••••••');
    const navs = ev.filter(e => e.type === 'nav').map(e => e.url as string);
    expect(navs[0]).toBe(`http://127.0.0.1:${addr}/app/page.html`);
    expect(navs[1]).toBe(`http://127.0.0.1:${addr}/••••••/page.html`);
  }, 60_000);

  test('P6: a 500 from a worker and from a cross-site iframe becomes an http event', async () => {
    const other = Bun.serve({
      port: 0,
      fetch(req) {
        const path = new URL(req.url).pathname;
        if (path === '/frame.html') { return new Response('<!doctype html><img src="/boom-frame.png"><p>frame</p>', { headers: { 'content-type': 'text/html' } }); }
        return new Response('boom', { status: 500 });
      },
    });
    const main = Bun.serve({
      port: 0,
      fetch(req) {
        const path = new URL(req.url).pathname;
        if (path === '/page.html') {
          return new Response(`<!doctype html><title>t</title><iframe src="http://localhost:${other.port}/frame.html"></iframe><script>new Worker('/w.js');</script>`, { headers: { 'content-type': 'text/html' } });
        }
        if (path === '/w.js') { return new Response('fetch(\'/boom-worker\').catch(function () {});', { headers: { 'content-type': 'text/javascript' } }); }
        return new Response('boom', { status: 500 });
      },
    });
    const dir = temp();
    try {
      await recordClip({ dir, clip: 'w', flow: parseFlow({ steps: [{ do: 'goto', url: 'page.html' }, { do: 'pause', ms: 1500 }] }), url: `http://127.0.0.1:${main.port}/` });
    }
    finally {
      void main.stop(true);
      void other.stop(true);
    }
    const texts = (readClip(dir, 'w').events as CdpParams[]).filter(e => e.type === 'error' && e.kind === 'http' && e.status === 500).map(e => String(e.text));
    expect(texts.some(x => x.includes('/boom-worker'))).toBe(true);
    expect(texts.some(x => x.includes('/boom-frame.png'))).toBe(true);
  }, 60_000);
});

describe('review 3 fixes', () => {
  test('S7: addJsonText reads numbers from the text, so a big integer keeps its digits', () => {
    const got = new Set<string>();
    addJsonText('{"a":9007199254740993123,"b":-12345,"c":1234.5678,"d":12,"e":["x-str",{"f":"{\\"g\\":98765432109876543210}"}],"h":1e300}', s => got.add(s));
    for (const want of ['9007199254740993123', '-12345', '12345', '1234.5678', 'x-str', '98765432109876543210', '1e300']) { expect(got.has(want)).toBe(true); }
    expect(got.has('12')).toBe(false);
    expect(got.has('9007199254740993000')).toBe(false);
    const none = new Set<string>();
    addJsonText('not json 123456', s => none.add(s));
    expect(none.size).toBe(0);
  });

  test('S7: JSON in a cookie value (raw or URL-encoded) and a big integer in localStorage are masked', async () => {
    const server = Bun.serve({
      port: 0,
      fetch(req) {
        if (new URL(req.url).pathname !== '/page.html') { return new Response('missing', { status: 404 }); }
        const html = `<!doctype html><title>t</title><script>
          var raw = decodeURIComponent(document.cookie.split('=')[1]);
          console.error('mail=' + raw.match(/"mail":"([^"]+)"/)[1] + ' id=' + raw.match(/"id":(\\d+)/)[1]);
          console.error('big=' + localStorage.getItem('prefs').match(/"big":(\\d+)/)[1]);
          console.error('raw=' + document.cookie.match(/raw=\\{"k":"([^"]+)"/)[1]);
        </script>`;
        return new Response(html, { headers: { 'content-type': 'text/html' } });
      },
    });
    const port = server.port;
    const flowDir = temp();
    const dir = temp();
    try {
      const cookieJson = `{"user":{"mail":"cookie-${SENTINEL}@x.com"},"id":12345678901234567890}`;
      writeFileSync(join(flowDir, 'state.json'), JSON.stringify({
        cookies: [
          { name: 'sid', value: encodeURIComponent(cookieJson), domain: '127.0.0.1', path: '/' },
          // A raw JSON value with a stray % cannot be URL-decoded: only the raw walk finds its leaf.
          { name: 'raw', value: `{"k":"rawleaf-${SENTINEL}","p":"100%"}`, domain: '127.0.0.1', path: '/' },
        ],
        origins: [{ origin: `http://127.0.0.1:${port}`, localStorage: [{ name: 'prefs', value: '{"big":9007199254740993123}' }] }],
      }));
      const flow = parseFlow({ storage: 'state.json', steps: [{ do: 'goto', url: 'page.html' }, { do: 'pause', ms: 300 }] });
      await recordClip({ dir, clip: 'c', flow, flowDir, url: `http://127.0.0.1:${port}/` });
    }
    finally { void server.stop(true); }
    const text = readFileSync(join(dir, 'footage', 'c', 'clip.json'), 'utf8');
    for (const leak of [SENTINEL, '12345678901234567890', '9007199254740993123']) { expect(text).not.toContain(leak); }
    const ev: CdpParams[] = JSON.parse(text).events;
    expect(ev.find(e => e.kind === 'console' && String(e.text).startsWith('mail='))!.text).toBe('mail=•••••• id=••••••');
    expect(ev.find(e => e.kind === 'console' && String(e.text).startsWith('big='))!.text).toBe('big=••••••');
    expect(ev.find(e => e.kind === 'console' && String(e.text).startsWith('raw='))!.text).toBe('raw=••••••');
  }, 60_000);

  test('nit: stripUrlQueries covers ftp, chrome-extension, data:, relative paths without a slash and path parameters', () => {
    expect(stripUrlQueries('get ftp://h/f?x=1 and FTPS://h/g#y')).toBe('get ftp://h/f and FTPS://h/g');
    expect(stripUrlQueries('at chrome-extension://abcdef/page.html?token=zz#a end')).toBe('at chrome-extension://abcdef/page.html end');
    expect(stripUrlQueries('img data:image/png;base64,iVBORw0KGgo= done')).toBe('img data:image/png done');
    expect(stripUrlQueries('x data:,secretvalue y')).toBe('x data: y');
    expect(stripUrlQueries('GET page?code=1 and dir/sub/page?code=2 end')).toBe('GET page and dir/sub/page end');
    expect(stripUrlQueries('"url":"next?state=zz"')).toBe('"url":"next"');
    expect(stripUrlQueries('https://h/p;jsessionid=ABC123?x=1')).toBe('https://h/p');
    expect(stripUrlQueries('go /p;jsessionid=ABC123 now')).toBe('go /p now');
    // Ordinary text is left alone.
    expect(stripUrlQueries('what? c# and data: foo and ok?')).toBe('what? c# and data: foo and ok?');
    // A "?" in prose is not a query: the relative form needs key=value after it.
    expect(stripUrlQueries('Is this ok?yes and a = b?.c and x?y')).toBe('Is this ok?yes and a = b?.c and x?y');
    expect(stripUrlQueries('open page.html?x=1 then dir/page?x=1')).toBe('open page.html then dir/page');
  });
});

describe('app errors a recording must not miss', () => {
  let server: ReturnType<typeof Bun.serve>;
  beforeAll(() => {
    server = Bun.serve({
      port: 0,
      hostname: '127.0.0.1',
      idleTimeout: 60,
      async fetch(req) {
        const u = new URL(req.url);
        const html = (body: string) => new Response(`<!doctype html><meta charset=utf-8>${body}`, { headers: { 'content-type': 'text/html' } });
        const app = (onClick: string, onLoad = '') => html(`<button id=b>Save</button><p id=s>Draft</p><script>${onLoad};document.getElementById('b').onclick=()=>{document.getElementById('s').textContent='Saved';${onClick}}</script>`);
        if (u.pathname === '/slow500') { return app('fetch(\'/api/slow500\',{method:\'POST\'})'); }
        if (u.pathname === '/hang') { return app('fetch(\'/api/hang\',{method:\'POST\'})'); }
        // A healthy app that always holds an event stream and a long poll open.
        if (u.pathname === '/live') { return app('fetch(\'/api/ok\',{method:\'POST\'})', 'new EventSource(\'/api/events\');(function poll(n){fetch(\'/api/poll?n=\'+n).then(()=>poll(n+1))})(0)'); }
        if (u.pathname === '/framed') { return app(`const f=document.createElement('iframe');f.src='http://localhost:${server.port}/frame';document.body.append(f)`); }
        if (u.pathname === '/frame') { return html('<script>throw new Error(\'frame crashed\')</script>'); }
        if (u.pathname === '/api/slow500') {
          await Bun.sleep(1500);
          return new Response('x', { status: 500 });
        }
        if (u.pathname === '/api/hang') { return new Promise<Response>(() => {}); }
        if (u.pathname === '/api/events') { return new Response(new ReadableStream({ start: c => c.enqueue(new TextEncoder().encode('data: 1\n\n')) }), { headers: { 'content-type': 'text/event-stream' } }); }
        if (u.pathname === '/api/poll') {
          await Bun.sleep(700);
          return Response.json({});
        }
        return new Response(null, { status: 204 });
      },
    });
  });
  afterAll(() => { void server.stop(true); });

  const record = async (path: string, extra: object[] = [], lang?: 'es' | 'en') => {
    const dir = temp();
    const flow = parseFlow({ steps: [{ do: 'chapter', id: 'ac1', label: 'Save' }, { do: 'goto', url: path }, { do: 'click', target: { css: '#b' } }, { do: 'proof', target: { text: 'Saved' }, label: 'Saved' }, ...extra] });
    await recordClip({ dir, clip: 'ac1', flow, url: `http://127.0.0.1:${server.port}/`, width: 800, height: 600, dpr: 1, lang });
    const clip = readClip(dir, 'ac1');
    const demo = validateDemo({ title: 't', lang: lang ?? 'en', intent: 'i', sources: ['illustrative'], url: 'http://127.0.0.1/', criteria: [{ id: 'ac1', text: 'The note is saved', title: 'Save note', flow: 'f.json' }] });
    return { clip, errors: clip.events.filter((e: CdpParams) => e.type === 'error') as CdpParams[], coverage: checkCoverage(demo, { ac1: clip }) };
  };

  test('a 500 that answers after the last step is recorded and blocks the demo', async () => {
    const r = await record('slow500');
    expect(r.errors).toMatchObject([{ kind: 'http', status: 500 }]);
    expect(r.coverage.errors.join('\n')).toContain('HTTP 500');
    // The wait for the answer is not part of the video.
    expect(r.errors[0].t).toBeGreaterThan(r.clip.duration);
  }, ciLimit(60_000, 3));

  test('an exception in a cross-origin iframe is recorded and blocks the demo', async () => {
    const r = await record('framed', [{ do: 'pause', ms: 1500 }]);
    expect(r.errors.some(e => e.kind === 'exception' && e.text.includes('frame crashed'))).toBe(true);
    expect(r.coverage.errors.join('\n')).toContain('frame crashed');
  }, ciLimit(60_000, 3));

  test('a request still unanswered after the cap is a pending error, in the video language', async () => {
    for (const [lang, words] of [['en', 'no answer'], ['es', 'sin respuesta']] as const) {
      const r = await record('hang', [], lang);
      expect(r.errors).toMatchObject([{ kind: 'pending' }]);
      expect(r.errors[0].text).toContain(words);
      expect(r.errors[0].text).toContain('/api/hang');
      expect(r.coverage.errors.join('\n')).toContain('pending error');
    }
  }, ciLimit(90_000, 3));

  test('a healthy app holding an event stream and a long poll open stays clean', async () => {
    const r = await record('live', [{ do: 'pause', ms: 1500 }]);
    expect(r.errors).toEqual([]);
    expect(r.coverage.errors).toEqual([]);
  }, ciLimit(60_000, 3));
});
