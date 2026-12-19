import { describe, expect, it } from 'bun:test';
import { validateSpec } from './schema.ts';
import { shapeResult } from './server.ts';

const spec = validateSpec({
  session: 'shape',
  title: 'Shape',
  items: [
    { id: 'R0', type: 'report', title: 'Context', content: 'Read.' },
    { id: 'D1', type: 'decision', title: 'Pick', problem: 'P.', options: [{ key: 'A', label: 'Alpha', justification: '**Recommended** because.', recommended: true }, { key: 'B', label: 'Beta', justification: 'No.' }] },
    { id: 'D2', type: 'decision', title: 'Pick again', problem: 'P.', options: [{ key: 'A', label: 'Alpha', justification: 'Fine.' }, { key: 'B', label: 'Beta', justification: 'Fine.' }] },
  ],
});

describe('shapeResult', () => {
  it('numbers every item by its deck position, whatever its spec id', () => {
    const result = shapeResult({ items: [] }, spec);
    expect(result.items.map(item => [item.id, item.position])).toEqual([['R0', 1], ['D1', 2], ['D2', 3]]);
  });

  it('marks a decision with only a note as noted, never skipped', () => {
    const result = shapeResult({
      items: [
        { id: 'D1', status: 'skipped', chosen: null, note: 'only a note' },
        { id: 'D2', status: 'skipped', chosen: null, note: '  ' },
      ],
    }, spec);
    expect(result.items[1].status).toBe('noted');
    expect(result.items[2].status).toBe('skipped');
    expect(result.stats).toEqual({ total: 3, answered: 0, noted: 1, skipped: 1, recFollowed: 0, overridden: 0, custom: 0 });
  });

  it('keeps a pick answered when a note comes with it', () => {
    const result = shapeResult({ items: [{ id: 'D1', chosen: 'A', note: 'and why' }] }, spec);
    expect(result.items[1].status).toBe('answered');
    expect(result.stats.answered).toBe(1);
    expect(result.stats.recFollowed).toBe(1);
  });
});
