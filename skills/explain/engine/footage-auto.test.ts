/* eslint-disable ts/no-explicit-any */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, test } from 'bun:test';
import { createAssets } from './assets.js';
import { createEngine, kit } from './index.js';
import { autoSegments, footageEnd, leadIn, shortUrl, skipLabel } from './pieces/demo.js';
import { installRoughStub, makeStubCtx } from './stub-ctx.ts';
import { hologram } from './test-presets.ts';

const CLIP = JSON.parse(readFileSync(join(import.meta.dir, 'fixtures/clip-flow/clip.json'), 'utf8'));
const AREA = { x: 160, y: 244, w: 1600, h: 640 };

function build(make: (s: any) => void, meta: any = CLIP, dur = 40) {
  const stub = makeStubCtx(0.55);
  installRoughStub(stub.log);
  const assets = createAssets({ clips: { 'clip-flow': meta } }, { fetch: async (url: string) => ({ ok: true, status: 200, blob: async () => url }), decode: async (url: string) => ({ url }) });
  const items: any[] = [];
  const engine = createEngine({ canvas: stub.canvas, style: hologram, spec: { title: 't', scenes: [kit.scene({ name: 'demo', dur, build: (s: any) => { make(s); items.push(...s.items); items.push(s); } })] }, assets } as any);
  return { engine, items: items.filter(it => !('uid' in it)), s: items.find(it => 'uid' in it), ...stub };
}
const auto = (meta: unknown, cut?: object): any[] => autoSegments(meta, cut);
const withEvents = (events: unknown[], extra: object = {}) => ({ ...CLIP, events, ...extra });

describe('automatic cuts', () => {
  test('a wait over minWait keeps edge at 1x on each side and its middle lasts about collapse; shorter and keep waits are untouched', () => {
    const segs = auto(CLIP);
    // 5-8 s compresses (2.2 s of middle into 1 s); 8.5-9.5 is under 1.5 s; 10-12 is keep; 16-60 is cut.
    expect(segs.map(g => [g.from, g.to])).toEqual([[0, 5.4], [5.4, 7.6], [7.6, 16.4], [59.6, 70]]);
    expect(segs[1].speed).toBeCloseTo(2.2, 6);
    expect(segs[1].skip).toEqual({ seconds: 3 }); // the real wait (5 to 8 s), not the compressed middle
    expect(segs[0].speed).toBe(1);
    expect(segs[0].to - segs[0].from).toBeCloseTo(5.4, 6); // edge seconds kept at 1x after the wait starts
    // The waits' scene duration is edge + collapse + edge.
    const length = (from: number, to: number) => segs.filter(g => g.from >= from && g.to <= to).reduce((n, g) => n + (g.to - g.from) / g.speed, 0);
    expect(length(4.6, 8)).toBeCloseTo(1, 6); // the fast middle alone
    expect(segs[3].cutBefore).toBe(44);
    expect(segs.every(g => g.speed >= 1)).toBe(true);
  });

  test('options move the thresholds; a clip without waits is one segment', () => {
    expect(auto(CLIP, { minWait: 5 }).map(g => [g.from, g.to])).toEqual([[0, 16.4], [59.6, 70]]);
    const tight = auto(CLIP, { hardCut: 100, collapse: 2 });
    expect(tight.some(g => g.cutBefore !== undefined)).toBe(false);
    expect(tight.find(g => g.skip && g.from > 15)?.speed).toBeCloseTo(43.2 / 2, 6);
    expect(auto(withEvents([]))).toEqual([{ from: 0, to: 70, speed: 1 }]);
    // A wait whose middle is not longer than collapse is left alone.
    expect(auto(withEvents([{ type: 'wait', t: 1, end: 2.7, keep: false }]))).toEqual([{ from: 0, to: 70, speed: 1 }]);
  });

  test('segments: \'auto\' maps scene time, exposes skips and adds one timeSkip marker per skip', () => {
    const made: any = {};
    const { items } = build((s) => { made.f = s.footage({ id: 'f', clip: 'clip-flow', rect: AREA, segments: 'auto' }); });
    const f = made.f;
    expect(f.end).toBeCloseTo(0.4 + 5 + 1 + 8.8 + 10.4, 6);
    expect(f.skips).toEqual([{ at: 5.4, end: 6.4, seconds: 3 }, { at: 15.2, end: 15.2, seconds: 44 }]);
    expect(f.segmentsOut[1]).toMatchObject({ from: 5.4, to: 7.6, at: 5.4 });
    expect(f.segmentsOut[1].speed).toBeCloseTo(2.2, 6);
    expect(f.segmentsOut[1].end).toBeCloseTo(6.4, 6);
    expect(f.sceneAt(30)).toBeNull();
    expect(f.sceneAt(59.6)).toBeCloseTo(15.2, 6);
    expect(f.clipAt(15.2)).toBeCloseTo(59.6, 6);
    const marks = items.filter(it => it.kind === 'timeskip');
    expect(marks.map(m => m.texts())).toEqual([['+3 s'], ['+44 s']]);
    expect(marks.every(m => m.hud === true)).toBe(true);
    const off = build((s) => { s.footage({ id: 'f', clip: 'clip-flow', rect: AREA, segments: 'auto', timeSkip: false }); });
    expect(off.items.filter(it => it.kind === 'timeskip').length).toBe(0);
    const plain = build((s) => { s.footage({ id: 'f', clip: 'clip-flow', rect: AREA }); });
    expect(plain.items.filter(it => it.kind === 'timeskip').length).toBe(0);
  });
});

