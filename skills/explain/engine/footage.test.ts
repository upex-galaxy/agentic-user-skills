/* eslint-disable ts/no-explicit-any */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, test } from 'bun:test';
import { createAssets, frameIndex, readPageAssets } from './assets.js';
import { createEngine, kit } from './index.js';
import { installRoughStub, makeStubCtx } from './stub-ctx.ts';
import { hologram } from './test-presets.ts';

const CLIP = JSON.parse(readFileSync(join(import.meta.dir, 'fixtures/clip-tiny/clip.json'), 'utf8'));

/** Assets over the fixture clip with a fake network: fetch records the URL, decode makes a bitmap-like object. */
function fakeAssets(max?: number) {
  const fetched: string[] = [];
  const closed: string[] = [];
  const assets = createAssets({ clips: { 'clip-tiny': CLIP } }, {
    max,
    fetch: async (url: string) => {
      fetched.push(url);
      return { ok: true, status: 200, blob: async () => url };
    },
    decode: async (url: string) => ({ url, close: () => closed.push(url) }),
  });
  return { assets, fetched, closed };
}

const AREA = { x: 100, y: 100, w: 640, h: 400 }; // 1.6 aspect: the 160x100 clip fills it at 4x

function build(make: (s: any) => void, assets: any = fakeAssets().assets, dur = 10) {
  const stub = makeStubCtx(0.55);
  installRoughStub(stub.log);
  const engine = createEngine({ canvas: stub.canvas, style: hologram, spec: { title: 't', scenes: [kit.scene({ name: 'demo', dur, build: make })] }, assets } as any);
  return { engine, ...stub };
}

describe('frame lookup', () => {
  test('the frame shown is the last one with t <= the clip time; before the start, the first', () => {
    const f = CLIP.frames;
    expect(frameIndex(f, -3)).toBe(0);
    expect(frameIndex(f, 0)).toBe(0);
    expect(frameIndex(f, 0.99)).toBe(0);
    expect(frameIndex(f, 1)).toBe(1);
    expect(frameIndex(f, 2.49)).toBe(1);
    expect(frameIndex(f, 2.5)).toBe(2);
    expect(frameIndex(f, 3)).toBe(3);
    expect(frameIndex(f, 99)).toBe(3);
    expect(frameIndex([{ t: 5, f: 'a.jpg' }], 1)).toBe(0);
    expect(() => frameIndex([], 0)).toThrow('no frames');
  });

  test('assets: unknown clip, frame URL, readPageAssets from the inert block', () => {
    const { assets } = fakeAssets();
    expect(assets.ids()).toEqual(['clip-tiny']);
    expect(() => assets.clip('nope')).toThrow('no clip "nope" (clips: clip-tiny)');
    expect(assets.url('clip-tiny', 2)).toBe('assets/clip-tiny/frames/000003.jpg');
    expect(assets.frameIndex('clip-tiny', 2.6)).toBe(2);
    const doc = (text: string | null) => ({ getElementById: (id: string) => (id === 'explain-assets' && text !== null ? { textContent: text } : null) });
    expect(readPageAssets(doc(null))).toBeNull();
    expect(readPageAssets(doc('{"clips":{}}'))).toBeNull();
    expect(readPageAssets(doc(JSON.stringify({ clips: { 'clip-tiny': CLIP } })))?.ids()).toEqual(['clip-tiny']);
  });
});

describe('bitmap cache', () => {
  test('loads once, answers from memory, evicts the oldest frame nobody is holding', async () => {
    const { assets, fetched, closed } = fakeAssets(2);
    expect(assets.bitmap('clip-tiny', 0)).toBeNull();
    await Promise.all([assets.need('clip-tiny', 0), assets.need('clip-tiny', 0)]);
    expect(fetched).toEqual(['assets/clip-tiny/frames/000001.jpg']);
    expect(assets.bitmap('clip-tiny', 0).url).toBe('assets/clip-tiny/frames/000001.jpg');
    await assets.need('clip-tiny', 1);
    expect(assets.size()).toBe(2);
    // A new prepare holds only what it asks for: frame 0 is the oldest and goes when frame 2 arrives.
    assets.beginHold();
    await assets.need('clip-tiny', 2);
    expect(assets.size()).toBe(2);
    expect(assets.bitmap('clip-tiny', 0)).toBeNull();
    expect(closed).toEqual(['assets/clip-tiny/frames/000001.jpg']);
  });

  test('a frame a pending prepare needs is never evicted, even over the limit', async () => {
    const { assets, closed } = fakeAssets(2);
    assets.beginHold();
    for (const i of [0, 1, 2]) { await assets.need('clip-tiny', i); }
    expect(assets.size()).toBe(3);
    expect(closed).toEqual([]);
    // The next prepare holds frame 2 only: loading frame 3 trims the cache back to 2 by closing the oldest frames.
    assets.beginHold();
    await assets.need('clip-tiny', 2);
    await assets.need('clip-tiny', 3);
    expect(assets.size()).toBe(2);
    expect(closed).toEqual(['assets/clip-tiny/frames/000001.jpg', 'assets/clip-tiny/frames/000002.jpg']);
    expect(assets.bitmap('clip-tiny', 2)).not.toBeNull();
  });

  test('a failed fetch names the URL and the status', async () => {
    const assets = createAssets({ clips: { 'clip-tiny': CLIP } }, { fetch: async () => ({ ok: false, status: 404, blob: async () => null }), decode: async () => ({}) });
    const fail = async (p: Promise<void>) => p.then(() => null, (e: Error) => e);
    expect((await fail(assets.need('clip-tiny', 1)))?.message).toContain('cannot load assets/clip-tiny/frames/000002.jpg (HTTP 404)');
    expect((await fail(assets.need('clip-tiny', 1)))?.message).toContain('HTTP 404');
  });
});

