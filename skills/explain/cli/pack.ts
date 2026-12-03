// explain pack: everything a cloud session needs to record and render a release demo, in <dir>/render-pack/.
// It holds no secret: demo.json and the flows name environment variables, a storage file with cookie or localStorage
// values stays out, and a final scan fails the pack when the value of a variable the demo names appears in any file.
import type { AudioConfig } from './audio.ts';
import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { basename, dirname, isAbsolute, join, relative, resolve } from 'node:path';
import { resolveAudio } from './audio.ts';
import { DemoError, DemoUsageError, loadDemo } from './demo.ts';
import { planVoice } from './voice.ts';

/** A value shorter than this is not scanned for: it would match unrelated text. */
export const MIN_SCANNED_VALUE = 3;

export interface PackResult {
  dir: string
  files: string[]
  envNames: string[]
  /** Storage files left out because they hold cookies or localStorage values (path relative to the explainer folder). */
  skippedStorage: string[]
  voiceClips: number
}

type Json = Record<string, unknown>;
const isObject = (v: unknown): v is Json => typeof v === 'object' && v !== null && !Array.isArray(v);

/** Every environment variable NAME a flow's JSON uses: valueEnv, textEnv and the values of headersEnv. */
export function flowEnvNames(raw: unknown, into = new Set<string>()): Set<string> {
  if (Array.isArray(raw)) { raw.forEach(v => flowEnvNames(v, into)); }
  else if (isObject(raw)) {
    for (const [k, v] of Object.entries(raw)) {
      if ((k === 'valueEnv' || k === 'textEnv') && typeof v === 'string') { into.add(v); }
      else if (k === 'headersEnv' && isObject(v)) { Object.values(v).forEach(n => typeof n === 'string' && into.add(n)); }
      else { flowEnvNames(v, into); }
    }
  }
  return into;
}

/** True when a Playwright storageState holds a cookie or a localStorage entry, or cannot be read as one. */
export function storageHasValues(text: string): boolean {
  let raw: unknown;
  try { raw = JSON.parse(text); }
  catch { return true; }
  if (!isObject(raw)) { return true; }
  if (Array.isArray(raw.cookies) && raw.cookies.length > 0) { return true; }
  return Array.isArray(raw.origins) && raw.origins.some(o => !isObject(o) || (Array.isArray(o.localStorage) && o.localStorage.length > 0));
}

function listFiles(dir: string, base = dir): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap(e => e.isDirectory() ? listFiles(join(dir, e.name), base) : [relative(base, join(dir, e.name))]).sort();
}

/** The files of `pack` that contain the value of one of `names` (set in `env`), as "file (NAME)". Never returns a value. */
export function scanPack(pack: string, names: string[], env: Record<string, string | undefined>): string[] {
  const values = names.flatMap(n => (env[n] !== undefined && env[n].length >= MIN_SCANNED_VALUE ? [{ n, v: Buffer.from(env[n]) }] : []));
  if (values.length === 0) { return []; }
  const hits: string[] = [];
  for (const f of listFiles(pack)) {
    const bytes = readFileSync(join(pack, f));
    for (const { n, v } of values) {
      if (bytes.includes(v)) { hits.push(`${f} (${n})`); }
    }
  }
  return hits;
}

/** The narration clips (<key>.wav) of this video that the voice cache holds; `wanted` counts all its lines. */
async function voiceFiles(dir: string): Promise<{ wavs: string[], wanted: number, provider?: string }> {
  const scene = join(dir, 'scene.js');
  if (!existsSync(scene)) { return { wavs: [], wanted: 0 }; }
  try {
    let cfg: AudioConfig = {};
    try { cfg = JSON.parse(readFileSync(join(dir, 'explain.json'), 'utf8')) as AudioConfig; }
    catch { /* no config: defaults */ }
    const a = await resolveAudio(scene, {}, cfg);
    if (!a.voice || a.cues.length === 0) { return { wavs: [], wanted: 0 }; }
    const entries = planVoice(a.cues, a.voice);
    const keys = new Map(entries.map(e => [e.key, e]));
    return { wavs: [...keys.values()].filter(e => existsSync(e.wav)).map(e => e.wav), wanted: keys.size, provider: a.voice.provider };
  }
  catch { return { wavs: [], wanted: 0 }; }
}