describe('s.timeSkip', () => {
  test('formats seconds and minutes', () => {
    expect([0.2, 38, 38.4, 59, 60, 89, 90, 120, 300].map(skipLabel)).toEqual(['+1 s', '+38 s', '+38 s', '+59 s', '+1 min', '+1 min', '+2 min', '+2 min', '+5 min']);
  });

  test('is a HUD pill at the top right of the content area, fades with time, reports its text to QA and the opening-mark check', () => {
    const { items, engine, s } = build((b) => { b.timeSkip({ id: 'k', at: 2, seconds: 125 }); });
    const k = items.find(it => it.id === 'k');
    expect(k.hud).toBe(true);
    expect(k.texts()).toEqual(['+2 min']);
    expect(k.rect.x + k.rect.w).toBeLessThanOrEqual(s.area.x + s.area.w);
    expect(k.rect.y).toBeGreaterThanOrEqual(s.area.y);
    expect(engine.texts().map((x: any) => x.text)).toContain('+2 min');
    const alpha = (t: number) => (engine.sample(t)[0].records.find((r: any) => r.id === 'k')?.alpha ?? 0);
    expect(alpha(1)).toBe(0);
    expect(alpha(2.5)).toBe(1);
    expect(alpha(3.2)).toBe(0);
    const rec = engine.sample(2.5)[0].records.find((r: any) => r.id === 'k');
    expect(rec.texts[0].text).toBe('+2 min');
    expect(rec.texts[0].overflow).toBe(false);
    expect(() => build((b) => { b.timeSkip({ seconds: 0 }); })).toThrow('seconds must be above 0');
  });

  test('draws a clock whose hand turns', () => {
    const { engine, log } = build((b) => { b.timeSkip({ id: 'k', at: 0, seconds: 30, dur: 3 }); });
    const lines = (t: number) => {
      log.length = 0;
      engine.render(t);
      return JSON.stringify(log);
    };
    expect(lines(0.5)).not.toBe(lines(0.6));
    expect(lines(0.5)).toBe(lines(0.5));
  });
});

describe('footage frame: browser', () => {
  test('registers <id>.browser with a body of the clip aspect, the footage in it, the URL without the query', () => {
    const made: any = {};
    const { items, s } = build((b) => { made.f = b.footage({ id: 'f', clip: 'clip-flow', frame: 'browser' }); });
    const body = s.reg.get('f.browser.body');
    expect(s.reg.has('f.browser')).toBe(true);
    expect(body.w / body.h).toBeCloseTo(1440 / 900, 2);
    expect(made.f.rect).toEqual(body);
    expect(made.f.page.w).toBeCloseTo(body.w, 3);
    const browser = items.find(it => it.kind === 'browser');
    expect(browser.texts()).toEqual(['app.example.com/courses', 'app.example.com/pay']); // one entry per page of the clip
    // Fits the content area and is centered in it.
    const r = s.reg.get('f.browser');
    expect(r.y).toBeGreaterThanOrEqual(s.area.y - 1);
    expect(r.y + r.h).toBeLessThanOrEqual(s.area.y + s.area.h + 1);
    expect(r.x + r.w / 2).toBeCloseTo(s.area.x + s.area.w / 2, 1);
    expect(() => build((b) => { b.footage({ clip: 'clip-flow', frame: 'phone' }); })).toThrow('frame must be \'browser\'');
  });

  test('url option wins; shortUrl drops scheme and query and keeps file URLs short', () => {
    expect(shortUrl('https://app.example.com/a/b/?x=1#h')).toBe('app.example.com/a/b');
    expect(shortUrl('https://app.example.com/')).toBe('app.example.com');
    expect(shortUrl('file:///tmp/x/app/courses.html')).toBe('app/courses.html');
    expect(shortUrl(`https://h.io/${'a'.repeat(80)}`).length).toBe(56);
    const { items } = build((b) => { b.footage({ id: 'f', clip: 'clip-flow', frame: 'browser', url: 'demo.app/start' }); });
    expect(items.find(it => it.kind === 'browser').texts()).toEqual(['demo.app/start']);
  });
});

