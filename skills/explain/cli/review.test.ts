import type { ClipMeta } from './demo.ts';
import type { SceneInfo, VoiceBeat } from './headless.ts';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, describe, expect, spyOn, test } from 'bun:test';
import { ciLimit } from '../engine/ci-limit.ts';
import { findChrome } from './chrome.ts';
import { demoCommand, FOOTAGE_AT, loadDemo, recordDemo } from './demo.ts';
import { clipsSummary, clockTime, planReview, reviewCommand, reviewDemo, sheetTimes, transcriptText } from './review.ts';
import { decodePng } from './test-png.ts';

const EXAMPLE = join(import.meta.dir, '..', 'examples', 'release-demo');
const temps: string[] = [];
const temp = () => {
  const d = mkdtempSync(join(tmpdir(), 'explain-review-'));
  temps.push(d);
  return d;
};
afterAll(() => { for (const d of temps) { rmSync(d, { recursive: true, force: true }); } });

/** A temp explainer folder with the example's flows and demo.json (flows resolve against it). */
function exampleDir(): string {
  const d = temp();
  cpSync(join(EXAMPLE, 'flows'), join(d, 'flows'), { recursive: true });
  const demo = JSON.parse(readFileSync(join(EXAMPLE, 'demo.json'), 'utf8')) as Record<string, unknown>;
  demo.url = join(EXAMPLE, 'app');
  writeFileSync(join(d, 'demo.json'), JSON.stringify(demo));
  return d;
}

const demo = loadDemo(EXAMPLE);
const rect = { x: 10, y: 10, w: 50, h: 20 };
// A 40 s clip with one click, a 30 s wait (a hard cut), a fill, a backstage across the wait and a proof.
const clip: ClipMeta = {
  clip: 'ac1',
  duration: 40,
  events: [
    { type: 'chapter', t: 0, id: 'x', label: 'x' },
    { type: 'step', do: 'click', t: 1, end: 1.3, label: 'Open', rect },
    { type: 'wait', t: 2, end: 32 },
    { type: 'backstage', t: 2.5, end: 31, id: 'pay', what: 'Payment' },
    { type: 'step', do: 'fill', t: 34, end: 34.5, label: 'Name', text: '••••••' },
    { type: 'step', do: 'hover', t: 35, end: 35.2 },
    { type: 'proof', t: 36, rect, label: 'Done' },
    { type: 'error', t: 37, kind: 'console', text: 'boom' },
  ],
};
const scenes: SceneInfo[] = [
  { name: 'intro', start: 0, dur: 7, end: 7 },
  { name: 'ac1', start: 7, dur: 16, end: 23 },
  { name: 'ac2', start: 23, dur: 16, end: 39 },
  { name: 'outro', start: 39, dur: 7, end: 46 },
];

describe('planReview', () => {
  const plan = planReview(demo, { ac1: clip }, scenes);

  test('a frame before and after each click or fill, the backstage middle, the proof and the skip, all inside their scene', () => {
    const whys = plan.frames.map(f => f.why);
    expect(whys.filter(w => w === 'click')).toHaveLength(2);
    expect(whys.filter(w => w === 'fill')).toHaveLength(2);
    expect(whys).not.toContain('hover'); // only click, fill and select
    expect(whys.filter(w => w === 'backstage')).toHaveLength(1);
    expect(whys.filter(w => w === 'proof')).toHaveLength(1);
    expect(whys.filter(w => w === 'skip').length).toBeGreaterThanOrEqual(2);
    for (const f of plan.frames) {
      expect(f.scene).toBe('ac1');
      expect(f.t).toBeGreaterThanOrEqual(7);
      expect(f.t).toBeLessThanOrEqual(23);
      expect(f.file).toBe(`ac1@${f.t}-${f.phase === undefined ? '' : `${f.phase}-`}${f.why}.png`);
      // A step frame says whether it is before or after the step; the others have no phase.
      expect(f.phase !== undefined).toBe(['click', 'fill', 'select'].includes(f.why));
      expect(f.sceneT).toBeCloseTo(f.t - 7, 2);
    }
    expect(plan.frames.map(f => f.t)).toEqual([...plan.frames.map(f => f.t)].sort((a, b) => a - b));
  });

  test('the click frames sit 0.3 s before and 0.6 s after the click in scene time; the proof 0.8 s after', () => {
    const click = plan.frames.filter(f => f.why === 'click');
    expect(click.map(f => f.phase)).toEqual(['before', 'after']);
    expect(click.map(f => f.file)).toEqual(click.map(f => `ac1@${f.t}-${f.phase}-click.png`));
    // The click at clip 1.0 s plays at FOOTAGE_AT + 1.0 in the scene.
    expect(click[0].sceneT).toBeCloseTo(FOOTAGE_AT + 1 - 0.3, 2);
    expect(click[1].sceneT).toBeCloseTo(FOOTAGE_AT + 1 + 0.6, 2);
    expect(click[0].clipT).toBe(1);
    expect(click[0].label).toBe('Open');
    const proof = plan.frames.find(f => f.why === 'proof')!;
    const skip = plan.frames.filter(f => f.why === 'skip');
    expect(proof.sceneT).toBeGreaterThan(skip[skip.length - 1].sceneT - 1);
    expect(proof.clipT).toBe(36);
  });

  test('a sheet per scene with six times spread over it; a criterion without clip adds no frames', () => {
    expect(plan.sheets.map(s => s.file)).toEqual(['sheet-intro.png', 'sheet-ac1.png', 'sheet-ac2.png', 'sheet-outro.png']);
    expect(sheetTimes({ start: 10, dur: 12 })).toEqual([11, 13, 15, 17, 19, 21]);
    for (const s of plan.sheets) {
      const sc = scenes.find(x => x.name === s.scene)!;
      expect(s.times).toHaveLength(6);
      for (const t of s.times) {
        expect(t).toBeGreaterThan(sc.start);
        expect(t).toBeLessThan(sc.end);
      }
    }
    expect(planReview(demo, {}, scenes).frames).toEqual([]);
  });
});