interface BriefInput {
  name: string
  title: string
  envNames: string[]
  host: string | null
  localUrl: boolean
  hasScene: boolean
  voice: { clips: number, wanted: number, provider?: string }
  skippedStorage: string[]
  flows: string[]
}

/** Template tag: Ç in the literal parts is a backtick of the Markdown, so the text can hold both without escapes. */
const md = (s: TemplateStringsArray, ...v: unknown[]): string => s.reduce((a, x, i) => a + x.replaceAll('Ç', '`') + (i < v.length ? String(v[i]) : ''), '');

/** RENDER.md: the brief a cloud session follows. */
export function renderBrief(b: BriefInput): string {
  const sceneLine = b.hasScene ? md`Çscene.jsÇ travels in the pack only as a starting point: the scene bakes the clip times and rects, so run this step after every record; it writes the scene again from the new clips.` : 'There is no scene.js yet: this step writes it.';
  const voiceLines = b.voice.clips > 0
    ? [
        md`The narration clips of this video (${b.voice.clips} of ${b.voice.wanted}, voice ${b.voice.provider}) travel in Çrender-pack/voice/Ç. Point the voice cache at them before every build:`,
        '',
        md`ÇÇÇsh`,
        'export EXPLAIN_VOICE_DIR=render-pack/voice',
        md`ÇÇÇ`,
        '',
        b.voice.clips < b.voice.wanted ? md`${b.voice.wanted - b.voice.clips} line(s) have no clip: the build names them. Generate them (Çvoice planÇ, then the voice provider) or build with Ç--voice noneÇ and say so in the delivery.` : 'Every line has its clip: nothing to generate.',
      ]
    : b.voice.wanted > 0
      ? [md`The scenes have narration (${b.voice.wanted} lines) but no clip travels with the pack. Run Çexplain voice plan "$DIR"Ç and generate the clips with the connector the session has; Kokoro needs a 2 GB install, avoid it here. With neither, build with Ç--voice noneÇ and say the video is silent.`]
      : ['No voice is configured for this video: skip this step. The video is silent (sound effects only).'];
  return [
    md`# Render pack: ${b.title}`,
    '',
    md`This folder (Çrender-pack/Ç) is a brief for a cloud session: record a release demo on a preview deploy, render the video, check it and deliver it. It holds the criteria (Çdemo.jsonÇ), ${b.flows.length} flow file(s) and no secret: every credential is an environment variable that the environment provides.`,
    '',
    '## Environment',
    '',
    md`- **Tools**: Bun, a full Google Chrome or Chromium (the Playwright headless shell is refused by Çexplain exportÇ), ÇffmpegÇ (for Çreview --from-mp4Ç).`,
    md`- **Skill**: Çbunx skills add upex-galaxy/agentic-user-skills --skill explain -gÇ`,
    b.host ? md`- **Network**: the session must reach the preview host Ç${b.host}Ç (a Custom allowlist that adds it).` : '- **Network**: the demo runs on a local or file URL; no host to allow.',
    '- **Variables** (names only; the values live in the cloud environment):',
    ...(b.envNames.length > 0 ? b.envNames.map(n => md`  - Ç${n}Ç`) : ['  - none: the demo names no environment variable.']),
    ...(b.localUrl ? ['', md`- **Local app**: ÇurlÇ in Çdemo.jsonÇ is a path on the machine that wrote the pack, and it is not in the pack. Put the app at that path, or change ÇurlÇ to the preview URL before recording.`] : []),
    ...(b.skippedStorage.length > 0
      ? ['', '## Provided by the cloud environment', '', 'These storage files hold cookies or localStorage values, so they were left out. Create each one (a Playwright storageState) at the path shown, relative to the explainer folder, before step 1:', '', ...b.skippedStorage.map(f => md`- Ç${f}Ç`)]
      : []),
    '',
    '## Steps',
    '',
    md`Run from the folder that contains Çrender-pack/Ç. ÇDIRÇ is the explainer folder; every command below uses it.`,
    '',
    md`ÇÇÇsh`,
    'SKILL=$(ls -d ~/.agents/skills/explain ~/.claude/skills/explain 2>/dev/null | head -1)',
    'explain() { bun "$SKILL/cli/index.ts" "$@"; }',
    `DIR="$HOME/explainers/${b.name.replace(/["$`\\]/g, '\\$&')}"`,
    'mkdir -p "$DIR"',
    'cp -R render-pack/. "$DIR"/ && rm -rf "$DIR/voice" "$DIR/RENDER.md"',
    md`ÇÇÇ`,
    '',
    md`1. Record every criterion on the preview: Çexplain record "$DIR"Ç. A failing step names itself: do not edit the flow to hide a bug of the app; report it. An app error in the warnings is news for the owner, never something to edit out.`,
    md`2. Write the scene, always after record: Çexplain demo "$DIR"Ç. ${sceneLine}`,
    md`3. Voice. ${voiceLines[0]}`,
    ...voiceLines.slice(1),
    md`4. Build, check and export: Çexplain build "$DIR"Ç, Çexplain check "$DIR"Ç and Çexplain export "$DIR"Ç. Check must show no error; export refuses a headless shell.`,
    md`5. Take the review material from the exported MP4: Çexplain review "$DIR" --from-mp4Ç.`,
    md`6. Run the verifier gate described in Ç$SKILL/references/verifiers.mdÇ on Ç$DIR/reviewÇ: up to 3 rounds of fix, export, review. After round 3, deliver the video marked "did not pass the video review" with every open finding listed first.`,
    md`7. Write the proof list: Çexplain demo "$DIR" --evidenceÇ (it writes Çevidence.mdÇ with the minute each criterion is proven).`,
    '',
    '## Deliver',
    '',
    'The MP4 never travels through git and is never attached to a pull request. The session prepares the delivery, publishes it with the tool it has and records the result:',
    '',
    md`ÇÇÇsh`,
    'explain deliver "$DIR" --to loom   # or: artifact, slack, local, other',
    md`ÇÇÇ`,
    '',
    md`- ÇdeliverÇ checks the folder, compresses the MP4 and writes Ç$DIR/delivery/Ç (the player page, the video, Çdelivery.jsonÇ and Çdelivery.mdÇ). It prints the next steps for the destination.`,
    md`- Publish with the destination's tool. Loom: ask the person for the visibility first, then use the Loom connector (the file goes up with curl, never through the model). With no connector in the session, use Ç--to localÇ and say where the files are. A claude.ai artifact is private and only the person can share it.`,
    md`- Then record it: Çexplain receipt "$DIR" --url <url> --to loom --visibility "<what the person chose>"Ç.`,
    '',
    md`Reply with the link, the text of Çevidence.mdÇ and of Çdelivery.mdÇ, the gate verdict with its minor findings and the recording warnings. Delivering the video approves nothing, and the session never approves.`,
    '',
  ].join('\n');
}

