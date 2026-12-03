/* eslint-disable ts/no-explicit-any */
import { describe, expect, test } from 'bun:test';
import demo from '../../examples/pieces/sequence.scene.js';
import posterFactory from '../../presets/poster/preset.js';
import studioFactory from '../../presets/studio/preset.js';
import { definePreset } from '../preset.js';
import { runQA } from '../qa.js';
import { hologram } from '../test-presets.ts';
import { buildScene, qaOfDemo, records, STYLES } from './harness-b.ts';
import { pieces, sequenceLayout } from './sequence.js';
import { pieces as titles } from './titles.js';

const ALL = [...STYLES, ['poster', definePreset(posterFactory)], ['studio', definePreset(studioFactory)]] as const;

const area = { x: 100, y: 100, w: 1500, h: 800 };
const actors = [{ id: 'a' }, { id: 'b' }, { id: 'c' }];

describe('sequence layout', () => {
  test('actors are evenly spaced columns, heads sit on top and rows run downward inside the area', () => {
    const L = sequenceLayout({ actors, messages: [{}, {}, {}, {}], area });
    expect(L.xs).toEqual([350, 850, 1350]);
    expect(L.heads[0].rect.y).toBe(area.y);
    expect(L.heads[0].rect.w).toBeLessThanOrEqual(300);
    expect(L.ys).toHaveLength(4);
    for (let i = 1; i < L.ys.length; i++) { expect(L.ys[i]).toBeGreaterThan(L.ys[i - 1]); }
    expect(L.ys[0]).toBeGreaterThan(L.heads[0].rect.y + L.heads[0].rect.h);
    expect(L.ys[3]).toBeLessThan(area.y + area.h);
  });
});

describe('sequence piece', () => {
  const messages = [
    { from: 'a', to: 'b', text: 'uno' },
    { from: 'b', to: 'c', text: 'dos', kind: 'async' },
    { from: 'c', to: 'b', text: 'tres', kind: 'return' },
    { from: 'b', to: 'b', text: 'auto' },
  ];
  const make = (extra: any = {}) => buildScene(s => s.sequence({ actors, messages, area, ...extra }), pieces);

  test('registers actor heads and message labels, one arrow per message', () => {
    const { engine } = make({ id: 'sq' });
    const ids = Object.keys(records(engine, 9));
    expect(ids).toEqual(expect.arrayContaining(['a', 'b', 'c', 'sq-m0', 'sq-m3', 'sq-m0-text', 'sq-life-a']));
    expect(ids.filter(i => /^sq-m\d$/.test(i))).toHaveLength(4);
  });

  test('messages draw strictly in order', () => {
    const { engine } = make({ id: 'sq', at: 0, step: 1 });
    const alphaAt = (t: number) => [0, 1, 2, 3].map(i => records(engine, t)[`sq-m${i}`].alpha);
    const a = alphaAt(2.4);
    expect(a[0]).toBeGreaterThan(0.99);
    for (let i = 1; i < 4; i++) { expect(a[i - 1]).toBeGreaterThanOrEqual(a[i]); }
    expect(alphaAt(9).every(v => v > 0.99)).toBe(true);
  });

  test('activation bars are optional and follow sync arrivals', () => {
    const without = Object.keys(records(make({ id: 'sq' }).engine, 9)).filter(i => i.includes('-act-'));
    const withBars = Object.keys(records(make({ id: 'sq', activation: true }).engine, 9)).filter(i => i.includes('-act-'));
    expect(without).toHaveLength(0);
    expect(withBars.length).toBeGreaterThanOrEqual(2);
  });

  test('unknown actors and kinds fail at build time', () => {
    expect(() => buildScene(s => s.sequence({ actors, messages: [{ from: 'a', to: 'zzz' }], area }), pieces)).toThrow('unknown actor');
    expect(() => buildScene(s => s.sequence({ actors, messages: [{ from: 'a', to: 'b', kind: 'x' }], area }), pieces)).toThrow('unknown kind');
    expect(() => buildScene(s => s.sequence({ actors: ['solo'], messages: [] }), pieces)).toThrow('two actors');
  });

  for (const [name, style] of ALL) {
    test(`demo passes the QA gate (${name})`, () => {
      const r = qaOfDemo(demo, { ...titles, ...pieces }, style);
      expect(r.errors).toEqual([]);
    });
  }

  test('a plain sequence keeps its schedule and its evenly shared rows', () => {
    let handle: any;
    buildScene((s) => { handle = s.sequence({ actors, messages, area, at: 0, step: 1 }); }, pieces);
    const L = sequenceLayout({ actors, messages, area });
    expect(handle.messages.map((m: any) => m.y)).toEqual(L.ys);
    expect(handle.messages.map((m: any) => m.at)).toEqual([0, 1, 2, 3].map(i => expect.closeTo(1.3 + i, 5)));
  });

  test('message texts sit on a plate just around them, above the lifelines; return texts are full contrast', () => {
    const { engine, log } = make({ id: 'sq' });
    const rec = records(engine, 9)['sq-m0-text'];
    const [text] = rec.texts;
    expect(rec.rect.w).toBeCloseTo(text.rect.w + 20, 3);
    log.length = 0;
    engine.render(9);
    const ink = hologram.palette.ink;
    let fill = '';
    const colors: Record<string, string> = {};
    for (const e of log as any[]) {
      if (e[0] === 'set' && e[1] === 'fillStyle' && typeof e[2] === 'string') { fill = e[2]; }
      if (e[0] === 'fillText') { colors[e[1]] = fill; }
    }
    expect(colors.tres).toBe(ink);
  });
});