describe('s.follow', () => {
  const run = (meta: any = CLIP, o: any = {}) => {
    const made: any = {};
    const r = build((b) => {
      made.f = b.footage({ id: 'f', clip: 'clip-flow', rect: AREA, segments: 'auto', timeSkip: false });
      made.follow = b.follow({ footage: 'f', ...o });
    }, meta);
    return { ...r, ...made };
  };

  test('focuses each event by a registered id, never overlaps two camera moves, and caps the zoom like camera.focus', () => {
    const { s, follow, f, engine } = run();
    expect(follow.focuses.length).toBeGreaterThanOrEqual(4);
    const moves = s.camera.moves;
    for (let i = 1; i < moves.length; i++) { expect(moves[i].at).toBeGreaterThanOrEqual(moves[i - 1].at + moves[i - 1].dur - 1e-9); }
    expect(moves.every((m: any) => m.dur >= 0.25 - 1e-9)).toBe(true);
    for (const fc of follow.focuses) {
      expect(fc.id).toMatch(/^f\.focus-\d+$/);
      expect(s.reg.get(fc.id)).toEqual(fc.rect);
      const m = moves.find((x: any) => x.target === fc.id);
      expect(m).toBeDefined();
      expect(s.camera.at(m.at + m.dur).z).toBeLessThanOrEqual(1.8 + 1e-9);
    }
    // The fill target (500x50 CSS px) is small enough for the full 1.8 zoom; the 800 px wide proof is capped by the area.
    const zoomOf = (label: string) => { const fc = follow.focuses.find((x: any) => x.event.label === label); const m = moves.find((x: any) => x.target === fc.id); return s.camera.at(m.at + m.dur).z; };
    expect(zoomOf('Name')).toBeCloseTo(1.8, 6);
    expect(zoomOf('Paid')).toBeLessThan(1.8);
    expect(engine.state(0).layers.length).toBe(1);
    // The ghost click sits in the cut: no segment, no focus and no cursor stop.
    expect(follow.focuses.some((x: any) => x.event.label === 'ghost')).toBe(false);
    expect(f.sceneAt(30)).toBeNull();
  });

  test('the camera is back at 1x after the last event, between far events and on a page change', () => {
    const { s, follow } = run();
    const fills = follow.focuses.find((x: any) => x.event.label === 'Name');
    const pay = follow.focuses.find((x: any) => x.event.label === 'Pay');
    // Name (fill) and Pay are far apart and a nav sits between them: one reset between.
    const between = follow.resets.filter((r: any) => r.at > fills.at && r.at < pay.at);
    expect(between.length).toBe(1);
    expect(s.camera.at(between[0].at + between[0].dur).z).toBe(1);
    const last = follow.resets[follow.resets.length - 1];
    expect(last.at).toBeGreaterThan(follow.focuses[follow.focuses.length - 1].at);
    expect(s.camera.at(last.at + last.dur + 1)).toEqual(s.camera.home);
    // Two close clicks on the same page: no reset between them, the second move is shortened or equal.
    const near = withEvents([
      { type: 'step', do: 'click', t: 5, end: 5.2, rect: { x: 100, y: 100, w: 100, h: 40 }, point: { x: 150, y: 120 } },
      { type: 'step', do: 'click', t: 7, end: 7.2, rect: { x: 900, y: 300, w: 100, h: 40 }, point: { x: 950, y: 320 } },
    ]);
    const a = run(near);
    expect(a.follow.focuses.length).toBe(2);
    expect(a.follow.resets.length).toBe(1);
    // A nav between the same two clicks forces a reset between them.
    const navd = withEvents([
      near.events[0],
      { type: 'nav', t: 6, url: 'https://app.example.com/next' },
      near.events[1],
    ]);
    const b = run(navd);
    expect(b.follow.resets.length).toBe(2);
    expect(b.follow.resets[0].at).toBeLessThan(b.follow.focuses[1].at + b.follow.focuses[1].dur);
    for (let i = 1; i < b.s.camera.moves.length; i++) { expect(b.s.camera.moves[i].at).toBeGreaterThanOrEqual(b.s.camera.moves[i - 1].at + b.s.camera.moves[i - 1].dur - 1e-9); }
  });

  test('a move that cannot fit is dropped, not overlapped', () => {
    const crowd = withEvents([5, 5.3, 5.6, 5.9].map((t, i) => ({ type: 'step', do: 'click', t, end: t + 0.1, rect: { x: 100 + i * 200, y: 300, w: 100, h: 40 }, point: { x: 150 + i * 200, y: 320 } })));
    const { s, follow } = run(crowd);
    expect(follow.focuses.length).toBeLessThan(4);
    for (let i = 1; i < s.camera.moves.length; i++) { expect(s.camera.moves[i].at).toBeGreaterThanOrEqual(s.camera.moves[i - 1].at + s.camera.moves[i - 1].dur - 1e-9); }
  });

  test('the cursor reaches each click point at its click time, clicks then, and fades after the last event', () => {
    const { items, f, follow } = run();
    const cur = items.find((it: any) => it.kind === 'cursor');
    expect(cur.id).toBe('f.cursor');
    const clicks = CLIP.events.filter((e: any) => e.type === 'step' && e.do === 'click').map((e: any) => ({ e, te: f.sceneAt(e.t) })).filter((c: any) => c.te !== null);
    expect(cur.clicks).toEqual(clicks.map((c: any) => c.te));
    expect(clicks.length).toBe(3); // the ghost click is in the cut
    for (const { e, te } of clicks) {
      const [x, y] = f.toScene([e.point.x, e.point.y]);
      const [cx, cy] = cur.pos(te);
      expect(Math.hypot(cx - x, cy - y)).toBeLessThan(0.5);
      // It arrived with the ring (0.04 s before the click) and was already on the point.
      const [bx, by] = cur.pos(te - 0.03);
      expect(Math.hypot(bx - x, by - y)).toBeLessThan(0.5);
    }
    const lastKey = cur.end;
    expect(lastKey).toBeGreaterThan(follow.focuses[follow.focuses.length - 1].at);
    expect(run(CLIP, { cursor: false }).items.some((it: any) => it.kind === 'cursor')).toBe(false);
  });

  test('needs a footage item of the scene', () => {
    expect(() => build((b) => { b.follow({ footage: 'nope' }); })).toThrow('follow: no footage "nope" in this scene (footage items: none)');
  });
});

