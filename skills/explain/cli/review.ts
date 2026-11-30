// explain review: the material a verifier looks at, taken from a release demo. `review <dir>` writes <dir>/review/:
// contact sheets per scene, frames around every click, time skip, backstage and proof, the narration with its times,
// and a summary of the recorded clips. The plan (which frames, which times) is a pure function, tested without a browser.
import type { ClipEvent, ClipMeta, Demo, RawSeg } from './demo.ts';
import type { SceneInfo, VoiceBeat } from './headless.ts';
import { randomUUID } from 'node:crypto';
import { copyFileSync, existsSync, mkdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { checkFreshness, criteriaFingerprint, DemoError, demoPlans, DemoUsageError, exportedMp4, FOOTAGE_AT, footagePlan, loadClips, loadDemo, mp4Staleness, planSceneAt, sceneGeneratedFrom, sceneStaleness, sha256File } from './demo.ts';
import { sheet, stillFile, stills, stillsFromMp4 } from './export.ts';
import { inspectPage } from './headless.ts';

export type FrameWhy = 'click' | 'fill' | 'select' | 'skip' | 'backstage' | 'proof';

export interface PlannedFrame {
  file: string
  scene: string
  /** Global time in the video. */
  t: number
  /** Time inside the scene. */
  sceneT: number
  why: FrameWhy
  /** For a step: 'before' (the cursor is still travelling to the target, the click has not happened) or 'after' (the click happened). */
  phase?: 'before' | 'after'
  /** Clip time of the event the frame is about (a time skip has none). */
  clipT?: number
  label?: string
}

export interface PlannedSheet { file: string, scene: string, times: number[] }
export interface ReviewPlan { frames: PlannedFrame[], sheets: PlannedSheet[] }

/** Scene seconds before and after a step, and after a proof, that the frames sit at. */
export const BEFORE_STEP = 0.3;
export const AFTER_STEP = 0.6;
export const AFTER_PROOF = 0.8;
const ACTIONS = ['click', 'fill', 'select'];

/** The meaning of each frame name in review.json. */
export const FRAME_LEGEND: Record<string, string> = {
  '<scene>@<t>-before-<kind>': 'a click, fill or select about to happen (0.3 s before it): the cursor may still be travelling to its target, nothing has been clicked yet',
  '<scene>@<t>-after-<kind>': 'the same step 0.6 s later: the click, fill or select has happened and the page shows its result',
  '<scene>@<t>-proof': 'a moment after the proof the criterion needs: the element is boxed',
  '<scene>@<t>-backstage': 'the middle of a backstage window: the page is blurred and the diagram shows what happens behind',
  '<scene>@<t>-skip': 'a time skip marker: the wait was shortened and the badge shows the seconds cut',
};

const r2 = (n: number) => Math.round(n * 100) / 100;
const slug = (s: string) => s.replace(/[^\w-]+/g, '-').replace(/^-+|-+$/g, '') || 'scene';

/** The recorder's step and wait events carry more fields than the coverage check reads. */
type RecordedEvent = ClipEvent & { do?: string, keep?: boolean };
interface PlanSeg { from: number, to: number, speed: number, at: number, skip?: { seconds: number }, cutBefore?: number }

/** Six frames spread over a scene (a 3x2 sheet): the middle of six equal parts. */
export function sheetTimes(scene: { start: number, dur: number }): number[] {
  return Array.from({ length: 6 }, (_, i) => r2(scene.start + (scene.dur * (i + 0.5)) / 6));
}

/**
 * Which frames and sheets to take. Scene times come from the page's scene list plus the generator's clip-to-scene
 * mapping (planSceneAt): for each click, fill or select a frame before and after it; for each time skip its start and
 * end (inside the marker); the middle of each backstage window; a moment after each proof. A criterion without clip or
 * scene adds nothing. Every time stays inside its scene.
 */
export function planReview(demo: Demo, clips: Record<string, ClipMeta | undefined>, scenes: SceneInfo[], segments: Record<string, RawSeg[] | undefined> = {}): ReviewPlan {
  const frames: PlannedFrame[] = [];
  const seen = new Set<string>();
  for (const c of demo.criteria) {
    const clip = clips[c.id];
    const scene = scenes.find(s => s.name === c.id);
    if (!clip || !scene) { continue; }
    const { segs } = footagePlan(clip, segments[c.id]);
    const add = (sceneT: number, why: FrameWhy, extra: { clipT?: number, label?: string, phase?: 'before' | 'after' } = {}) => {
      const local = r2(Math.min(Math.max(sceneT, 0), Math.max(0, scene.dur - 0.05)));
      const t = r2(scene.start + local);
      const file = `${slug(scene.name)}@${t}-${extra.phase === undefined ? '' : `${extra.phase}-`}${why}.png`;
      if (seen.has(file)) { return; }
      seen.add(file);
      frames.push({ file, scene: scene.name, t, sceneT: local, why, ...extra });
    };
    for (const e of (clip.events ?? []) as RecordedEvent[]) {
      if (e.type === 'step' && e.do !== undefined && ACTIONS.includes(e.do)) {
        const local = planSceneAt(segs, e.t);
        if (local === null) { continue; }
        const extra = { clipT: e.t, ...(e.label ? { label: e.label } : {}) };
        add(local - BEFORE_STEP, e.do as FrameWhy, { ...extra, phase: 'before' });
        add(local + AFTER_STEP, e.do as FrameWhy, { ...extra, phase: 'after' });
      }
      else if (e.type === 'backstage') {
        const local = planSceneAt(segs, (e.t + (e.end ?? clip.duration)) / 2);
        if (local !== null) { add(local, 'backstage', { clipT: e.t, ...(e.what ? { label: e.what } : {}) }); }
      }
      else if (e.type === 'proof') {
        const local = planSceneAt(segs, e.t);
        if (local !== null) { add(local + AFTER_PROOF, 'proof', { clipT: e.t, ...(e.label ? { label: e.label } : {}) }); }
      }
    }
    // A compressed wait shows its marker over the sped-up part; a hard cut shows it right after the jump.
    for (const g of segs as PlanSeg[]) {
      const start = FOOTAGE_AT + g.at;
      if (g.skip) {
        add(start + 0.15, 'skip', { label: `+${g.skip.seconds} s` });
        add(start + Math.max(1.1, (g.to - g.from) / g.speed) - 0.1, 'skip', { label: `+${g.skip.seconds} s` });
      }
      else if (g.cutBefore !== undefined) {
        add(start + 0.15, 'skip', { label: `+${g.cutBefore} s` });
        add(start + 1, 'skip', { label: `+${g.cutBefore} s` });
      }
    }
  }
  frames.sort((a, b) => a.t - b.t);
  return { frames, sheets: scenes.map(s => ({ file: `sheet-${slug(s.name)}.png`, scene: s.name, times: sheetTimes(s) })) };
}

/** mm:ss.s of a global time. */
export function clockTime(t: number): string {
  const tenths = Math.round(Math.max(0, t) * 10);
  const m = Math.floor(tenths / 600);
  const s = (tenths - m * 600) / 10;
  return `${String(m).padStart(2, '0')}:${s.toFixed(1).padStart(4, '0')}`;
}

/** transcript.md: every narration beat with its global time; says so when no scene has `say`. */
export function transcriptText(demo: Demo, voice: VoiceBeat[]): string {
  const lines = [`# Transcript: ${demo.title}`, ''];
  if (voice.length === 0) {
    lines.push('No narration: no scene has `say`. The video has no voice-over to check.', '');
    return lines.join('\n');
  }
  lines.push('Every narration beat with its time in the video (mm:ss.s). A time marked ~ is estimated: no voice clip fixed its length.', '');
  for (const b of [...voice].sort((a, c) => a.t - c.t)) {
    lines.push(`- ${b.estimated ? '~' : ''}${clockTime(b.t)} [${b.scene}] ${b.text.replace(/\s+/g, ' ').trim()}`);
  }
  lines.push('');
  return lines.join('\n');
}

/** Every clip's events with their clip time and their global time in the video (null when the moment is cut). */
export function clipsSummary(demo: Demo, clips: Record<string, ClipMeta | undefined>, scenes: SceneInfo[], segments: Record<string, RawSeg[] | undefined> = {}): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const c of demo.criteria) {
    const clip = clips[c.id];
    if (!clip) { continue; }
    const scene = scenes.find(s => s.name === c.id);
    const { segs } = footagePlan(clip, segments[c.id]);
    const at = (clipT: number) => {
      const local = scene ? planSceneAt(segs, clipT) : null;
      return local === null || !scene ? null : r2(scene.start + local);
    };
    const events = (clip.events ?? []) as RecordedEvent[];
    out[c.id] = {
      duration: clip.duration,
      steps: events.filter(e => e.type === 'step').map(e => ({ do: e.do, label: e.label, text: e.text, clipT: e.t, end: e.end, t: at(e.t) })),
      waits: events.filter(e => e.type === 'wait').map(e => ({ clipT: e.t, end: e.end, keep: e.keep === true, t: at(e.t) })),
      proofs: events.filter(e => e.type === 'proof').map(e => ({ label: e.label, clipT: e.t, t: at(e.t) })),
      backstages: events.filter(e => e.type === 'backstage').map(e => ({ id: e.id, what: e.what, clipT: e.t, end: e.end, t: at(e.t) })),
      errors: events.filter(e => e.type === 'error').map(e => ({ kind: e.kind, text: e.text, clipT: e.t, t: at(e.t) })),
    };
  }
  return out;
}