describe('transcript and clips summary', () => {
  const beats: VoiceBeat[] = [
    { id: 'b2', scene: 'ac2', sceneIndex: 2, t: 65.25, at: 1, end: 5, seconds: 4, text: 'Segunda   frase.' },
    { id: 'b1', scene: 'ac1', sceneIndex: 1, t: 7.04, at: 0.5, end: 4, seconds: 3.5, text: 'Primera frase.', estimated: true },
  ];

  test('clockTime is mm:ss.s', () => {
    expect(clockTime(0)).toBe('00:00.0');
    expect(clockTime(7.04)).toBe('00:07.0');
    expect(clockTime(65.25)).toBe('01:05.3');
    expect(clockTime(599.96)).toBe('10:00.0');
  });

  test('every beat is listed in time order with its time and text; a missing voice is said', () => {
    const md = transcriptText(demo, beats);
    expect(md).toContain(demo.title);
    const lines = md.split('\n').filter(l => l.startsWith('- '));
    expect(lines).toEqual(['- ~00:07.0 [ac1] Primera frase.', '- 01:05.3 [ac2] Segunda frase.']);
    const none = transcriptText(demo, []);
    expect(none).toContain('No narration: no scene has `say`');
    expect(none).not.toContain('- ');
  });

  test('clipsSummary lists steps, waits, proofs, backstages and errors with clip and video times', () => {
    const sum = clipsSummary(demo, { ac1: clip }, scenes) as Record<string, { duration: number, steps: Array<{ do: string, clipT: number, t: number | null }>, waits: unknown[], proofs: Array<{ t: number | null }>, backstages: unknown[], errors: Array<{ text: string }> }>;
    expect(Object.keys(sum)).toEqual(['ac1']);
    expect(sum.ac1.duration).toBe(40);
    expect(sum.ac1.steps.map(s => s.do)).toEqual(['click', 'fill', 'hover']);
    expect(sum.ac1.steps[0].t).toBeCloseTo(7 + FOOTAGE_AT + 1, 2);
    expect(sum.ac1.waits).toHaveLength(1);
    expect(sum.ac1.backstages).toHaveLength(1);
    expect(sum.ac1.proofs[0].t).toBeGreaterThan(sum.ac1.steps[1].t!);
    expect(sum.ac1.errors[0].text).toBe('boom');
  });
});

const maybe = findChrome() ? test : test.skip;

