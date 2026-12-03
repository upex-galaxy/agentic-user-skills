/* eslint-disable ts/no-explicit-any */
import { describe, expect, test } from 'bun:test';
import demo from '../../examples/pieces/erd.scene.js';
import { runQA } from '../qa.js';
import { pieces } from './erd.js';
import { buildScene, qaOfDemo, records, STYLES } from './harness-b.ts';
import { segmentHits, segmentsOf } from './route.js';
import { pieces as titles } from './titles.js';

const field = (name: string, extra: any = {}) => ({ name, type: 'uuid', ...extra });
const entities = [
  { id: 'users', fields: [field('id', { key: 'pk' }), field('phone', { status: 'new' })] },
  { id: 'orders', status: 'changed', fields: [field('id', { key: 'pk' }), field('user_id', { key: 'fk' }), field('legacy', { status: 'removed' })] },
  { id: 'items', fields: ['id', 'order_id'] },
  { id: 'coupons', status: 'new', fields: ['id'] },
  { id: 'audit', fields: ['id'] },
];
const relations = [
  { from: 'users', to: 'orders', cardinality: '1:N', label: 'places' },
  { from: 'orders', to: 'items', cardinality: '1:N', label: 'holds' },
  { from: 'orders', to: 'coupons', cardinality: 'N:M', label: 'applies', status: 'new' },
  { from: 'users', to: 'audit', cardinality: '1:1' },
  { from: 'users', to: 'users', cardinality: '1:N', label: 'invites' },
];

function make(opts: any = {}, style?: any, spec: any = {}) {
  let handle: any;
  const built = buildScene((s: any) => {
    if (spec.lang) { s.lang = spec.lang; }
    handle = s.erd({ id: 'db', entities, relations, ...opts });
  }, pieces, 14, style);
  return { ...built, handle };
}

const hit = (p: any, q: any) => p.x < q.x + q.w && q.x < p.x + p.w && p.y < q.y + q.h && q.y < p.y + p.h;