/** Write <dir>/render-pack/ (replacing an older one). Throws, leaving no pack, when demo.json is invalid or a secret value appears in it. */
export async function packDemo(dir: string, opts: { env?: Record<string, string | undefined> } = {}): Promise<PackResult> {
  const env = opts.env ?? process.env;
  const root = resolve(dir);
  const demo = loadDemo(root);
  const pack = join(root, 'render-pack');
  const inside = (p: string) => { const r = relative(root, p); return r !== '' && !r.startsWith('..') && !isAbsolute(r); };
  const names = new Set<string>(Object.values(demo.auth?.headersEnv ?? {}));
  const flows: string[] = [];
  const rewrites = new Map<string, string>(); // flow -> storage basename
  const placements = new Set<string>(); // where the cloud environment must place an outside storage file
  const storage = new Map<string, string>(); // absolute path -> why it is needed
  let demoStorage: string | undefined;
  if (demo.auth?.storage !== undefined && !inside(isAbsolute(demo.auth.storage) ? demo.auth.storage : join(root, demo.auth.storage))) {
    demoStorage = basename(demo.auth.storage);
    placements.add(demoStorage);
  }
  else if (demo.auth?.storage !== undefined) { storage.set(isAbsolute(demo.auth.storage) ? demo.auth.storage : join(root, demo.auth.storage), 'demo.json'); }
  for (const c of demo.criteria) {
    if (isAbsolute(c.flow) || !inside(resolve(root, c.flow))) { throw new DemoError(`criterion ${c.id}: the flow "${c.flow}" must be a path inside the explainer folder, so the pack can carry it`); }
    flows.push(c.flow);
    const raw = JSON.parse(readFileSync(join(root, c.flow), 'utf8')) as unknown;
    flowEnvNames(raw, names);
    if (isObject(raw) && typeof raw.storage === 'string' && !inside(resolve(root, dirname(c.flow), raw.storage))) {
      // Outside the folder: the cloud has no such path. The packed flow names the basename, placed beside the flow.
      rewrites.set(c.flow, basename(raw.storage));
      placements.add(join(dirname(c.flow), basename(raw.storage)));
    }
    else if (isObject(raw) && typeof raw.storage === 'string' && !storage.has(resolve(root, dirname(c.flow), raw.storage))) { storage.set(resolve(root, dirname(c.flow), raw.storage), c.flow); }
  }

  rmSync(pack, { recursive: true, force: true });
  mkdirSync(pack, { recursive: true });
  try {
    const put = (rel: string, from: string) => { mkdirSync(dirname(join(pack, rel)), { recursive: true }); copyFileSync(from, join(pack, rel)); };
    if (demoStorage === undefined) { put('demo.json', join(root, 'demo.json')); }
    else {
      const raw = JSON.parse(readFileSync(join(root, 'demo.json'), 'utf8')) as { auth: { storage: string } };
      raw.auth.storage = demoStorage;
      writeFileSync(join(pack, 'demo.json'), `${JSON.stringify(raw, null, 2)}\n`);
    }
    for (const f of flows) {
      const to = rewrites.get(f);
      if (to === undefined) { put(f, join(root, f)); continue; }
      const raw = JSON.parse(readFileSync(join(root, f), 'utf8')) as { storage: string };
      raw.storage = to;
      mkdirSync(dirname(join(pack, f)), { recursive: true });
      writeFileSync(join(pack, f), `${JSON.stringify(raw, null, 2)}\n`);
    }
    const skippedStorage: string[] = [...placements];
    for (const abs of storage.keys()) {
      const rel = relative(root, abs);
      if (!existsSync(abs) || !statSync(abs).isFile() || storageHasValues(readFileSync(abs, 'utf8'))) { skippedStorage.push(rel); }
      else { put(rel, abs); }
    }
    for (const f of ['scene.js', 'explain.json']) { if (existsSync(join(root, f))) { put(f, join(root, f)); } }
    const voice = await voiceFiles(root);
    for (const wav of voice.wavs) { put(join('voice', wav.split('/').pop()!), wav); }

    const envNames = [...names].sort();
    const url = demo.url;
    const remote = /^https?:\/\//i.test(url);
    writeFileSync(join(pack, 'RENDER.md'), renderBrief({
      name: root.split('/').pop()!,
      title: demo.title,
      envNames,
      host: remote ? new URL(url).host : null,
      localUrl: !remote && !/^file:/i.test(url),
      hasScene: existsSync(join(root, 'scene.js')),
      voice: { clips: voice.wavs.length, wanted: voice.wanted, provider: voice.provider },
      skippedStorage: skippedStorage.sort(),
      flows,
    }));

    const hits = scanPack(pack, envNames, env);
    if (hits.length > 0) { throw new DemoError(`a secret value is in the pack, so it was deleted: ${hits.join(', ')}. Replace it with the variable name in the flow or demo.json.`); }
    return { dir: pack, files: listFiles(pack), envNames, skippedStorage, voiceClips: voice.wavs.length };
  }
  catch (e) {
    rmSync(pack, { recursive: true, force: true });
    throw e;
  }
}

/** explain pack <dir>: write <dir>/render-pack/ and print its path. Returns the exit code. */
export async function packCommand(positional: string[], _flags: Record<string, string | true> = {}): Promise<number> {
  try {
    const dirArg = positional[0];
    if (!dirArg) { throw new DemoUsageError('pack needs the explainer folder'); }
    const dir = resolve(dirArg);
    if (!existsSync(dir)) { throw new DemoUsageError(`explainer folder not found: ${dir}`); }
    const r = await packDemo(dir);
    for (const f of r.skippedStorage) { console.error(`explain: warning: ${f} holds cookies or localStorage values: left out of the pack; the cloud environment must provide it`); }
    console.error(`${r.files.length} files, ${r.envNames.length} environment variable name(s), ${r.voiceClips} voice clip(s)`);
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