describe('review in Chrome (the example app)', () => {
  const dir = exampleDir();

  maybe('record, demo and review: every file kind, sane names and times, transcript with every beat', async () => {
    const out = spyOn(console, 'log').mockImplementation(() => {});
    const err = spyOn(console, 'error').mockImplementation(() => {});
    try {
      await recordDemo(dir, loadDemo(dir));
      expect(await demoCommand([dir], {})).toBe(0);
      // An older review is replaced, not merged.
      mkdirSync(join(dir, 'review'), { recursive: true });
      writeFileSync(join(dir, 'review', 'stale.txt'), 'old');

      expect(await reviewCommand([dir], {})).toBe(0);
      const rev = join(dir, 'review');
      expect(out).toHaveBeenLastCalledWith(rev);
      expect(existsSync(join(rev, 'stale.txt'))).toBe(false);

      const manifest = JSON.parse(readFileSync(join(rev, 'review.json'), 'utf8')) as { duration: number, scenes: Array<{ name: string, start: number, dur: number }>, sheets: Array<{ file: string, scene: string }>, frames: Array<{ file: string, scene: string, t: number, why: string, phase?: string }>, legend: Record<string, string> };
      expect(manifest.scenes.map(s => s.name)).toEqual(['intro', 'ac1', 'ac2', 'ac3', 'outro']);
      expect(manifest.sheets.map(s => s.file)).toEqual(manifest.scenes.map(s => `sheet-${s.name}.png`));
      for (const s of manifest.sheets) {
        const png = decodePng(join(rev, s.file));
        expect(png.w).toBe(960 * 3);
        expect(png.h).toBe(540 * 2);
      }
      // ac1: fill x2 + click; ac2: click x3 + backstage + proof; ac3: hover only plus a proof.
      const whys = (scene: string) => manifest.frames.filter(f => f.scene === scene).map(f => f.why);
      expect(whys('ac1')).toContain('fill');
      expect(whys('ac1')).toContain('proof');
      expect(whys('ac2')).toContain('click');
      expect(whys('ac2')).toContain('backstage');
      expect(whys('ac3')).toContain('proof');
      expect(whys('intro')).toEqual([]);
      // The manifest says what before and after mean.
      expect(Object.keys(manifest.legend)).toEqual(expect.arrayContaining(['<scene>@<t>-before-<kind>', '<scene>@<t>-after-<kind>']));
      expect(manifest.legend['<scene>@<t>-before-<kind>']).toContain('cursor may still be travelling');
      for (const f of manifest.frames) {
        const sc = manifest.scenes.find(s => s.name === f.scene)!;
        expect(f.t).toBeGreaterThanOrEqual(sc.start);
        expect(f.t).toBeLessThanOrEqual(sc.start + sc.dur);
        expect(f.file).toBe(`frames/${f.scene}@${f.t}-${f.phase === undefined ? '' : `${f.phase}-`}${f.why}.png`);
        expect(f.phase !== undefined).toBe(['click', 'fill', 'select'].includes(f.why));
        expect(statSync(join(rev, f.file)).size).toBeGreaterThan(1000);
      }
      expect(decodePng(join(rev, manifest.frames[0].file)).w).toBe(1920);
      expect(readdirSync(join(rev, 'frames'))).toHaveLength(manifest.frames.length);

      const transcript = readFileSync(join(rev, 'transcript.md'), 'utf8');
      const demoJson = loadDemo(dir);
      expect(transcript).toContain('Ella escribe su correo y su clave, y entra.');
      expect(transcript).toContain('la aplicación espera unos segundos y guarda la matrícula.');
      expect(transcript.split('\n').filter(l => /^- ~?\d\d:\d\d\.\d \[ac\d\]/.test(l))).toHaveLength(8);
      expect(demoJson.criteria).toHaveLength(3);

      const clips = JSON.parse(readFileSync(join(rev, 'clips.json'), 'utf8')) as Record<string, { steps: unknown[], proofs: Array<{ t: number | null }>, errors: unknown[] }>;
      expect(Object.keys(clips)).toEqual(['ac1', 'ac2', 'ac3']);
      expect(clips.ac2.steps.length).toBeGreaterThan(2);
      expect(clips.ac1.proofs[0].t).toBeGreaterThan(manifest.scenes[1].start);
      expect(JSON.parse(readFileSync(join(rev, 'demo.json'), 'utf8'))).toEqual(JSON.parse(readFileSync(join(dir, 'demo.json'), 'utf8')));
    }
    finally { out.mockRestore(); err.mockRestore(); }
  }, ciLimit(180_000, 3));

  maybe('--from-mp4 fails clearly when ffmpeg or the MP4 is missing', async () => {
    const err = spyOn(console, 'error').mockImplementation(() => {});
    try {
      expect(await reviewCommand([dir], { 'from-mp4': true })).toBe(2);
      const text = err.mock.calls.map(c => String(c[0])).join('\n');
      expect(text).toMatch(Bun.which('ffmpeg') ? /no MP4 at .*run export first/ : /needs ffmpeg on PATH/);
      expect(await reviewCommand([], {})).toBe(2);
    }
    finally { err.mockRestore(); }
  }, ciLimit(60_000, 3));

  test('review refuses a folder without footage, naming the criteria', async () => {
    const bare = exampleDir();
    let message = '';
    try { await reviewDemo(bare); }
    catch (e) { message = (e as Error).message; }
    expect(message).toContain('no footage for ac1, ac2, ac3');
  });
});
