/* eslint-disable ts/no-explicit-any */
import { describe, expect, test } from 'bun:test';
import demo from '../../examples/pieces/http.scene.js';
import posterFactory from '../../presets/poster/preset.js';
import studioFactory from '../../presets/studio/preset.js';
import { definePreset } from '../preset.js';
import { runQA } from '../qa.js';
import { hologram } from '../test-presets.ts';
import { buildScene, qaOfDemo, records, STYLES } from './harness-b.ts';
import { pieces } from './http.js';
import { pieces as titles } from './titles.js';

const ALL = [...STYLES, ['poster', definePreset(posterFactory)], ['studio', definePreset(studioFactory)]] as const;

const short = { method: 'GET', path: '/v1/points', response: { status: 200, body: { points: 140 } } };
const exchange = {
  method: 'post',
  path: '/v1/redemptions',
  request: { headers: { 'content-type': 'application/json' }, body: { points: 500 } },
  response: { status: 201, reason: 'Created', headers: ['location: /v1/redemptions/red_88'], body: { id: 'red_88', balance: { points: 140 } } },
};

function make(opts: any = {}, style: any = hologram, spec: any = {}) {
  let handle: any;
  let reg: any;
  const built = buildScene((s: any) => {
    Object.assign(s, spec);
    reg = s.reg;
    handle = s.http({ id: 'call', ...(opts.exchanges ? {} : exchange), ...opts });
  }, pieces, 14, style);
  return { ...built, handle, reg };
}
const texts = (engine: any, t: number, id = 'call') => records(engine, t)[id].texts.map((x: any) => x.text);
const drawn = (h: any, t: number): string[] => {
  h.log.length = 0;
  h.engine.render(t);
  return h.log.filter((e: any[]) => e[0] === 'fillText').map((e: any[]) => String(e[1]));
};

describe('http', () => {
  for (const [name, style] of ALL) {
    test(`one and two exchanges lay out inside the area and pass the gate (${name})`, () => {
      for (const opts of [{}, { exchanges: [short, { ...short, title: 'retry' }] }]) {
        const { engine, handle } = make(opts, style);
        expect(runQA(engine, [1, 3, 6, 13], { determinism: false }).errors).toEqual([]);
        const r = records(engine, 13).call.rect;
        expect(r.x).toBeGreaterThanOrEqual(80);
        expect(r.x + r.w).toBeLessThanOrEqual(1840.5);
        expect(r.y).toBeGreaterThanOrEqual(244);
        expect(r.y + r.h).toBeLessThanOrEqual(880.5);
        expect(['sides', 'stacked', 'rows', 'columns']).toContain(handle.layout);
      }
    });

    test(`demo passes the QA gate (${name})`, () => {
      expect(qaOfDemo(demo, { ...titles, ...pieces }, style).errors).toEqual([]);
    });
  }

  test('writes what it was given and nothing it was not', () => {
    const { engine } = make();
    const all = texts(engine, 13);
    expect(all).toEqual(expect.arrayContaining(['POST', '/v1/redemptions', '201', 'Created', 'content-type:', 'application/json', 'location:', '/v1/redemptions/red_88', '  "points": 500', 'request', 'response']));
    const bare = make({ request: undefined, response: { status: 204 } });
    expect(texts(bare.engine, 13)).toEqual(['illustrative example', 'POST', '/v1/redemptions', 'request', '204', 'response']);
  });

  test('string bodies are shown line by line as written', () => {
    const { engine } = make({ request: { body: 'a=1\nb=2' }, response: { status: 200, body: ['ok', 'done'] } });
    expect(texts(engine, 13)).toEqual(expect.arrayContaining(['a=1', 'b=2', 'ok', 'done']));
  });

  test('the response appears after the request, the second exchange after the first', () => {
    const { engine, handle } = make({ exchanges: [exchange, exchange] });
    const { marks } = handle;
    expect(marks.request).toBeLessThan(marks.response);
    expect(marks.response).toBeLessThan(marks.request2);
    expect(marks.request2).toBeLessThan(marks.response2);
    expect(texts(engine, marks.request)).not.toContain('201');
    expect(texts(engine, marks.response).filter((x: string) => x === '201')).toHaveLength(1);
    expect(texts(engine, 13).filter((x: string) => x === '201')).toHaveLength(2);
  });

  test('highlights take method, path, status, a header, a body line or key, and register fields', () => {
    const targets = ['method', 'path', 'status', 'request.Content-Type', 'response.location', 'request.body', 'response.body.balance', 'response.body.2'];
    const { handle, reg } = make({ highlights: targets.map((target, i) => ({ target, at: 6 + i * 0.2 })) });
    expect(handle.end).toBeGreaterThanOrEqual(7.8);
    for (const id of ['call', 'call.request', 'call.response', 'call.path', 'call.status', 'call.request.content-type', 'call.response.body.balance', 'call.response.body.1']) { expect(reg.has(id)).toBe(true); }
    expect(() => make({ highlights: [{ target: 'response.body.nope' }] })).toThrow('unknown target');
    expect(() => make({ highlights: [{ target: 'status', exchange: 1 }] })).toThrow('unknown target');
  });

  test('mistakes fail at build time', () => {
    expect(() => make({ method: undefined })).toThrow('method and path');
    expect(() => make({ response: {} })).toThrow('response.status');
    expect(() => make({ request: { headers: ['no-colon'] } })).toThrow('Name: value');
    expect(() => make({ exchanges: [exchange, exchange, exchange] })).toThrow('one or two');
    expect(() => make({ exchanges: [exchange], method: 'GET' })).toThrow('not both');
  });

  test('a body that is not data is refused in words', () => {
    const loop: any = {};
    loop.self = loop;
    for (const body of [() => 1, Symbol('x'), 10n, loop]) {
      expect(() => make({ request: { body } })).toThrow('exchange 0 request: body cannot be printed as JSON');
    }
  });

  test('a line too long, or too many lines, is reported and never cut', () => {
    const long = 'x'.repeat(220);
    const wide = make({ request: { body: long } });
    expect(texts(wide.engine, 13)).toContain(long);
    expect(runQA(wide.engine, [13], { determinism: false }).errors.map((e: any) => e.type)).toContain('text-overflow');
    const tall = make({ response: { status: 200, body: Array.from({ length: 60 }, (_, i) => `row ${i}`) } });
    expect(runQA(tall.engine, [13], { determinism: false }).errors.map((e: any) => e.type)).toContain('text-overflow');
  });
});

