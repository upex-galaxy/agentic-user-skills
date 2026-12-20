import { readFileSync } from 'node:fs';
import { describe, expect, test } from 'bun:test';
import { fillSlot, freeBank, gradeFill, gradeOrder, moveItem, pickChoice, pickHit, prepare, randomInt, render, shuffle, toggleSlot } from './quiz.js';
import strings from './strings.json';

const choice = {
  prompt: 'Which?',
  options: [{ label: 'right', ok: true, feedback: 'because' }, { label: 'a', feedback: 'no a' }, { label: 'b', feedback: 'no b' }, { label: 'c', feedback: 'no c' }],
};
const order = { kind: 'order', prompt: 'Order', items: ['one', 'two', 'three', 'four'] };
const fill = { kind: 'fill', prompt: 'Fill', slots: { a: 'X', b: 'Y' }, distractors: ['Z'], feedback: { X: 'x why', Y: 'y why', Z: 'z why' }, draw: () => '<svg/>' };

describe('runtime randomization', () => {
  test('randomInt stays in range and covers every value', () => {
    const seen = new Set<number>();
    for (let i = 0; i < 400; i++) {
      const n = randomInt(5);
      expect(n).toBeGreaterThanOrEqual(0);
      expect(n).toBeLessThan(5);
      seen.add(n);
    }
    expect(seen.size).toBe(5);
    expect(randomInt(1)).toBe(0);
  });

  test('the right option lands in each position about equally often (crypto shuffle)', () => {
    const counts = [0, 0, 0, 0];
    const runs = 8000;
    for (let i = 0; i < runs; i++) {
      const m = prepare(choice);
      counts[m.order.indexOf(0)]++;
    }
    // Expected 2000 each, sd about 39: 5 sd of slack keeps this from ever flaking.
    for (const c of counts) { expect(Math.abs(c - runs / 4)).toBeLessThan(200); }
  });

  test('shuffle keeps every item once and accepts an injected generator', () => {
    expect(shuffle([1, 2, 3, 4, 5]).toSorted()).toEqual([1, 2, 3, 4, 5]);
    expect(shuffle([1, 2, 3], () => 0)).toEqual([2, 3, 1]);
  });

  test('an ordering question never starts solved', () => {
    for (let i = 0; i < 300; i++) {
      const m = prepare(order);
      expect(m.order.some((v: number, pos: number) => v !== pos)).toBe(true);
    }
  });

  test('the engine never uses Math.random', () => {
    for (const f of ['quiz.js', 'runtime.js']) { expect(readFileSync(new URL(f, import.meta.url), 'utf8')).not.toContain('Math.random'); }
  });
});

describe('answering', () => {
  test('a choice records the pick by authored index and locks', () => {
    const m = prepare(choice);
    pickChoice(choice, m, m.order.indexOf(2));
    expect(m).toMatchObject({ picked: 2, done: true, ok: false });
    pickChoice(choice, m, m.order.indexOf(0));
    expect(m.picked).toBe(2);
  });

  test('order: arrows move items, grading marks each position', () => {
    const m = prepare(order);
    m.order = [1, 0, 2, 3];
    moveItem(m, 0, 1);
    expect(m.order).toEqual([0, 1, 2, 3]);
    gradeOrder(order, m);
    expect(m).toMatchObject({ ok: true, done: true });
    const bad = prepare(order);
    bad.order = [3, 1, 2, 0];
    gradeOrder(order, bad);
    expect(bad.marks).toEqual([false, true, true, false]);
  });

  test('point: only the ok hit is right, and a miss is wrong', () => {
    const q = { kind: 'point', prompt: 'P', hits: { a: { ok: true, feedback: 'f' }, b: { feedback: 'g' } } };
    const hit = prepare(q);
    pickHit(q, hit, 'a');
    expect(hit.ok).toBe(true);
    const miss = prepare(q);
    pickHit(q, miss, '');
    expect(miss).toMatchObject({ ok: false, done: true });
  });

  test('fill: chips drop into the first empty slot, a slot click empties it, grading compares labels', () => {
    const m = prepare(fill);
    expect(m.bank.toSorted()).toEqual(['X', 'Y', 'Z']);
    expect(fillSlot(fill, m, 'Y')).toBe('a');
    expect(fillSlot(fill, m, 'X')).toBe('b');
    expect(freeBank(m).map((x: { label: string }) => x.label)).toEqual(['Z']);
    toggleSlot(fill, m, 'a');
    expect(m.fills.a).toBeUndefined();
    fillSlot(fill, m, 'X');
    gradeFill(fill, m);
    expect(m.marks).toEqual({ a: true, b: false });
    expect(m.ok).toBe(false);
  });
});

describe('markup', () => {
  test('after a choice every option shows its own reason and the pick is marked', () => {
    const m = prepare(choice);
    pickChoice(choice, m, m.order.indexOf(1));
    const html = render(choice, m, strings.en, { n: 1, total: 2 }, false);
    expect(html.match(/class="quiz-why"/g)).toHaveLength(4);
    for (const why of ['because', 'no a', 'no b', 'no c']) { expect(html).toContain(why); }
    expect(html).toContain('your pick');
    expect(html).toContain(strings.en.quizWrong);
    expect(html).toContain('data-q-retry');
  });

  test('before the answer nothing is explained and no retry is offered', () => {
    const html = render(choice, prepare(choice), strings.en, { n: 1, total: 1 }, true);
    expect(html).not.toContain('quiz-why');
    expect(html).not.toContain('data-q-next');
  });

  test('the last question offers Finish, the others Next', () => {
    const m = prepare(choice);
    pickChoice(choice, m, m.order.indexOf(0));
    expect(render(choice, m, strings.en, { n: 2, total: 2 }, true)).toContain(strings.en.quizDone);
    expect(render(choice, m, strings.en, { n: 1, total: 2 }, false)).toContain(strings.en.quizNext);
  });
});