describe('early events and footageEnd', () => {
  test('an event closer to the start than lead + 0.25 s still gets its zoom, from time 0, arriving as soon as a move allows', () => {
    const early = withEvents([
      { type: 'step', do: 'click', t: 0.35, end: 0.5, rect: { x: 200, y: 300, w: 100, h: 40 }, point: { x: 250, y: 320 }, label: 'First' },
      { type: 'step', do: 'click', t: 4, end: 4.2, rect: { x: 700, y: 400, w: 100, h: 40 }, point: { x: 750, y: 420 }, label: 'Second' },
    ]);
    const made: any = {};
    const { s } = build((b) => {
      b.footage({ id: 'f', clip: 'clip-flow', rect: AREA, segments: 'auto', timeSkip: false });
      made.follow = b.follow({ footage: 'f' });
    }, early);
    const first = made.follow.focuses.find((x: any) => x.event.label === 'First');
    expect(first).toBeDefined();
    expect(first.at).toBe(0);
    expect(first.dur).toBeGreaterThanOrEqual(0.25 - 1e-9);
    expect(first.dur).toBeLessThanOrEqual(0.6);
    expect(s.camera.at(first.at + first.dur).z).toBeGreaterThan(1.5);
    expect(made.follow.focuses.length).toBe(2);
    const moves = s.camera.moves;
    for (let i = 1; i < moves.length; i++) { expect(moves[i].at).toBeGreaterThanOrEqual(moves[i - 1].at + moves[i - 1].dur - 1e-9); }
  });

  test('footageEnd is the scene time the footage plays, the same as the built item', () => {
    const made: any = {};
    build((b) => { made.f = b.footage({ id: 'f', clip: 'clip-flow', rect: AREA, segments: 'auto', at: 0.5 }); });
    expect(footageEnd(CLIP, { segments: 'auto' })).toBeCloseTo(made.f.end - 0.5, 9);
    expect(footageEnd(CLIP, { segments: 'auto' })).toBeCloseTo(25.6, 6);
    expect(footageEnd(CLIP)).toBe(70);
    expect(footageEnd(CLIP, { segments: [{ from: 0, to: 10 }, { from: 20, to: 40, speed: 4 }] })).toBe(15);
    expect(footageEnd(CLIP, { segments: 'auto', cut: { minWait: 5 } })).toBeCloseTo(16.4 + 10.4, 6);
    expect(footageEnd(CLIP, { segments: 'auto', cut: { hardCut: 100 } })).toBeGreaterThan(footageEnd(CLIP, { segments: 'auto' }));
    expect(() => footageEnd(CLIP, { segments: [{ from: 0, to: 99 }] })).toThrow('past the end of the clip');
  });
});

