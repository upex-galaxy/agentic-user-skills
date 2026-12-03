/* eslint-disable ts/no-explicit-any */
import { describe, expect, test } from 'bun:test';
import demo from '../../examples/pieces/archdiff.scene.js';
import { runQA } from '../qa.js';
import { pieces } from './archdiff.js';
import { buildScene, qaOfDemo, records, STYLES } from './harness-b.ts';
import { segmentHits, segmentsOf } from './route.js';
import { pieces as titles } from './titles.js';

const zones = [
  { id: 'cli', title: 'Clients', nodes: ['web', 'mobile'] },
  { id: 'srv', title: 'Services', nodes: [{ id: 'api', text: 'Payments', status: 'changed', was: 'Monolith' }, 'auth', { id: 'jobs', status: 'removed' }] },
  { id: 'ev', title: 'Events', nodes: [{ id: 'bus', status: 'new' }, { id: 'worker', status: 'new' }] },
];
const links: any[] = [
  ['web', 'api', 'HTTPS'],
  ['mobile', 'auth', 'token'],
  { from: 'api', to: 'auth', label: 'gRPC', was: 'REST', status: 'changed' },
  ['api', 'bus', 'publishes'],
  ['bus', 'worker'],
  ['jobs', 'auth', 'checks'],
  ['web', 'worker', 'status'],
];

function make(opts: any = {}, style?: any) {
  let handle: any;
  const built = buildScene((s: any) => { handle = s.archDiff({ id: 'd', zones, links, switchAt: 6, ...opts }); }, pieces, 14, style);
  return { ...built, handle };
}

const grown = (r: any, d: number) => ({ x: r.x - d, y: r.y - d, w: r.w + d * 2, h: r.h + d * 2 });

describe('archDiff', () => {
  for (const [name, style] of STYLES) {
    for (const layout of ['layers', 'columns']) {
      test(`no link runs through a node or along a node or zone border (${layout}, ${name})`, () => {
        const { engine, handle } = make({ layout }, style);
        const all = links.map(l => (Array.isArray(l) ? { from: l[0], to: l[1] } : l));
        handle.routes.forEach((pts: any, i: number) => {
          for (const seg of segmentsOf(pts)) {
            for (const [id, r] of Object.entries(handle.nodes)) {
              expect(segmentHits(seg, id === all[i].from || id === all[i].to ? r : grown(r, 10))).toBe(false);
            }
            for (const z of Object.values(handle.zones as Record<string, any>)) {
              const borders = seg.horiz ? [[z.y, z.x, z.x + z.w], [z.y + z.h, z.x, z.x + z.w]] : [[z.x, z.y, z.y + z.h], [z.x + z.w, z.y, z.y + z.h]];
              for (const [c, a, b] of borders) { expect(Math.abs(seg.c - c) < 8 && Math.min(seg.b, b) - Math.max(seg.a, a) > 1).toBe(false); }
            }
          }
        });
        expect(runQA(engine, [3, 5.9, 6.4, 7, 10, 13], { determinism: false }).errors).toEqual([]);
      });
    }
  }

  test('both states share one layout: what stays never moves', () => {
    const { engine } = make();
    const [before, after] = [records(engine, 5.5), records(engine, 13)];
    for (const id of ['web', 'mobile', 'api', 'auth', 'jobs', 'cli', 'srv', 'd-link-0']) { expect(after[id].rect).toEqual(before[id].rect); }
  });

  test('new parts are absent before the switch, removed parts stay as ghosts after it', () => {
    const { engine } = make();
    const [before, after] = [records(engine, 5.5), records(engine, 13)];
    for (const id of ['bus', 'worker', 'ev', 'd-link-3', 'd-link-4', 'd-link-3-label']) {
      expect(before[id].alpha).toBe(0);
      expect(after[id].alpha).toBeGreaterThan(0.9);
    }
    expect(after.jobs.alpha).toBeGreaterThan(0.9);
  });

  test('every change is written: node tags, link tags, the old text before and the indicator', () => {
    const { engine } = make();
    const said = (t: number, id: string) => records(engine, t)[id].texts.map((x: any) => x.text);
    expect(said(5.5, 'api')).toEqual(['Monolith']);
    expect(said(13, 'api')).toEqual(['Payments', 'CHANGED']);
    expect(said(5.5, 'jobs')).toEqual(['jobs']);
    expect(said(13, 'jobs')).toEqual(['jobs', 'REMOVED']);
    expect(said(13, 'bus')).toEqual(['bus', 'NEW']);
    expect(said(5.5, 'd-link-2-label')).toEqual(['REST']);
    expect(said(13, 'd-link-2-label')).toEqual(['CHANGED · gRPC']);
    expect(said(13, 'd-link-5-label')).toEqual(['REMOVED · checks']);
    expect(said(13, 'd-link-4-label')).toEqual(['NEW']);
    expect(said(13, 'd-phase')).toEqual(['Before', 'After']);
  });

  test('tag words follow the language and can be set', () => {
    const words = (opts: any) => make(opts).engine.texts().map((t: any) => t.text);
    expect(words({ lang: 'es' })).toEqual(expect.arrayContaining(['Antes', 'Después', 'NUEVO', 'CAMBIA', 'ELIMINADO']));
    expect(words({ labels: { before: 'Today', after: 'Next' } })).toEqual(expect.arrayContaining(['Today', 'Next']));
  });

  test('the switch time is exposed and defaults to after the before state', () => {
    expect(make().handle.marks.switch).toBe(6);
    const { handle } = make({ switchAt: undefined });
    expect(handle.switchAt).toBeGreaterThan(handle.marks.before);
    expect(handle.end).toBeGreaterThan(handle.switchAt);
  });

  test('mistakes fail at build time', () => {
    const build = (opts: any) => () => buildScene((s: any) => { s.archDiff(opts); }, pieces);
    const z = [{ id: 'z', nodes: ['a', { id: 'n', status: 'new' }, { id: 'r', status: 'removed' }] }];
    expect(build({ zones: [] })).toThrow('needs zones');
    expect(build({ zones: z, links: [['a', 'nope']] })).toThrow('unknown node');
    expect(build({ zones: z, links: [['n', 'r']] })).toThrow('neither state');
    expect(build({ zones: z, links: [{ from: 'a', to: 'n', status: 'removed' }] })).toThrow('touches a new node');
    expect(build({ zones: [{ id: 'z', nodes: [{ id: 'a', status: 'gone' }] }] })).toThrow('unknown status');
    expect(build({ zones: [{ id: 'z', nodes: [{ id: 'a', was: 'b' }] }] })).toThrow('needs status "changed"');
    expect(build({ zones: z, layout: 'ring' })).toThrow('unknown layout');
  });

  for (const [name, style] of STYLES) {
    test(`demo passes the QA gate (${name})`, () => {
      expect(qaOfDemo(demo, { ...titles, ...pieces }, style).errors).toEqual([]);
    });
  }
});