describe('sequence fragments and notes', () => {
  const messages = [
    { from: 'a', to: 'b', text: 'ask' },
    { from: 'b', to: 'c', text: 'read' },
    { from: 'c', to: 'b', text: 'rows', kind: 'return' },
    { from: 'b', to: 'a', text: 'denied', kind: 'return' },
  ];
  const fragments = [
    { kind: 'alt', label: 'token valid', from: 1, to: 3, else: { from: 3, label: 'token expired' } },
    { kind: 'loop', label: 'up to 3 tries', from: 1, to: 2 },
  ];
  const notes = [{ over: 'b', after: 0, text: 'Checks the token' }];
  const tall = { x: 80, y: 236, w: 1760, h: 750 };
  const make = (extra: any = {}, style: any = hologram) => {
    let handle: any;
    const built = buildScene((s) => { handle = s.sequence({ id: 'sq', actors, messages, fragments, notes, area: tall, at: 0, step: 1, ...extra }); }, pieces, 14, style);
    return { ...built, handle };
  };
  const inside = (o: any, i: any) => i.x >= o.x && i.y >= o.y && i.x + i.w <= o.x + o.w && i.y + i.h <= o.y + o.h;

  for (const [name, style] of ALL) {
    test(`frames enclose their messages and the gate passes (${name})`, () => {
      const { engine, handle } = make({}, style);
      expect(runQA(engine, [2, 4, 6, 13], { determinism: false }).errors).toEqual([]);
      const rs = records(engine, 13);
      const [alt, loop] = handle.fragments;
      expect(inside(alt.rect, loop.rect)).toBe(true);
      for (const i of [1, 2]) { expect(inside(loop.rect, rs[`sq-m${i}-text`].rect)).toBe(true); }
      expect(inside(alt.rect, rs['sq-m3-text'].rect)).toBe(true);
      expect(inside(alt.rect, rs['sq-m0-text'].rect)).toBe(false);
      expect(rs['sq-note0'].rect.y).toBeGreaterThan(handle.messages[0].y);
      expect(rs['sq-note0'].rect.y + rs['sq-note0'].rect.h).toBeLessThan(alt.rect.y);
    });
  }

  test('labels the frames and reveals each part with its first message; a note holds the next message back', () => {
    const { engine, handle } = make();
    expect(records(engine, 13)['sq-frag0'].texts.map((x: any) => x.text)).toEqual(['alt', '[token valid]', '[token expired]']);
    expect(records(engine, 13)['sq-frag1'].texts.map((x: any) => x.text)).toEqual(['loop', '[up to 3 tries]']);
    const [m0, m1, , m3] = handle.messages;
    expect(m1.at - m0.at).toBeCloseTo(1.8, 5);
    expect(handle.notes[0].at).toBeGreaterThan(m0.at);
    expect(handle.notes[0].at).toBeLessThan(m1.at);
    expect(records(engine, m3.at - 0.4)['sq-frag0'].texts.map((x: any) => x.text)).not.toContain('[token expired]');
  });

  test('notes go above the first message, before one, or across two actors', () => {
    const { handle } = make({ fragments: [], notes: [{ over: 'a', after: -1, text: 'start' }, { over: ['c', 'a'], before: 2, text: 'across all of them' }] });
    const [top, across] = handle.notes;
    expect(top.rect.y).toBeLessThan(handle.messages[0].y);
    expect(across.rect.y).toBeGreaterThan(handle.messages[1].y);
    expect(across.rect.y).toBeLessThan(handle.messages[2].y);
    expect(across.rect.w).toBeGreaterThan(900);
  });

  test('a message to oneself on the last actor stays inside the area, in a frame too', () => {
    const five = ['a', 'b', 'c', 'd', 'e'].map(id => ({ id }));
    const own = [{ from: 'e', to: 'e', text: 'lock' }, { from: 'e', to: 'a', text: 'done', kind: 'return' }];
    for (const frames of [[], [{ kind: 'opt', label: 'once', from: 0, to: 0 }]]) {
      const { engine } = make({ actors: five, messages: own, fragments: frames, notes: [], area: { x: 80, y: 244, w: 1760, h: 636 } });
      const r = records(engine, 13)['sq-m0-text'].rect;
      expect(r.x + r.w).toBeLessThan(80 + 1760);
      expect(runQA(engine, [13], { determinism: false }).errors).toEqual([]);
    }
  });

  test('mistakes fail at build time', () => {
    const bad = (extra: any) => () => make({ fragments: [], notes: [], ...extra });
    expect(bad({ fragments: [{ kind: 'par', label: 'x', from: 0, to: 1 }] })).toThrow('unknown kind');
    expect(bad({ fragments: [{ kind: 'loop', from: 0, to: 1 }] })).toThrow('needs a label');
    expect(bad({ fragments: [{ kind: 'loop', label: 'x', from: 2, to: 9 }] })).toThrow('message numbers');
    expect(bad({ fragments: [{ kind: 'loop', label: 'x', from: 0, to: 1, else: { from: 1, label: 'y' } }] })).toThrow('only an alt');
    expect(bad({ fragments: [{ kind: 'alt', label: 'x', from: 0, to: 1, else: { from: 0, label: 'y' } }] })).toThrow('each else');
    expect(bad({ fragments: [{ kind: 'loop', label: 'x', from: 0, to: 2 }, { kind: 'loop', label: 'y', from: 1, to: 3 }] })).toThrow('cross');
    expect(bad({ fragments: [{ kind: 'alt', label: 'x', from: 0, to: 3, else: { from: 2, label: 'z' } }, { kind: 'loop', label: 'y', from: 1, to: 2 }] })).toThrow('else branch');
    expect(bad({ notes: [{ over: 'zz', after: 0, text: 'n' }] })).toThrow('unknown actor');
    expect(bad({ notes: [{ over: 'a', text: 'n' }] })).toThrow('after or before');
    expect(bad({ notes: [{ over: 'a', after: 4, text: 'n' }] })).toThrow('no message');
    expect(bad({ area: { x: 80, y: 244, w: 1760, h: 400 }, fragments })).toThrow('does not fit');
  });
});
