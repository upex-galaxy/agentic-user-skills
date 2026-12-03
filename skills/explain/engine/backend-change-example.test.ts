/* eslint-disable ts/no-explicit-any */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, test } from 'bun:test';
import example from '../examples/backend-change.scene.js';
import poster from '../presets/poster/preset.js';
import studio from '../presets/studio/preset.js';
import { allPieces, kit } from './index.js';
import { buildEngine, qaOfDemo } from './pieces/harness-b.ts';
import { definePreset } from './preset.js';
import { installRoughStub } from './stub-ctx.ts';
import { hologram, sketch } from './test-presets.ts';

const source = readFileSync(join(import.meta.dir, '..', 'examples', 'backend-change.scene.js'), 'utf8');
const presets: [string, any][] = [['hologram', hologram], ['sketch', sketch], ['poster', definePreset(poster)], ['studio', definePreset(studio)]];

describe('examples/backend-change.scene.js (a backend-only change)', () => {
  for (const [name, style] of presets) {
    test(`passes the QA gate (${name})`, () => {
      installRoughStub([]);
      const qa = qaOfDemo(example, allPieces, style);
      expect(qa.errors.map((e: any) => `${e.type} ${e.scene} ${e.id}`)).toEqual([]);
    });
  }

  test('lasts 45 to 90 s and every scene is narrated and marked as illustrative', () => {
    const spec: any = example(kit);
    const { engine } = buildEngine(spec, allPieces, hologram);
    expect(engine.duration).toBeGreaterThanOrEqual(45);
    expect(engine.duration).toBeLessThanOrEqual(90);
    for (const sc of spec.scenes) { expect(sc.say.length).toBeGreaterThan(0); }
    expect(source).toContain('(ejemplo ilustrativo)\';');
    expect(source.match(/s\.sourceFooter\(\{ text: SOURCE/g)).toHaveLength(1);
    expect(source).toContain('illustrative: true');
  });

  test('places everything without coordinates or raw drawing', () => {
    expect(source).not.toMatch(/\b(?:x|y|cx|cy|positions)\s*:|s\.raw\b|\brect\s*:\s*\{/);
  });
});