describe('s.footage', () => {
  test('the default segment is the whole clip at 1x; after it the last frame holds', () => {
    const made: any = {};
    build((s) => { made.f = s.footage({ id: 'f', clip: 'clip-tiny', rect: AREA, at: 1 }); });
    const f = made.f;
    expect(f.segmentsOut).toEqual([{ from: 0, to: 4, speed: 1, at: 1, end: 5 }]);
    expect(f.end).toBe(5);
    expect(f.meta.clip).toBe('clip-tiny');
    expect(f.clipAt(0)).toBe(0);
    expect(f.clipAt(1)).toBe(0);
    expect(f.clipAt(3.5)).toBe(2.5);
    expect(f.clipAt(9)).toBe(4);
    expect(f.sceneAt(2.5)).toBe(3.5);
    expect(f.sceneAt(4.5)).toBeNull();
  });

  test('segments play one after the other from `at`, with their own speed', () => {
    const made: any = {};
    build((s) => { made.f = s.footage({ id: 'f', clip: 'clip-tiny', rect: AREA, at: 0.5, segments: [{ from: 0, to: 1 }, { from: 2.5, to: 3.5, speed: 2 }] }); });
    const f = made.f;
    expect(f.segmentsOut).toEqual([{ from: 0, to: 1, speed: 1, at: 0.5, end: 1.5 }, { from: 2.5, to: 3.5, speed: 2, at: 1.5, end: 2 }]);
    expect(f.end).toBe(2);
    expect([0, 0.5, 1, 1.5, 1.75, 5].map(f.clipAt)).toEqual([0, 0, 0.5, 2.5, 3, 3.5]);
    expect([0.5, 1, 1.5, 3, 3.5].map(f.sceneAt)).toEqual([1, 1.5, null, 1.75, 2]);
    expect(f.sceneAt(1.5)).toBeNull();
    expect(f.sceneAt(2)).toBeNull();
  });

  test('toScene maps CSS px of the viewport into the drawn image rect; <id>.page registers it', () => {
    const made: any = {};
    const { engine } = build((s) => {
      made.f = s.footage({ id: 'f', clip: 'clip-tiny', rect: { x: 100, y: 100, w: 800, h: 400 } });
      made.page = s.reg.get('f.page');
    });
    // 800x400 holds a 1.6 clip at 640x400, centered: x from 180.
    expect(made.page).toEqual({ x: 180, y: 100, w: 640, h: 400 });
    expect(made.f.page).toEqual(made.page);
    expect(made.f.toScene([80, 50])).toEqual([180 + 320, 100 + 200]);
    expect(made.f.toScene({ x: 20, y: 10, w: 40, h: 20 })).toEqual({ x: 180 + 80, y: 100 + 40, w: 160, h: 80 });
    expect(() => made.f.toScene('x')).toThrow('toScene takes a rect');
    expect(engine.needsPrepare).toBe(true);
  });

  test('fit cover fills the rect and crops; in: hosts the footage in a browser body', () => {
    const made: any = {};
    build((s) => {
      s.browser({ id: 'web', rect: { x: 100, y: 100, w: 900, h: 600 } });
      made.hosted = s.footage({ id: 'h', clip: 'clip-tiny', in: 'web.body' });
      made.cover = s.footage({ id: 'c', clip: 'clip-tiny', rect: { x: 0, y: 0, w: 400, h: 400 }, fit: 'cover' });
      made.body = s.reg.get('web.body');
    });
    expect(made.hosted.rect).toEqual(made.body);
    expect(made.cover.page.h).toBe(400);
    expect(made.cover.page.w).toBe(640);
    expect(() => build(s => s.footage({ clip: 'clip-tiny', rect: AREA, fit: 'stretch' }))).toThrow('fit must be one of contain, cover');
  });

  test('bad segments and an unknown clip fail with the fix', () => {
    const f = (o: any) => () => build(s => s.footage({ id: 'f', clip: 'clip-tiny', rect: AREA, ...o }));
    expect(f({ clip: 'ac1' })).toThrow('footage: no clip "ac1" (clips: clip-tiny). Run: explain record <dir> ...');
    expect(f({ segments: [] })).toThrow('non-empty list');
    expect(f({ segments: [{ from: 2, to: 1 }] })).toThrow('segment 0');
    expect(f({ segments: [{ from: 0, to: 9 }] })).toThrow('past the end of the clip (4 s)');
    expect(f({ segments: [{ from: 0, to: 1, speed: 0 }] })).toThrow('speed must be a number above 0');
    const stub = makeStubCtx();
    const none = () => createEngine({ canvas: stub.canvas, style: hologram, spec: { scenes: [kit.scene({ name: 'a', dur: 3, build: (s: any) => s.footage({ clip: 'ac1', rect: AREA }) })] } } as any);
    expect(none).toThrow('footage: no clip "ac1" (clips: none). Run: explain record <dir> ...');
  });

  test('prepare loads the frame of the time, render draws it; before it loads, a panel fill and no image', async () => {
    const { assets, fetched } = fakeAssets();
    const { engine, log } = build((s) => { s.footage({ id: 'f', clip: 'clip-tiny', rect: AREA, at: 1 }); }, assets);
    const draws = () => log.filter(e => e[0] === 'drawImage');
    engine.render(1.2);
    expect(draws()).toEqual([]);
    await engine.prepare(0.2);
    expect(fetched).toEqual([]); // not shown before `at`
    await engine.prepare(1.2);
    expect(fetched).toEqual(['assets/clip-tiny/frames/000001.jpg']);
    log.length = 0;
    engine.render(1.2);
    expect(draws().length).toBe(1);
    expect((draws()[0][1] as any).url).toBe('assets/clip-tiny/frames/000001.jpg');
    expect(draws()[0].slice(2)).toEqual([AREA.x, AREA.y, AREA.w, AREA.h]);
    // Frames change at the clip times 1, 2.5 and 3 (scene time + 1 here).
    await engine.prepare([2.2, 3.6, 4.2]);
    expect(fetched.map(u => u.slice(-10))).toEqual(['000001.jpg', '000002.jpg', '000003.jpg', '000004.jpg']);
    log.length = 0;
    engine.render(3.6);
    expect((draws()[0][1] as any).url.slice(-10)).toBe('000003.jpg');
  });

  test('a scene without footage has nothing to prepare', async () => {
    const { engine } = build((s) => { s.heading({ text: 'Hola' }); }, null);
    expect(engine.needsPrepare).toBe(false);
    await engine.prepare(1);
    await engine.prepare([0, 2]);
  });

  test('render is pure: the same time draws the same calls', async () => {
    const { engine, log } = build((s) => { s.footage({ id: 'f', clip: 'clip-tiny', rect: AREA }); });
    await engine.prepare(1.5);
    log.length = 0;
    engine.render(1.5);
    const a = JSON.stringify(log.map(e => (e[0] === 'drawImage' ? [e[0], (e[1] as any).url, ...e.slice(2)] : e)));
    log.length = 0;
    engine.render(7);
    engine.render(1.5);
    const b = JSON.stringify(log.slice(-JSON.parse(a).length).map(e => (e[0] === 'drawImage' ? [e[0], (e[1] as any).url, ...e.slice(2)] : e)));
    expect(b).toBe(a);
  });
});

