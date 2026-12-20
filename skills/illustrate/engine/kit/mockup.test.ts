import { describe, expect, test } from 'bun:test';
import { overlapWarnings } from '../../cli/page.ts';
import { clip, scene, uiApiCall, uiBadge, uiButton, uiCard, uiCode, uiCursor, uiHit, uiRow, uiSlot, uiTabs, uiTerminal, uiWindow } from './index.js';

const drawing = (body: string) => scene('test', { x: 0, y: 0, w: 600, h: 400 }, body);

describe('mockup kit', () => {
  test('clip cuts to the width with an ellipsis and leaves short text alone', () => {
    expect(clip('short', 200)).toBe('short');
    const cut = clip('a very long label that cannot fit in a small box', 100);
    expect(cut.endsWith('…')).toBe(true);
    expect(cut.length).toBeLessThan(20);
  });

  test('every text of a piece carries the mk class, so it is chrome and not page copy', () => {
    const svg = drawing([
      uiWindow({ x: 0, y: 0, w: 400, h: 200 }, { url: 'host.test/x' }),
      uiTabs(10, 50, 380, [{ text: 'One', active: true }, { text: 'Two', count: 2 }]),
      uiRow(10, 90, 380, { text: 'build', sub: 'passed', status: 'pass', right: 'Details' }),
      uiButton(10, 140, 'Merge'),
      uiBadge(100, 140, 'Open', { kind: 'ok' }),
      uiCode(10, 180, 300, ['  keep', '+ added', '- removed']),
      uiApiCall(420, 10, 170, { method: 'PUT', title: 'Merge', lines: ['/a/b'] }),
      uiCard({ x: 420, y: 120, w: 170, h: 90 }, { title: 'Rules', lines: ['ok'] }),
      uiTerminal({ x: 10, y: 260, w: 400, h: 120 }, ['$ git merge', 'done']),
    ].join(''));
    const texts = [...svg.matchAll(/<text\b[^>]*>/g)].map(m => m[0]);
    expect(texts.length).toBeGreaterThan(15);
    for (const t of texts) { expect(t).toMatch(/class="[^"]*\bmk\b/); }
  });

  test('left-aligned text says so (the engine centers text by default)', () => {
    const row = uiRow(0, 0, 300, { text: 'build', right: 'Details' });
    expect(row).toContain('class="mk start"');
    expect(row).toContain('class="mk end s"');
  });

  test('quiz targets: uiHit exposes data-hit, uiSlot data-slot and its filled state', () => {
    expect(uiHit('checks', { x: 0, y: 0, w: 10, h: 10 }, '<g/>')).toContain('data-hit="checks"');
    const empty = uiSlot({ x: 0, y: 0, w: 120, h: 40 }, 'a', {});
    const filled = uiSlot({ x: 0, y: 0, w: 120, h: 40 }, 'a', { text: 'Queue', mark: true });
    expect(empty).toContain('data-slot="a"');
    expect(empty).toContain('stroke-dasharray');
    expect(filled).toContain('Queue');
    expect(filled).toContain('var(--ok)');
  });

  test('a button can be a control and a target at once', () => {
    const b = uiButton(0, 0, 'Merge', { action: 'merge', hit: 'merge' });
    expect(b).toContain('data-do="merge"');
    expect(b).toContain('data-hit="merge"');
  });

  test('the cursor travels along a hidden route and rests at its last point', () => {
    const c = uiCursor([[0, 0], [100, 50]], { id: 'cur', step: 1 });
    expect(c).toContain('id="cur"');
    expect(c).toContain('data-travel="cur"');
    expect(c).toContain('data-step="1"');
  });

  test('a laid-out page of pieces has no overlapping text', () => {
    const svg = drawing(`${uiWindow({ x: 0, y: 0, w: 400, h: 200 }, { url: 'host.test/x' })}${uiTabs(14, 50, 372, [{ text: 'One', active: true }, { text: 'Two', count: 2 }])}${uiRow(14, 90, 372, { text: 'build', sub: 'passed in 41s', status: 'pass', right: 'Details' })}`);
    expect(overlapWarnings(svg)).toEqual([]);
  });
});
