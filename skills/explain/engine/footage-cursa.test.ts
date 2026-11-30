/* eslint-disable ts/no-explicit-any */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, test } from 'bun:test';
import { createAssets } from './assets.js';
import { createEngine, kit } from './index.js';
import { installRoughStub, makeStubCtx } from './stub-ctx.ts';
import { hologram } from './test-presets.ts';

// The three recorded clips of the example release demo and the explicit segments its generated scene plays (narration
// holds { at, hold } sit 0.1 s before the events they delay, a backstage hold and a cut sit in ac2). Frames are not needed.
const DIR = join(import.meta.dir, 'fixtures/cursa');
const CRITERIA = JSON.parse(readFileSync(join(DIR, 'criteria.json'), 'utf8'));
const AREA = { x: 80, y: 120, w: 1760, h: 870 };

function build(c: any, followOpts: any = {}) {
  const meta = JSON.parse(readFileSync(join(DIR, `${c.id}.clip.json`), 'utf8'));
  const stub = makeStubCtx(0.55);
  installRoughStub(stub.log);
  const assets = createAssets({ clips: { [c.id]: meta } }, { fetch: async (u: string) => ({ ok: true, status: 200, blob: async () => u }), decode: async (u: string) => ({ u }) });
  const made: any = {};
  const items: any[] = [];
  createEngine({ canvas: stub.canvas, style: hologram, spec: { title: 't', scenes: [kit.scene({ name: 'a', dur: c.dur, build: (s: any) => {
    made.f = s.footage({ id: 'cam', clip: c.id, frame: 'browser', segments: c.segments, timeSkip: true, at: c.at, area: AREA });
    made.follow = s.follow({ footage: 'cam', zoom: 1.4, ...followOpts });
    made.s = s;
    items.push(...s.items);
  } })] }, assets } as any);
  return { meta, ...made, cursors: items.filter(i => i.kind === 'cursor') };
}

describe('cursor, click ring and footage coincide at every action (real clips, generated segments)', () => {
  for (const c of CRITERIA) {
    test(`${c.id}: at each click, fill and select the cursor is on the point, arrived and moving toward it, and the footage shows the event moment`, () => {
      const { meta, f, cursors, follow } = build(c);
      const cursorAt = (t: number) => {
        // The cursor piece shown at t: the one whose stretch covers it.
        const info = follow.cursors.find((k: any) => t >= k.from - 1e-9 && t <= k.until + 1e-9) ?? follow.cursors[0];
        return cursors.find((q: any) => q.id === info.id).pos(t);
      };
      let checked = 0;
      let prev: [number, number] | null = null;
      for (const e of meta.events) {
        if (e.type !== 'step' || !['click', 'fill', 'select'].includes(e.do)) { continue; }
        const te = f.sceneAt(e.t);
        if (te === null) { continue; }
        const target = f.toScene([e.point.x, e.point.y]);
        const d = (t: number) => { const [x, y] = cursorAt(t); return Math.hypot(x - target[0], y - target[1]); };
        // The footage shows the event's own moment (within a frame) when the ring plays.
        expect(Math.abs(f.clipAt(te) - e.t)).toBeLessThanOrEqual(1 / 30);
        expect(d(te)).toBeLessThan(3);
        expect(d(te - 0.04)).toBeLessThan(3); // arrived with the ring, not 0.15 s after it
        const far = prev ? Math.hypot(prev[0] - target[0], prev[1] - target[1]) > 5 : true;
        if (far) {
          expect(d(te - 0.4)).toBeGreaterThan(d(te - 0.2)); // moving toward the point, not parked elsewhere
          expect(d(te - 0.2)).toBeGreaterThan(d(te - 0.04));
        }
        if (e.do === 'click') { expect(cursors.some((q: any) => q.clicks.some((k: number) => Math.abs(k - te) < 1e-9))).toBe(true); }
        prev = target as [number, number];
        checked++;
      }
      // ac3 only has a proof: nothing for the cursor to do.
      expect(checked > 0 || c.id === 'ac3').toBe(true);
    });
  }

  test('every click ring time is the scene time of its event and the footage there is its clip moment, holds included', () => {
    for (const c of CRITERIA) {
      const { meta, f, cursors } = build(c);
      const rings = cursors.flatMap((q: any) => q.clicks);
      const clicks = meta.events.filter((e: any) => e.type === 'step' && e.do === 'click').map((e: any) => ({ e, te: f.sceneAt(e.t) })).filter((x: any) => x.te !== null);
      expect(rings.length).toBe(clicks.length);
      for (const { e, te } of clicks) {
        expect(rings.some((r: number) => Math.abs(r - te) < 1e-9)).toBe(true);
        expect(Math.abs(f.clipAt(te) - e.t)).toBeLessThanOrEqual(1 / 30);
      }
    }
  });
});

