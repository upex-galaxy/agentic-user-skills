/* eslint-disable ts/no-explicit-any */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, test } from 'bun:test';
import { callout, chip, edge, esc, fitWidth, group, icon, label, node, scene, textWidth } from './base.js';
import { contain, links, nodes } from './compose.js';
import { layeredDagre } from './dagre.js';
import { layered } from './layered.js';
import { createRegistry } from './layout.js';

const overlap = (a: any, b: any) => !(a.x + a.w <= b.x || b.x + b.w <= a.x || a.y + a.h <= b.y || b.y + b.h <= a.y);
const noOverlaps = (rects: Record<string, any>) => {
  const list = Object.values(rects);
  for (let i = 0; i < list.length; i++) { for (let j = i + 1; j < list.length; j++) { expect(overlap(list[i], list[j])).toBe(false); } }
};

describe('layered', () => {
  const edges = [['a', 'b'], ['a', 'c'], ['b', 'd'], ['c', 'd']];

  test('ranks by longest path, left to right', () => {
    const L = layered(['a', 'b', 'c', 'd'], edges, { w: 80, h: 40, x: 0, y: 0 });
    expect(L.ranks).toEqual([['a'], ['b', 'c'], ['d']]);
    expect(L.rects.a.x).toBeLessThan(L.rects.b.x);
    expect(L.rects.b.x).toBeLessThan(L.rects.d.x);
    expect(L.rects.b.x).toBe(L.rects.c.x);
    expect(L.edges).toEqual(edges);
    noOverlaps(L.rects);
  });

  test('down puts ranks in rows and keeps the same rank membership', () => {
    const L = layered(['a', 'b', 'c', 'd'], edges, { dir: 'down', w: 80, h: 40, x: 0, y: 0 });
    expect(L.rects.a.y).toBeLessThan(L.rects.b.y);
    expect(L.rects.b.y).toBe(L.rects.c.y);
    noOverlaps(L.rects);
  });

  test('centers a rank on the widest one', () => {
    const L = layered(['a', 'b', 'c'], [['a', 'b'], ['a', 'c']], { dir: 'down', w: 100, h: 40, x: 0, y: 0 });
    const mid = (id: string) => L.rects[id].x + L.rects[id].w / 2;
    expect(mid('a')).toBeCloseTo((mid('b') + mid('c')) / 2, 6);
  });

  test('maxW flips a wide left-to-right layout to top-to-bottom', () => {
    const ids = ['a', 'b', 'c', 'd'];
    const chain = [['a', 'b'], ['b', 'c'], ['c', 'd']];
    const wide = layered(ids, chain, { w: 100, h: 40, gapRank: 60 });
    expect(wide.dir).toBe('right');
    expect(wide.bounds.w).toBeGreaterThan(336);
    const narrow = layered(ids, chain, { w: 100, h: 40, gapRank: 60, maxW: 336 });
    expect(narrow.dir).toBe('down');
    expect(narrow.bounds.w).toBeLessThanOrEqual(336);
  });

  test('a cycle does not hang and every node gets a place', () => {
    const L = layered(['a', 'b', 'c'], [['a', 'b'], ['b', 'c'], ['c', 'a']], { w: 80, h: 40, x: 0, y: 0 });
    expect(Object.keys(L.rects).sort()).toEqual(['a', 'b', 'c']);
    noOverlaps(L.rects);
  });

  test('an unknown node in an edge throws', () => {
    expect(() => layered(['a'], [['a', 'zzz']])).toThrow('unknown node');
  });

  test('is deterministic', () => {
    const run = () => JSON.stringify(layered(['a', 'b', 'c', 'd'], edges, { x: 0, y: 0 }).rects);
    expect(run()).toBe(run());
  });
});

