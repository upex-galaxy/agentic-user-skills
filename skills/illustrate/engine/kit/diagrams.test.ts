/* eslint-disable ts/no-explicit-any */
import { describe, expect, test } from 'bun:test';
import { overlapWarnings } from '../../cli/page.ts';
import { textWidth } from './base.js';
import { layeredDagre } from './dagre.js';
import { compare, flow, map, NARROW_W, sequence, steps, timeline } from './diagrams.js';

const box = (svg: string) => (/viewBox="([^"]*)"/.exec(svg)![1].split(' ').map(Number));
const maxStep = (svg: string) => Math.max(0, ...[...svg.matchAll(/data-step="(\d+)"/g)].map(m => Number(m[1])));

/** Every text sits inside the viewBox (estimate by character count, like the build's overlap check). */
function clipped(svg: string): string[] {
  const [vx, vy, vw, vh] = box(svg);
  const out: string[] = [];
  for (const m of svg.matchAll(/<text x="([-\d.]+)" y="([-\d.]+)"(?: class="([^"]*)")?>([^<]*)<\/text>/g)) {
    const [x, y] = [Number(m[1]), Number(m[2])];
    const cls = (m[3] ?? '').split(' ');
    const size = cls.includes('big') ? 32 : 15;
    const w = textWidth(m[4].replace(/&[a-z]+;/g, '_'), size);
    const left = cls.includes('start') ? x : cls.includes('end') ? x - w : x - w / 2;
    if (left < vx - 1 || left + w > vx + vw + 1 || y - size < vy - 1 || y > vy + vh + 1) { out.push(m[4]); }
  }
  return out;
}

const cases: Array<[string, any]> = [
  ['flow chain', flow({ label: 'L', nodes: ['browser', 'gateway', 'orders', 'store'] })],
  ['flow branch', flow({ label: 'L', nodes: ['orders', 'store', 'queue', 'mail'], edges: [['orders', 'store'], ['orders', 'queue'], ['queue', 'mail']] })],
  ['flow dagre', flow({ label: 'L', layout: layeredDagre, w: 80, h: 48, nodes: ['a', 'b', 'c', 'd', 'e', 'f'], edges: [['a', 'b'], ['a', 'c'], ['b', 'd'], ['c', 'd'], ['d', 'e'], ['d', 'f']] })],
  ['steps down', steps({ label: 'L', items: ['One', 'Two is a longer step that wraps onto a second line', 'Three'] })],
  ['steps right', steps({ label: 'L', dir: 'right', items: ['Pick', 'Deploy', 'Verify', 'Watch', 'Rest'] })],
  ['compare 3', compare({ label: 'L', options: [{ name: 'REST', points: ['Simple', 'Cached by the web'] }, { name: 'GraphQL', points: ['Client picks fields'], pick: true }, { name: 'gRPC', points: ['Fast', 'Needs tooling and care'] }] })],
  ['compare 2', compare({ label: 'L', options: [{ name: 'Before', points: ['Slow'] }, { name: 'After', points: ['Fast'], pick: true }] })],
  ['timeline 5', timeline({ label: 'L', events: [{ when: 'Mon', text: 'Plan the change' }, { when: 'Tue', text: 'Build' }, { when: 'Wed', text: 'Test with a small group' }, { when: 'Thu', text: 'Ship' }, { when: 'Fri', text: 'Review' }] })],
  ['map 6', map({ label: 'L', hub: 'Product', regions: ['Web', 'App', 'API', 'Data', 'Ops', 'Care'] })],
  ['map 2', map({ label: 'L', hub: { text: 'Shop', icon: 'box' }, regions: ['Online', 'In person'] })],
  ['sequence 4', sequence({ label: 'L', actors: ['web', 'orders', 'store', 'mail'], messages: [{ from: 'web', to: 'orders', text: 'Place the order' }, { from: 'orders', to: 'mail', text: 'Send the receipt later' }, { from: 'mail', to: 'web', text: 'Done', reply: true }] })],
];

describe.each(cases)('%s', (_name, d) => {
  for (const narrow of [false, true]) {
    test(`${narrow ? 'phone' : 'wide'}: viewBox, steps, overlap and clipping hold`, () => {
      const svg = d.draw({ state: {}, narrow });
      expect(svg.startsWith('<svg')).toBe(true);
      expect(svg).toContain('aria-label="L"');
      if (narrow) { expect(box(svg)[2]).toBeLessThanOrEqual(NARROW_W + 24); }
      expect(maxStep(svg)).toBe(d.steps);
      expect(overlapWarnings(svg)).toEqual([]);
      expect(clipped(svg)).toEqual([]);
    });
  }
  test('walks by default: at least one step', () => {
    expect(d.steps).toBeGreaterThan(0);
  });
});

describe('walk and errors', () => {
  test('walk false removes steps and step attributes', () => {
    const d = flow({ label: 'L', walk: false, nodes: ['a', 'b', 'c'] });
    expect(d.steps).toBe(0);
    expect(d.draw({ narrow: false })).not.toContain('data-step');
    expect(timeline({ label: 'L', walk: false, events: [{ when: '1', text: 'a' }, { when: '2', text: 'b' }] }).steps).toBe(0);
  });

  test('flow steps equal the depth of the graph, one rank per step', () => {
    expect(flow({ label: 'L', nodes: ['a', 'b', 'c', 'd'], edges: [['a', 'b'], ['a', 'c'], ['b', 'd'], ['c', 'd']] }).steps).toBe(2);
  });

  test('a missing label, a bad list or an unknown id fail loudly', () => {
    expect(() => flow({ nodes: ['a', 'b'] })).toThrow('needs a label');
    expect(() => flow({ label: 'L', nodes: ['a'] })).toThrow('at least 2');
    expect(() => compare({ label: 'L', options: [{ name: 'x' }] })).toThrow('2 or 3');
    expect(() => steps({ label: 'L', items: [] })).toThrow('non-empty');
    expect(() => sequence({ label: 'L', actors: ['a', 'b'], messages: [{ from: 'a', to: 'zzz', text: 'x' }] })).toThrow('unknown actor');
    expect(() => sequence({ label: 'L', actors: ['a', 'b'], messages: [{ from: 'a', to: 'a', text: 'x' }] })).toThrow('itself');
    expect(() => flow({ label: 'L', nodes: ['a', 'b'], edges: [['a', 'q']] })).toThrow('unknown node');
  });

  test('a sequence label that cannot fit the phone is a build error, not a clipped label', () => {
    const d = sequence({ label: 'L', actors: ['a', 'b', 'c', 'd', 'e'], messages: [{ from: 'a', to: 'b', text: 'Incomprehensibilities' }] });
    expect(() => d.draw({ narrow: true })).toThrow('does not fit');
  });

  test('output is deterministic', () => {
    const d = flow({ label: 'L', nodes: ['a', 'b', 'c'] });
    expect(d.draw({ narrow: false })).toBe(d.draw({ narrow: false }));
  });
});