describe('http origin badge', () => {
  test('says illustrative example by default, in the language of the video', () => {
    expect(texts(make().engine, 13)).toContain('illustrative example');
    const es = make({}, hologram, { lang: 'es' });
    expect(texts(es.engine, 13)).toEqual(expect.arrayContaining(['ejemplo ilustrativo', 'solicitud', 'respuesta']));
  });

  test('a source changes it to a transcription, never to a claim', () => {
    expect(texts(make({ source: 'orders.log' }).engine, 13)).toContain('transcribed from orders.log');
    expect(texts(make({ source: 'orders.log', lang: 'es' }).engine, 13)).toContain('transcrito de orders.log');
    expect(() => make({ source: '  ' })).toThrow('source must name');
    expect(() => make({ source: false })).toThrow('source must name');
    expect(() => make({ source: 'a verified run' })).toThrow('cannot claim');
    expect(() => make({ source: 'corrida comprobada' })).toThrow('cannot claim');
    expect(() => make({ source: 'verify.test.ts' })).not.toThrow();
  });

  test('claim words in either language are refused, longer words that contain them are not', () => {
    const claims = ['verified', 'it verifies', 'proof', 'Proven', 'verificado', 'verificada', 'verificados', 'verificadas', 'probado', 'probados', 'comprobado', 'comprobadas', 'demostrado', 'veri\u200Bfied', 'pro\u00ADven', 'ver\u2060ificados'];
    for (const source of claims) { expect(() => make({ source })).toThrow('cannot claim'); }
    for (const source of ['proofread.md', 'waterproof.log', 'unverified notes', 'verify.test.ts', 'aprobado.txt']) { expect(() => make({ source })).not.toThrow(); }
  });

  test('invisible characters are stripped, and a source made only of them is empty', () => {
    for (const source of ['\u200B', ' \u200B\u200D\uFEFF ', '\u2060\u00AD', '\u3164', '\u0000']) { expect(() => make({ source })).toThrow('source must name'); }
    expect(texts(make({ source: 'orders\u200B.log\uFEFF' }).engine, 13)).toContain('transcribed from orders.log');
  });

  test('two cropped badges stack, identical ones merge, and the gate stays clean', () => {
    const build = (second: any) => buildScene((s: any) => {
      s.http({ id: 'one', ...short, area: { x: 80, y: 244, w: 860, h: 636 } });
      s.http({ id: 'two', ...short, ...second, area: { x: 980, y: 244, w: 860, h: 636 } });
      s.camera.focus({ x: 700, y: 600, w: 520, h: 200 }, 5, 1);
      s.camera.reset(9, 1);
    }, pieces, 14);
    const times = [4, 5.5, 6, 7, 8, 9.5, 11];
    const pins = (engine: any) => ['one', 'two'].map(id => records(engine, 7)[`${id}-origin-pin`]);

    const stacked = build({ source: 'orders.log' });
    const [a, b] = pins(stacked.engine);
    expect([a.alpha, b.alpha]).toEqual([1, 1]);
    expect(b.rect.y).toBeGreaterThanOrEqual(a.rect.y + a.rect.h);
    expect(runQA(stacked.engine, times, { determinism: false }).errors).toEqual([]);

    const merged = build({});
    expect(pins(merged.engine).map(r => r.alpha)).toEqual([1, 0]);
    expect(drawn(merged, 7).filter(x => x === 'illustrative example')).toHaveLength(3);
    expect(runQA(merged.engine, times, { determinism: false }).errors).toEqual([]);
  });

  test('no option removes it: it is drawn from the first frame the piece is', () => {
    const h = make({ badge: false, illustrative: false, labels: { illustrative: '' }, at: 1 });
    expect(drawn(h, 1.2)).toContain('illustrative example');
    expect(drawn(h, 13)).toContain('illustrative example');
    expect(texts(h.engine, 13)).toContain('illustrative example');
  });

  test('a source too long for the badge fails the gate', () => {
    const { engine } = make({ source: `run ${'9'.repeat(300)}` });
    expect(runQA(engine, [13], { determinism: false }).errors.map((e: any) => e.type)).toContain('text-overflow');
  });

  test('a pinned copy appears only while the camera pushes the badge out of the frame', () => {
    const built = buildScene((s: any) => {
      s.http({ id: 'call', ...exchange });
      s.camera.focus({ x: 100, y: 600, w: 300, h: 150 }, 5, 1);
      s.camera.reset(8, 1);
    }, pieces, 14);
    const pin = (t: number) => records(built.engine, t)['call-origin-pin'].alpha;
    expect(pin(4)).toBe(0);
    expect(pin(7)).toBe(1);
    expect(pin(11)).toBe(0);
    expect(drawn(built, 7).filter(x => x === 'illustrative example')).toHaveLength(2);
    expect(runQA(built.engine, [4, 7, 11], { determinism: false }).errors).toEqual([]);
  });
});