describe('erd', () => {
  for (const [name, style] of STYLES) {
    test(`lays out without coordinates: boxes apart, lines outside them, labels clear (${name})`, () => {
      const { engine, handle } = make({}, style);
      const boxes = Object.entries(handle.entities);
      boxes.forEach(([, a], i) => {
        for (const [, b] of boxes.slice(i + 1)) { expect(hit(a, b)).toBe(false); }
      });
      for (const pts of handle.routes) {
        for (const seg of segmentsOf(pts)) {
          for (const [, r] of boxes) { expect(segmentHits(seg, r)).toBe(false); }
        }
      }
      const recs = Object.values(records(engine, 13));
      for (const label of recs.filter((r: any) => /db-rel-\d+-label$/.test(r.id))) {
        for (const [, r] of boxes) { expect(hit((label).rect, r)).toBe(false); }
      }
      expect(runQA(engine, [3, 6, 9, 13], { determinism: false }).errors).toEqual([]);
    });
  }

  test('registers entities, fields and relation labels for QA and other pieces', () => {
    const { engine } = make();
    const rs = records(engine, 13);
    expect(Object.keys(rs)).toEqual(expect.arrayContaining(['users', 'orders', 'coupons', 'db-rel-0', 'db-rel-4', 'db-rel-0-label']));
    expect(Object.keys(rs)).not.toContain('db-rel-3-label');
    expect(rs.orders.parts.map((p: any) => p.id)).toEqual(['id', 'user_id', 'legacy']);
    expect(rs.users.texts.map((t: any) => t.text)).toEqual(expect.arrayContaining(['users', 'PK', 'id', 'uuid', 'phone', 'NEW']));
  });

  test('changes are written as words, in the language of the video or as given', () => {
    const words = (m: any) => m.engine.texts().map((t: any) => t.text);
    expect(words(make())).toEqual(expect.arrayContaining(['NEW', 'CHANGED', 'REMOVED', 'NEW · applies']));
    expect(words(make({ lang: 'es' }))).toEqual(expect.arrayContaining(['NUEVO', 'CAMBIA', 'ELIMINADO']));
    expect(words(make({ labels: { new: 'ADDED' } }))).toEqual(expect.arrayContaining(['ADDED', 'ADDED · applies']));
  });

  test('entities appear first, then relations', () => {
    const { engine } = make({ at: 0, step: 0.5 });
    const early = records(engine, 0.4);
    expect(early.users.alpha).toBeGreaterThan(0.5);
    expect(early.audit.alpha).toBe(0);
    expect(early['db-rel-0'].alpha).toBe(0);
    expect(records(engine, 13)['db-rel-4'].alpha).toBeGreaterThan(0.99);
  });

  test('highlights take an entity, a field or a relation', () => {
    const { handle } = make({ highlights: [{ target: 'orders', at: 8 }, { target: 'users.phone', at: 9 }, { target: 1, at: 11 }] });
    expect(handle.end).toBeGreaterThanOrEqual(11.4);
    expect(() => make({ highlights: [{ target: 'users.nope' }] })).toThrow('unknown target');
  });

  test('mistakes fail at build time', () => {
    const build = (opts: any) => () => buildScene((s: any) => { s.erd(opts); }, pieces);
    expect(build({ entities: [] })).toThrow('needs entities');
    expect(build({ entities: [{ id: 'a' }, { id: 'a' }] })).toThrow('twice');
    expect(build({ entities: [{ id: 'a' }], relations: [{ from: 'a', to: 'zz' }] })).toThrow('unknown entity');
    expect(build({ entities: [{ id: 'a' }], relations: [{ from: 'a', to: 'a', cardinality: '2:3' }] })).toThrow('unknown cardinality');
    expect(build({ entities: [{ id: 'a', status: 'old' }] })).toThrow('unknown status');
    expect(build({ entities: [{ id: 'a', fields: [{ name: 'x', key: 'uk' }] }] })).toThrow('unknown key');
  });

  test('more than eight entities is refused at once, eight still lay out', () => {
    const many = (n: number) => Array.from({ length: n }, (_, i) => ({ id: `t${i}`, fields: ['id'] }));
    const chain = (n: number) => Array.from({ length: n - 1 }, (_, i) => ({ from: `t${i}`, to: `t${i + 1}` }));
    expect(() => buildScene((s: any) => { s.erd({ entities: many(9) }); }, pieces)).toThrow('split the diagram');
    expect(() => buildScene((s: any) => { s.erd({ entities: many(24) }); }, pieces)).toThrow('split the diagram');
    expect(() => buildScene((s: any) => { s.erd({ entities: many(8), relations: chain(8) }); }, pieces)).not.toThrow();
  });

  test('names inherited from Object are refused in words', () => {
    const build = (opts: any) => () => buildScene((s: any) => { s.erd(opts); }, pieces);
    const one = [{ id: 'a', fields: ['id'] }];
    expect(build({ entities: [{ id: '__proto__' }] })).toThrow('reserved word');
    expect(build({ entities: one, relations: [{ from: 'a', to: 'a', cardinality: 'constructor' }] })).toThrow('unknown cardinality');
    expect(build({ entities: [{ id: 'a', fields: [{ name: 'x', key: 'constructor' }] }] })).toThrow('unknown key');
    for (const target of ['toString', 'constructor', '__proto__']) { expect(build({ entities: one, highlights: [{ target }] })).toThrow('unknown target'); }
    expect(build({ entities: [{ id: 'constructor', fields: ['id'] }], highlights: [{ target: 'constructor' }] })).not.toThrow();
  });

  test('a model too tall for the frame is reported, never silently shrunk', () => {
    const tall = [0, 1, 2, 3, 4, 5].map(i => ({ id: `t${i}`, fields: Array.from({ length: 40 }, (_, k) => `column_${k}`) }));
    const { engine } = buildScene((s: any) => { s.erd({ entities: tall }); }, pieces);
    const types = runQA(engine, [9], { determinism: false }).errors.map((e: any) => e.type);
    expect(types).toContain('text-overflow');
  });

  for (const [name, style] of STYLES) {
    test(`demo passes the QA gate (${name})`, () => {
      expect(qaOfDemo(demo, { ...titles, ...pieces }, style).errors).toEqual([]);
    });
  }
});