describe('proof hold', () => {
  test('the camera stays on a proof for holdProof seconds after the proof (default 2 s), then resets', () => {
    const ac3 = CRITERIA.find((c: any) => c.id === 'ac3');
    const { f, follow, s } = build(ac3);
    const proof = follow.focuses.find((x: any) => x.event.type === 'proof');
    expect(proof).toBeDefined();
    const te = f.sceneAt(proof.event.t);
    expect(s.camera.at(te + 1.9).z).toBeGreaterThan(1.05);
    const reset = follow.resets.find((r: any) => r.at >= proof.at + proof.dur);
    expect(reset.at).toBeGreaterThanOrEqual(te + 2.0 - 1e-9);
    const short = build(ac3, { holdProof: 0.5 });
    const p2 = short.follow.focuses.find((x: any) => x.event.type === 'proof');
    const r2 = short.follow.resets.find((r: any) => r.at >= p2.at + p2.dur);
    expect(r2.at).toBeLessThan(te + 1.5);
  });
});

describe('camera moves between events on the same page, and holds on the last proof when asked', () => {
  /** A clip with two clicks on one page (no nav between them) a long time apart, optionally with a nav in the middle, then a proof. */
  function twoClicks(nav: boolean, finalReset?: boolean) {
    const base = JSON.parse(readFileSync(join(DIR, 'ac1.clip.json'), 'utf8'));
    const click = (t: number, x: number) => ({ type: 'step', do: 'click', t, end: t + 0.1, rect: { x, y: 300, w: 120, h: 40 }, point: { x: x + 60, y: 320 } });
    const events = [click(1, 200), ...(nav ? [{ type: 'nav', t: 5, url: 'b.html' }] : []), click(9, 900), { type: 'proof', t: 12, rect: { x: 500, y: 400, w: 300, h: 60 }, label: 'p' }];
    const meta = { ...base, clip: 'x', duration: 14, events };
    const stub = makeStubCtx(0.55);
    installRoughStub(stub.log);
    const assets = createAssets({ clips: { x: meta } }, { fetch: async (u: string) => ({ ok: true, status: 200, blob: async () => u }), decode: async (u: string) => ({ u }) });
    const made: any = {};
    createEngine({ canvas: stub.canvas, style: hologram, spec: { title: 't', scenes: [kit.scene({ name: 'a', dur: 18, build: (s: any) => {
      made.f = s.footage({ id: 'cam', clip: 'x', frame: 'browser', segments: [{ from: 0, to: 14 }], at: 0, area: AREA });
      made.follow = s.follow({ footage: 'cam', zoom: 1.4, ...(finalReset === undefined ? {} : { finalReset }) });
      made.s = s;
    } })] }, assets } as any);
    return made;
  }

  test('on the same page the camera goes from one focus to the next without a trip to 1x, however long the gap', () => {
    const { follow, f } = twoClicks(false);
    expect(follow.focuses.map((x: any) => x.event.type)).toEqual(['step', 'step', 'proof']);
    const between = follow.resets.filter((r: any) => r.at > f.sceneAt(1) && r.at < f.sceneAt(9));
    expect(between).toEqual([]);
    // Only the one after the last event (the final reset) is left.
    expect(follow.resets).toHaveLength(1);
    expect(follow.resets[0].at).toBeGreaterThan(f.sceneAt(12));
  });

  test('a page change between two events still resets the camera', () => {
    const { follow, f } = twoClicks(true);
    const between = follow.resets.filter((r: any) => r.at > f.sceneAt(1) && r.at < f.sceneAt(9));
    expect(between).toHaveLength(1);
  });

  test('finalReset: false keeps the camera on the last proof (no reset after it)', () => {
    const held = twoClicks(false, false);
    expect(held.follow.resets).toEqual([]);
    const te = held.f.sceneAt(12);
    expect(held.s.camera.at(te + 10).z).toBeGreaterThan(1.05);
    const normal = twoClicks(false);
    expect(normal.s.camera.at(te + 10).z).toBeCloseTo(1, 5);
  });
});