/** A contact sheet of one scene cut from the MP4: the six frames at the middle of six equal parts. */
async function sheetFromMp4Scene(mp4: string, out: string, scene: { start: number, dur: number }): Promise<void> {
  const ffmpeg = Bun.which('ffmpeg');
  if (!ffmpeg) { throw new Error('--from-mp4 needs ffmpeg on PATH'); }
  const args = ['-v', 'error', '-y', '-ss', String(r2(scene.start + scene.dur / 12)), '-t', String(r2(scene.dur)), '-i', mp4, '-vf', `fps=6/${scene.dur},scale=960:540,tile=3x2`, '-frames:v', '1', out];
  const proc = Bun.spawn([ffmpeg, ...args], { stdout: 'ignore', stderr: 'pipe' });
  const [code, err] = await Promise.all([proc.exited, new Response(proc.stderr).text()]);
  if (code !== 0 || !existsSync(out)) { throw new Error(`ffmpeg wrote no sheet for ${out}: ${err.trim().split('\n').slice(-3).join(' ')}`); }
}

export interface ReviewResult { dir: string, frames: number, sheets: number, seconds: number }

/** Write <dir>/review/ (replacing an older one). `mp4`: cut every frame and sheet from that file with ffmpeg instead of rendering it in the page. */
export async function reviewDemo(dir: string, opts: { mp4?: string, out?: string, allowHandScene?: boolean } = {}): Promise<ReviewResult> {
  const started = performance.now();
  const demo = loadDemo(dir);
  const clips = loadClips(dir, demo);
  const missing = demo.criteria.filter(c => !clips[c.id]).map(c => c.id);
  if (missing.length > 0) { throw new DemoError(`no footage for ${missing.join(', ')}; run: explain record <dir>`); }
  const stale = checkFreshness(dir, demo, clips);
  if (stale.length > 0) { throw new DemoError(`the footage cannot be reviewed:\n${stale.map(e => `  - ${e}`).join('\n')}`); }
  // Then the scene: generated from older clips, it would show their verdict over the new footage.
  const outdated = sceneStaleness(dir, { allowHandScene: opts.allowHandScene === true });
  if (outdated !== undefined) { throw new DemoError(outdated); }
  if (!existsSync(join(dir, 'scene.js'))) { throw new DemoError(`no scene.js in ${dir}; run: explain demo <dir>`); }
  // The exported MP4 (when there is one) is what the gate will have reviewed: it must be as new as the scene and the clips.
  const exported = opts.mp4 ?? await exportedMp4(dir, opts.out);
  const outdatedMp4 = mp4Staleness(dir, demo, exported);
  if (outdatedMp4 !== undefined) { throw new DemoError(outdatedMp4); }
  if (opts.mp4 !== undefined) {
    if (!Bun.which('ffmpeg')) { throw new DemoUsageError('--from-mp4 needs ffmpeg on PATH'); }
    if (!existsSync(opts.mp4)) { throw new DemoUsageError(`no MP4 at ${opts.mp4}: run export first (or pass its --out)`); }
  }
  const { ensureBuilt, footageDir, resolveTarget } = await import('./index.ts');
  const target = resolveTarget(dir);
  const build = await ensureBuilt(target, undefined);
  const html = readFileSync(build.index, 'utf8');
  const assetsDir = footageDir(target);
  const info = await inspectPage(html, 120_000, undefined, { info: true, assetsDir });
  // The segments the scene really plays: auto cuts plus the backstage and narration holds.
  const segments = Object.fromEntries(Object.entries(demoPlans(dir, demo, clips)).map(([id, p]) => [id, p.segments]));
  const plan = planReview(demo, clips, info.scenes, segments);

  const out = join(resolve(dir), 'review');
  rmSync(out, { recursive: true, force: true });
  const framesDir = join(out, 'frames');
  mkdirSync(framesDir, { recursive: true });

  if (opts.mp4 === undefined) {
    await stills({ html, outDir: framesDir, times: plan.frames.map(f => f.t), names: plan.frames.map(f => f.file), assetsDir });
    for (const s of plan.sheets) { await sheet({ html, out: join(out, s.file), times: s.times, cols: 3, rows: 2, assetsDir }); }
  }
  else {
    // ffmpeg names a frame still-<t>.png: copy it to every name that asked for that time, then drop it.
    const times = [...new Set(plan.frames.map(f => f.t))];
    await stillsFromMp4({ mp4: opts.mp4, outDir: framesDir, times });
    for (const f of plan.frames) { copyFileSync(stillFile(framesDir, String(f.t)), join(framesDir, f.file)); }
    for (const t of times) { rmSync(stillFile(framesDir, String(t)), { force: true }); }
    for (const s of plan.sheets) { await sheetFromMp4Scene(opts.mp4, join(out, s.file), info.scenes.find(x => x.name === s.scene)!); }
  }

  copyFileSync(join(dir, 'demo.json'), join(out, 'demo.json'));
  writeFileSync(join(out, 'transcript.md'), transcriptText(demo, info.voice ?? []));
  writeFileSync(join(out, 'clips.json'), `${JSON.stringify(clipsSummary(demo, clips, info.scenes, segments), null, 2)}\n`);
  const manifest = {
    version: 1,
    title: demo.title,
    // Which video this review is about: the exported MP4's hash (null when none was exported yet) and the scene's generation.
    // deliverable refuses verdicts that are older than this file or made for another MP4.
    mp4: existsSync(exported) ? { file: exported, sha256: sha256File(exported), bytes: statSync(exported).size } : null,
    generatedFrom: sceneGeneratedFrom(dir),
    // The criteria as this video shows them (id, text, title) and this review's identity: deliverable compares the first with
    // demo.json, and a verdict stamped with another reviewId judged another video.
    criteria: criteriaFingerprint(demo),
    reviewId: randomUUID(),
    source: opts.mp4 === undefined ? 'page' : 'mp4',
    duration: info.duration,
    scenes: info.scenes.map(s => ({ name: s.name, start: r2(s.start), dur: r2(s.dur) })),
    sheets: plan.sheets.map(s => ({ file: s.file, scene: s.scene, times: s.times, why: 'sheet: six frames spread over the scene' })),
    // What a frame name means: a verifier must not read a cursor still travelling in a before frame as a mis-click.
    legend: FRAME_LEGEND,
    frames: plan.frames.map(f => ({ file: `frames/${f.file}`, scene: f.scene, t: f.t, sceneT: f.sceneT, why: f.why, ...(f.phase === undefined ? {} : { phase: f.phase }), ...(f.clipT === undefined ? {} : { clipT: f.clipT }), ...(f.label ? { label: f.label } : {}) })),
    transcript: 'transcript.md',
    demo: 'demo.json',
    clips: 'clips.json',
  };
  writeFileSync(join(out, 'review.json'), `${JSON.stringify(manifest, null, 2)}\n`);
  return { dir: out, frames: plan.frames.length, sheets: plan.sheets.length, seconds: (performance.now() - started) / 1000 };
}