describe('backstage holds, follow windows and the browser area', () => {
  const click = (tt: number, x: number, label: string) => ({ type: 'step', do: 'click', t: tt, end: tt + 0.2, rect: { x, y: 300, w: 120, h: 40 }, point: { x: x + 60, y: 320 }, label });
  const STAGE = withEvents([
    { type: 'nav', t: 0.1, url: 'https://app.example.com/' },
    click(2, 200, 'A'),
    { type: 'wait', t: 5, end: 8, keep: false },
    { type: 'backstage', t: 5, end: 8.2, id: 'pay', what: 'Cobro' },
    click(6, 400, 'inside'),
    { type: 'proof', t: 8.5, rect: { x: 100, y: 100, w: 900, h: 60 }, label: 'Paid' },
    click(14, 600, 'Later'),
  ]);

  test('auto segments hold the frame at the start of each backstage event, then play the rest (the wait still compresses)', () => {
    const segs = auto(STAGE);
    expect(segs.map(g => [g.from, g.to, g.hold ?? null])).toEqual([[0, 5, null], [5, 5, 4.5], [5, 5.4, null], [5.4, 7.6, null], [7.6, 70, null]]);
    expect(segs[1].backstage).toEqual({ id: 'pay', what: 'Cobro', end: 8.2 });
    expect(segs[3].speed).toBeCloseTo(2.2, 6);
    expect(auto(STAGE, { backstageHold: 2 })[1].hold).toBe(2);
    expect(auto(STAGE, { backstageHold: 0 }).some(g => g.hold !== undefined)).toBe(false);
    // Without a backstage event nothing changes.
    expect(auto(CLIP).some(g => g.hold !== undefined)).toBe(false);
  });

  test('the item stands still in a hold, exposes backstages in scene time, and footageEnd counts the hold', () => {
    const made: any = {};
    build((b) => { made.f = b.footage({ id: 'f', clip: 'clip-flow', rect: AREA, segments: 'auto', at: 1 }); }, STAGE);
    const f = made.f;
    const hold = f.segmentsOut.find((g: any) => g.hold !== undefined);
    expect(hold).toMatchObject({ from: 5, to: 5, hold: 4.5, at: 6, end: 10.5 });
    expect([6, 7, 9, 10.4].map(f.clipAt)).toEqual([5, 5, 5, 5]);
    expect(f.clipAt(10.5 + 0.2)).toBeCloseTo(5.2, 6);
    expect(f.sceneAt(5)).toBe(6); // a clip time inside the hold is the hold's start
    expect(f.backstages).toHaveLength(1);
    const bs = f.backstages[0];
    expect(bs).toMatchObject({ id: 'pay', what: 'Cobro', at: 6 });
    // The window ends where clip time 8.2 plays: hold (4.5) + 0.4 + 1 + 0.6 of the rest.
    expect(bs.end).toBeCloseTo(6 + 4.5 + 0.4 + 1 + 0.6, 6);
    expect(f.end - 1).toBeCloseTo(footageEnd(STAGE, { segments: 'auto' }), 9);
    expect(footageEnd(STAGE, { segments: 'auto' })).toBeCloseTo(footageEnd(STAGE, { segments: 'auto', cut: { backstageHold: 0 } }) + 4.5, 9);
    // A hand-written hold.
    const h: any = {};
    build((b) => { h.f = b.footage({ id: 'g', clip: 'clip-flow', rect: AREA, segments: [{ from: 0, to: 3 }, { at: 3, hold: 2 }, { from: 3, to: 5 }] }); });
    expect(h.f.end).toBe(7);
    expect([2.9, 3.5, 4.9, 5.5].map(h.f.clipAt)).toEqual([2.9, 3, 3, 3.5]);
    expect(footageEnd(CLIP, { segments: [{ from: 0, to: 3 }, { at: 3, hold: 2 }] })).toBe(5);
    expect(() => footageEnd(CLIP, { segments: [{ at: 3, hold: 0 }] })).toThrow('hold must be a number of seconds above 0');
    expect(() => footageEnd(CLIP, { segments: [{ at: 99, hold: 1 }] })).toThrow('within the clip');
  });

  test('follow keeps the camera at 1x inside a backstage window, resumes after it, and hides the cursor', () => {
    const made: any = {};
    const { s } = build((b) => {
      made.f = b.footage({ id: 'f', clip: 'clip-flow', rect: AREA, segments: 'auto', timeSkip: false });
      made.follow = b.follow({ footage: 'f' });
    }, STAGE);
    const bs = made.f.backstages[0];
    const fl = made.follow;
    expect(fl.focuses.some((x: any) => x.event.label === 'inside')).toBe(false);
    for (let t = bs.at; t <= bs.end; t += 0.1) { expect(s.camera.at(t).z).toBe(1); }
    // A reset is over before the window starts.
    expect(fl.resets.some((r: any) => r.at + r.dur <= bs.at + 1e-9)).toBe(true);
    // The proof right after the window still gets its zoom, starting after the window.
    const paid = fl.focuses.find((x: any) => x.event.label === 'Paid');
    expect(paid).toBeDefined();
    expect(paid.at).toBeGreaterThanOrEqual(bs.end - 1e-9);
    expect(fl.focuses.some((x: any) => x.event.label === 'Later')).toBe(true);
    const moves = s.camera.moves;
    for (let i = 1; i < moves.length; i++) { expect(moves[i].at).toBeGreaterThanOrEqual(moves[i - 1].at + moves[i - 1].dur - 1e-9); }
    // Cursor: one before the window (gone 0.3 s fade after `until`), one starting after it.
    expect(fl.cursors.length).toBe(2);
    expect(fl.cursors[0].until).toBeLessThanOrEqual(bs.at - 0.3 + 1e-9);
    expect(fl.cursors[1].from).toBeGreaterThanOrEqual(bs.end - 1e-9);
    expect(fl.cursors.map((c: any) => c.id)).toEqual(['f.cursor', 'f.cursor-2']);
  });

  test('frame: \'browser\' sizes into the given area, centered, with the clip\'s aspect', () => {
    const big = { x: 80, y: 120, w: 1760, h: 870 };
    const { s } = build((b) => {
      b.footage({ id: 'd', clip: 'clip-flow', frame: 'browser' });
      b.footage({ id: 'a', clip: 'clip-flow', frame: 'browser', area: big });
    });
    const d0 = s.reg.get('d.browser');
    const a0 = s.reg.get('a.browser');
    const body = s.reg.get('a.browser.body');
    expect(a0.x).toBeGreaterThanOrEqual(big.x - 1);
    expect(a0.y).toBeGreaterThanOrEqual(big.y - 1);
    expect(a0.x + a0.w).toBeLessThanOrEqual(big.x + big.w + 1);
    expect(a0.y + a0.h).toBeLessThanOrEqual(big.y + big.h + 1);
    expect(a0.h).toBeGreaterThan(d0.h);
    expect(a0.x + a0.w / 2).toBeCloseTo(big.x + big.w / 2, 1);
    expect(a0.y + a0.h / 2).toBeCloseTo(big.y + big.h / 2, 1);
    expect(body.w / body.h).toBeCloseTo(1440 / 900, 2);
  });
});