describe('layeredDagre', () => {
  const ids = Array.from({ length: 14 }, (_, i) => `n${i}`);
  const edges = ids.slice(1).map((id, i) => [ids[Math.floor(i / 2)], id]).concat([['n13', 'n3'], ['n9', 'n2']]);

  test('lays out a 14 node graph without overlaps and returns a route per edge', () => {
    const L = layeredDagre(ids, edges, { w: 90, h: 40, x: 0, y: 0 });
    expect(Object.keys(L.rects)).toHaveLength(14);
    noOverlaps(L.rects);
    expect(Object.keys(L.points)).toHaveLength(edges.length);
    for (const key of Object.keys(L.points)) { expect(L.points[key].length).toBeGreaterThanOrEqual(2); }
    expect(L.bounds.x).toBe(0);
    expect(L.bounds.y).toBe(0);
  });

  test('edge routes start and end on the borders of their nodes', () => {
    const L = layeredDagre(['a', 'b'], [['a', 'b']], { w: 100, h: 40, x: 0, y: 0 });
    const [first, ...rest] = L.points['a>b'] as number[][];
    const last = rest.at(-1)!;
    expect(first[0]).toBeCloseTo(L.rects.a.x + L.rects.a.w, 0);
    expect(last[0]).toBeCloseTo(L.rects.b.x, 0);
  });

  test('down rankdir stacks ranks; unknown edge nodes throw', () => {
    const L = layeredDagre(['a', 'b'], [['a', 'b']], { dir: 'down', w: 100, h: 40, x: 0, y: 0 });
    expect(L.rects.a.y).toBeLessThan(L.rects.b.y);
    expect(() => layeredDagre(['a'], [['a', 'q']])).toThrow('unknown node');
  });
});

describe('base components', () => {
  test('esc and textWidth', () => {
    expect(esc('a<b & "c"')).toBe('a&lt;b &amp; &quot;c&quot;');
    expect(textWidth('abcd', 10)).toBeCloseTo(22, 5);
    expect(fitWidth(['ab', 'abcdef'], 10)).toBe(Math.ceil(textWidth('abcdef') + 10));
  });

  test('scene wraps in a viewBox with padding and a label', () => {
    const s = scene('A "quoted" label', { x: 10, y: 20, w: 100, h: 50 }, '<g/>', 10);
    expect(s).toContain('viewBox="0 10 120 70"');
    expect(s).toContain('aria-label="A &quot;quoted&quot; label"');
    expect(s).toContain('role="group"');
  });

  test('node draws a rect and centered text, escaping the text', () => {
    const n = node({ x: 0, y: 0, w: 100, h: 60 }, { text: 'A<B', step: 2, anim: 'pop' });
    expect(n).toContain('data-step="2"');
    expect(n).toContain('data-anim="pop"');
    expect(n).toContain('A&lt;B');
    expect(n).toContain('<rect x="0" y="0" width="100" height="60"');
    expect(n).toContain('x="50"');
  });

  test('node with an icon and a sub line keeps everything inside its rect', () => {
    const n = node({ x: 0, y: 0, w: 100, h: 90 }, { text: 'Queue', sub: 'waiting', icon: 'queue' });
    expect(n).toContain('href="#i-queue"');
    const ys = [...n.matchAll(/<text[^>]*\sy="([\d.]+)"/g)].map(m => Number(m[1]));
    for (const y of ys) { expect(y).toBeGreaterThan(0); expect(y).toBeLessThan(90); }
  });

  test('edge draws a path with an arrowhead, and options map to engine attributes', () => {
    const e = edge([[0, 0], [100, 0]], { cls: 'ln-acc', draw: true, id: 'wire', step: 1 });
    expect(e).toContain('id="wire"');
    expect(e).toContain('data-draw');
    expect(e).toContain('data-step="1"');
    expect(e).toContain('class="fill-acc"');
    expect(edge([[0, 0], [100, 0]], { arrow: false })).not.toContain('z"');
  });

  test('edge rounds corners with a quadratic curve', () => {
    expect(edge([[0, 0], [50, 0], [50, 50]], { round: 10 })).toContain('Q50 0');
  });

  test('group, label, icon, callout and chip emit valid attributes', () => {
    expect(group(['<a/>', '<b/>'], { step: 1, aria: 'Pair' })).toBe('<g data-step="1" aria-label="Pair"><a/><b/></g>');
    expect(label(5, 10, ['one', 'two'], { lh: 18, cls: 's' })).toContain('y="28"');
    expect(icon('queue', 1, 2, 24, 'acc')).toBe('<use href="#i-queue" x="1" y="2" width="24" height="24" color="var(--acc)"/>');
    expect(callout({ x: 0, y: 0, w: 100, h: 40 }, 'Hi', { tail: [50, 60] })).toContain('M42 40L50 60L58 40z');
    expect(callout({ x: 0, y: 50, w: 100, h: 40 }, 'Hi', { tail: [50, 20] })).toContain('M42 50L50 20L58 50z');
    expect(chip(100, 20, 'ok')).toContain('<rect x="');
  });
});