describe('s.backstage', () => {
  test('blurs and darkens the footage inside its window, ramped in and out', async () => {
    const { assets } = fakeAssets();
    const { engine, log } = build((s) => {
      s.footage({ id: 'f', clip: 'clip-tiny', rect: AREA });
      s.backstage({ footage: 'f', at: 2, until: 6, blur: 14, dim: 0.5, ramp: 0.4 });
    }, assets);
    const filters = (t: number) => {
      log.length = 0;
      engine.render(t);
      return log.filter(e => e[0] === 'set' && e[1] === 'filter').map(e => e[2]);
    };
    await engine.prepare([0, 1, 2.2, 4, 7]);
    expect(filters(1)).toEqual(['none']);
    const ramp = filters(2.2)[0] as string;
    expect(ramp).toMatch(/^blur\(/);
    expect(Number.parseFloat(ramp.slice(5))).toBeGreaterThan(0);
    expect(Number.parseFloat(ramp.slice(5))).toBeLessThan(14);
    expect(filters(4)).toEqual(['blur(14px)', 'none']);
    expect(filters(7)).toEqual(['none']);
  });

  test('needs a footage item of the scene, and until after at', () => {
    expect(() => build((s) => { s.backstage({ footage: 'f', at: 1 }); })).toThrow('backstage: no footage "f" in this scene (footage items: none)');
    expect(() => build((s) => {
      s.footage({ id: 'f', clip: 'clip-tiny', rect: AREA });
      s.backstage({ footage: 'f', at: 3, until: 2 });
    })).toThrow('until (2) must be after at (3)');
  });
});