describe('lead-in, URL bar, cursor targets and the badge', () => {
  const nav = (tt: number, url: string) => ({ type: 'nav', t: tt, url });
  const BLANK = withEvents([
    nav(0.05, 'https://a.io/login'),
    { type: 'step', do: 'goto', t: 0.05, end: 0.9, label: 'login' },
    nav(0.95, 'https://a.io/courses?x=1'),
    { type: 'step', do: 'click', t: 0.5, end: 0.6, rect: { x: 100, y: 100, w: 100, h: 40 }, point: { x: 150, y: 120 }, label: 'early' },
    { type: 'step', do: 'click', t: 3, end: 3.2, rect: { x: 300, y: 300, w: 100, h: 40 }, point: { x: 350, y: 320 }, label: 'Open' },
    { type: 'proof', t: 8, rect: { x: 500, y: 100, w: 300, h: 60 }, label: 'Seen' },
    { type: 'wait', t: 10, end: 12.8, keep: false },
    nav(20, 'https://a.io/pay'),
  ]);

  test('the default and auto segments start where the first page has painted (first goto end + 0.1 s)', () => {
    expect(leadIn(BLANK)).toBeCloseTo(1, 9);
    expect(leadIn(CLIP)).toBe(0);
    expect(auto(BLANK)[0].from).toBeCloseTo(1, 9);
    const made: any = {};
    build((b) => { made.p = b.footage({ id: 'p', clip: 'clip-flow', rect: AREA }); made.a = b.footage({ id: 'a', clip: 'clip-flow', rect: { ...AREA, y: 100 }, segments: 'auto', timeSkip: false }); }, BLANK);
    expect(made.p.segmentsOut[0]).toMatchObject({ from: expect.closeTo(1, 9), to: 70, at: 0 });
    expect(made.p.end).toBeCloseTo(69, 9);
    expect(footageEnd(BLANK)).toBeCloseTo(69, 9);
    expect(made.p.sceneAt(0.5)).toBeNull(); // the early click lies before the lead-in
    expect(made.p.clipAt(0)).toBeCloseTo(1, 9);
    expect(made.p.sceneAt(3)).toBeCloseTo(2, 9);
    expect(made.a.sceneAt(0.5)).toBeNull();
  });

  test('the browser URL bar takes a list of { at, url }: the first types, later ones switch at their time', () => {
    const { s, engine } = build((b) => { b.browser({ id: 'w', rect: AREA, at: 0, url: [{ at: 0, url: 'a.io/one' }, { at: 4, url: 'a.io/two' }] }); });
    const shown = (t: number) => engine.sample(t)[0].records.find((r: any) => r.id === 'w').texts.map((x: any) => x.text);
    expect(shown(2)).toEqual(['a.io/one']);
    expect(shown(3.99)).toEqual(['a.io/one']);
    expect(shown(4.5)).toEqual(['a.io/two']);
    expect(s.reg.has('w.body')).toBe(true);
    const one = build((b) => { b.browser({ id: 'w', rect: AREA, url: 'a.io/only' }); });
    expect(one.engine.sample(2)[0].records.find((r: any) => r.id === 'w').texts.map((x: any) => x.text)).toEqual(['a.io/only']);
  });

  test('footage frame: \'browser\' feeds the URL bar from the nav events: the page at the start, then each page change', () => {
    const { engine } = build((b) => { b.footage({ id: 'f', clip: 'clip-flow', frame: 'browser', segments: 'auto', timeSkip: false, at: 0.5 }); }, BLANK);
    const shown = (t: number) => engine.sample(t)[0].records.find((r: any) => r.id === 'f.browser').texts.map((x: any) => x.text);
    // The login page (nav at 0.05) is gone before the lead-in: the bar opens on the courses page, then switches to /pay.
    expect(shown(1)).toEqual(['a.io/courses']);
    expect(shown(15)).toEqual(['a.io/courses']);
    const payAt = 0.5 + (20 - 1) - 2.8 + 1 + 0; // clip 20 s minus the part of the 2.8 s wait the compression removes
    expect(shown(payAt + 1)).toEqual(['a.io/pay']);
    // An explicit url wins.
    const x = build((b) => { b.footage({ id: 'f', clip: 'clip-flow', frame: 'browser', url: 'fixed.app/x' }); }, BLANK);
    expect(x.engine.sample(5)[0].records.find((r: any) => r.id === 'f.browser').texts.map((q: any) => q.text)).toEqual(['fixed.app/x']);
  });

  test('a proof is a camera target but never a cursor target', () => {
    const made: any = {};
    const { items } = build((b) => {
      made.f = b.footage({ id: 'f', clip: 'clip-flow', rect: AREA, segments: 'auto', timeSkip: false });
      made.follow = b.follow({ footage: 'f' });
    }, BLANK);
    const fl = made.follow;
    expect(fl.focuses.some((x: any) => x.event.label === 'Seen')).toBe(true);
    const cur = items.find((it: any) => it.kind === 'cursor');
    const open = made.f.sceneAt(3);
    // The cursor ends 0.1 s after the click plus the fade; it never travels to the proof 5 s later.
    expect(fl.cursors[0].until).toBeLessThan(open + 2);
    const [px, py] = made.f.toScene([650, 130]);
    const [cx, cy] = cur.pos(made.f.sceneAt(8));
    expect(Math.hypot(cx - px, cy - py)).toBeGreaterThan(50);
    const only = withEvents([{ type: 'proof', t: 3, rect: { x: 500, y: 100, w: 300, h: 60 }, label: 'Seen' }]);
    const r = build((b) => { b.footage({ id: 'f', clip: 'clip-flow', rect: AREA }); b.follow({ footage: 'f' }); }, only);
    expect(r.items.some((it: any) => it.kind === 'cursor')).toBe(false);
  });

  test('the badge sits in the top-right corner of the footage page, opaque, readable, and tells the real wait', () => {
    const made: any = {};
    const { items, engine, log } = build((b) => { made.f = b.footage({ id: 'f', clip: 'clip-flow', rect: AREA, segments: 'auto' }); }, BLANK);
    const mark = items.find((it: any) => it.kind === 'timeskip');
    const page = made.f.page;
    expect(mark.rect.x + mark.rect.w).toBeLessThanOrEqual(page.x + page.w);
    expect(mark.rect.x + mark.rect.w).toBeGreaterThan(page.x + page.w - 40);
    expect(mark.rect.y).toBeGreaterThanOrEqual(page.y);
    expect(mark.rect.y).toBeLessThan(page.y + 40);
    expect(mark.hud).toBe(true);
    // The recorded wait was 2.8 s: the badge says +3 s (whole seconds, not the 1.99 s of the compressed middle).
    expect(mark.texts()).toEqual(['+3 s']);
    expect(made.f.skips[0].seconds).toBe(2.8);
    const at = made.f.skips[0].at;
    const rec = engine.sample(at + 0.6)[0].records.find((r: any) => r.id === mark.id);
    expect(rec.alpha).toBe(1);
    expect(rec.texts[0].px).toBeGreaterThanOrEqual(hologram.defaults.labelPx * 0.8);
    // A solid backing under the translucent panel: two rounded rects of the badge's size are drawn.
    log.length = 0;
    engine.render(at + 0.6);
    const pills = log.filter(e => e[0] === 'roundRect' && Math.abs(Number(e[3]) - mark.rect.w) < 1);
    expect(pills.length).toBeGreaterThanOrEqual(2);
  });
});

describe('footage frame: browser does not type the URL', () => {
  test('the address is fully drawn from the first frame the browser shows (never an empty bar)', () => {
    const { engine, log } = build((b) => { b.footage({ id: 'f', clip: 'clip-flow', frame: 'browser' }); });
    // The URL text is drawn whole: no typed prefix, at any time the browser has appeared.
    const urlTexts = (time: number) => {
      log.length = 0;
      engine.render(time);
      return log.filter(e => e[0] === 'fillText').map(e => String(e[1])).filter(x => x.includes('app.example'));
    };
    for (const time of [0.4, 0.6, 1]) { expect(urlTexts(time)).toEqual(['app.example.com/courses']); }
    // Plain browser pieces keep typing as before.
    const typed = build((b) => { b.browser({ id: 'w', rect: AREA, url: 'a.io/typed' }); });
    typed.log.length = 0;
    typed.engine.render(0.45);
    expect(typed.log.filter(e => e[0] === 'fillText').map(e => String(e[1])).includes('a.io/typed')).toBe(false);
  });
});
