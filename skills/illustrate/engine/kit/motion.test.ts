/* eslint-disable ts/no-explicit-any */
import { describe, expect, test } from 'bun:test';
import { overlapWarnings } from '../../cli/page.ts';
import { motion, node } from './base.js';
import { flow } from './diagrams.js';
import { evaluate, focus, lit, morph, queue, token } from './motion.js';

describe('motion attributes', () => {
  test('lit, focus and key reach the markup, and lit 0 is kept', () => {
    expect(motion({ lit: 0 })).toBe(' data-lit="0"');
    expect(motion({ focus: [0, 2] })).toBe(' data-focus="0 2"');
    expect(motion({ key: 'a"b' })).toBe(' data-key="a&quot;b"');
    expect(node({ x: 0, y: 0, w: 80, h: 40 }, { text: 'A', key: 'a', lit: 1 })).toContain('<g data-lit="1" data-key="a">');
  });

  test('lit, focus and morph wrap their children', () => {
    expect(lit(2, '<a/>')).toBe('<g data-lit="2"><a/></g>');
    expect(focus([1, 2], ['<a/>', '<b/>'])).toBe('<g data-focus="1 2"><a/><b/></g>');
    expect(morph('n', '<a/>', { anim: 'pop' })).toBe('<g data-key="n" data-anim="pop"><a/></g>');
  });
});

describe('token', () => {
  test('draws the route and a packet that travels it', () => {
    const svg = token([[0, 0], [100, 0]], { id: 'wire', label: 'A-17', ms: 900, step: 2 });
    expect(svg).toContain('id="wire"');
    expect(svg).toContain('data-travel="wire"');
    expect(svg).toContain('data-ms="900"');
    expect(svg).toContain('data-step="2"');
    expect(svg).toContain('A-17');
  });

  test('loop, delay and a hidden track', () => {
    const svg = token([[0, 0], [10, 0]], { id: 'w', loop: true, delay: 200, track: false });
    expect(svg).toContain('data-loop');
    expect(svg).toContain('data-delay="200"');
    expect(svg).toContain('stroke="none"');
  });

  test('needs an id', () => {
    expect(() => token([[0, 0], [1, 1]])).toThrow('needs an id');
  });
});

describe('queue and evaluate', () => {
  test('queue: one slot per slot, items reveal one step apart, depth counts up to the item count', () => {
    const svg = queue({ x: 0, y: 0, w: 300, h: 40 }, { items: ['A', 'B', 'C'], slots: 5, step: 1, label: 'waiting' });
    expect(svg.match(/class="box dash"/g)).toHaveLength(5);
    expect([...svg.matchAll(/data-step="(\d)"/g)].map(m => m[1])).toEqual(['1', '2', '3']);
    expect(svg).toContain('data-count="3"');
    expect(overlapWarnings(`<svg viewBox="0 0 300 100" aria-label="x">${svg}</svg>`)).toEqual([]);
  });

  test('queue: an item that cannot fit its slot throws', () => {
    expect(() => queue({ x: 0, y: 0, w: 100, h: 30 }, { items: ['Much too long'], slots: 4 })).toThrow('does not fit');
  });

  test('evaluate: rows reveal in order, the verdict is last and stronger', () => {
    const svg = evaluate({ x: 0, y: 0, w: 300 }, { step: 1, rows: [{ text: 'Valid', pass: true }, { text: 'Limit', pass: false }], verdict: { text: 'Refused', pass: false } });
    expect([...svg.matchAll(/data-step="(\d)"/g)].map(m => m[1])).toEqual(['1', '2', '3']);
    expect(svg).toContain('fill-bad');
    expect(svg).toContain('#i-check');
    expect(svg).toContain('#i-cross');
    expect(() => evaluate({ x: 0, y: 0, w: 100 }, { rows: [{ text: 'A very long rule that cannot fit', pass: true }] })).toThrow('does not fit');
  });
});

describe('flow with a light walk', () => {
  const d: any = flow({ label: 'L', walk: 'light', nodes: ['a', 'b', 'c'] });

  test('everything is drawn, nothing waits; ranks light up by step', () => {
    const svg = d.draw({ narrow: false });
    expect(d.steps).toBe(2);
    expect(svg).not.toContain('data-step');
    expect([...svg.matchAll(/data-lit="(\d)"/g)].map(m => m[1]).sort()).toEqual(['0', '1', '1', '2', '2']);
  });
});