/** explain review <dir> [--from-mp4] [--out <mp4>]: write <dir>/review/ and print its path. Returns the exit code. */
export async function reviewCommand(positional: string[], flags: Record<string, string | true>): Promise<number> {
  try {
    const dirArg = positional[0];
    if (!dirArg) { throw new DemoUsageError('review needs the explainer folder'); }
    const dir = resolve(dirArg);
    if (!existsSync(dir)) { throw new DemoUsageError(`explainer folder not found: ${dir}`); }
    let mp4: string | undefined;
    if (flags['from-mp4'] === true) {
      if (!existsSync(join(dir, 'scene.js'))) { throw new DemoError(`no scene.js in ${dir}; run: explain demo <dir>`); }
      const { ensureBuilt, resolveOut, resolveTarget } = await import('./index.ts');
      const target = resolveTarget(dir);
      mp4 = resolveOut(flags.out, target, await ensureBuilt(target, undefined));
    }
    const r = await reviewDemo(dir, { mp4, out: typeof flags.out === 'string' ? flags.out : undefined, allowHandScene: flags['allow-hand-scene'] === true });
    console.error(`${r.sheets} sheets and ${r.frames} frames in ${r.seconds.toFixed(1)} s`);
    console.log(r.dir);
    return 0;
  }
  catch (e) {
    const message = e instanceof Error ? e.message : String(e);
    if (e instanceof DemoUsageError) {
      console.error(`explain: ${message}\nRun with --help for usage.`);
      return 2;
    }
    console.error(`explain: ${message}`);
    return 1;
  }
}