describe('compose', () => {
  test('nodes draws one node per spec entry and rejects unknown ids', () => {
    const L = layered(['a', 'b'], [['a', 'b']], { x: 0, y: 0 });
    const out = nodes(L, { a: 'Alpha', b: { text: 'Beta', icon: 'cloud' } });
    expect(out).toContain('Alpha');
    expect(out).toContain('#i-cloud');
    expect(() => nodes(L, { zzz: 'x' })).toThrow('Unknown node "zzz"');
  });

  test('links draws one edge per layout edge, with per-edge options', () => {
    const L = layered(['a', 'b', 'c'], [['a', 'b'], ['b', 'c']], { x: 0, y: 0 });
    const out = links(L, { each: (_: string[], i: number) => ({ step: i + 1 }) });
    expect(out.match(/<path[^>]*d="M/g)).toHaveLength(4); // two lines and two arrowheads
    expect(out).toContain('data-step="2"');
  });

  test('links uses the routes dagre returned', () => {
    const L = layeredDagre(['a', 'b'], [['a', 'b']], { x: 0, y: 0 });
    const [[x0, y0]] = L.points['a>b'];
    expect(links(L)).toContain(`M${x0} ${y0}`);
  });

  test('edge endpoints from links stay outside the node rects', () => {
    const L = layered(['a', 'b'], [['a', 'b']], { x: 0, y: 0, w: 100, h: 40 });
    const reg = createRegistry();
    reg.addAll(L.rects);
    const d = /d="M([\d.]+) [\d.]+/.exec(links(L, { route: 'straight' }))!;
    const x = Number(d[1]);
    expect(x).toBeGreaterThanOrEqual(L.rects.a.x + L.rects.a.w);
  });
});

describe('contain', () => {
  test('draws a labelled boundary around the named rects, padded, and rejects unknown ids', () => {
    const L = layered(['a', 'b', 'c'], [['a', 'b'], ['b', 'c']], { w: 80, h: 40, x: 0, y: 0 });
    const svg = contain(L, ['b', 'c'], { label: 'Private zone', pad: 10 });
    expect(svg).toContain('Private zone');
    expect(svg).toContain('class="soft dash"');
    const x = Number(/<rect x="([-\d.]+)"/.exec(svg)![1]);
    expect(x).toBe(L.rects.b.x - 10);
    expect(() => contain(L, ['zzz'])).toThrow('Unknown node "zzz"');
  });
});

describe('kit icons', () => {
  const sheet = readFileSync(join(import.meta.dir, '..', 'symbols-kit.svg'), 'utf8');
  const base = readFileSync(join(import.meta.dir, '..', 'symbols.svg'), 'utf8');

  test('26 stroked symbols, none repeating a base id, each well formed', () => {
    const ids = [...sheet.matchAll(/id="i-([a-z-]+)"/g)].map(m => m[1]);
    expect(ids).toHaveLength(26);
    expect(new Set(ids).size).toBe(26);
    for (const id of ids) { expect(base).not.toContain(`id="i-${id}"`); }
    expect(sheet.match(/<symbol /g)).toHaveLength(sheet.match(/<\/symbol>/g)!.length);
  });
});
