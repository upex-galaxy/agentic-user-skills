import type { Deliverable } from './demo.ts';
// explain deliver / receipt: the delivery of a release-demo video. `deliver <dir>` checks that the folder is deliverable,
// compresses the exported MP4 to the size its destination takes, and writes <dir>/delivery/: video.mp4, an index.html
// player with one chapter per criterion, delivery.json (the receipt, schema v1) and delivery.md (the block a pull
// request carries). Publishing is not done here: the agent or the person does it with the destination's tool, then
// `receipt <dir> --url ...` fills the receipt in. Nothing is ever deleted.
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readdirSync, readFileSync, renameSync, statSync, writeFileSync } from 'node:fs';
import { basename, join, relative, resolve } from 'node:path';
import { exportVideo } from './export.ts';
import { inspectPage } from './headless.ts';

export class DeliverError extends Error {}
/** Exit code 2: the command line is wrong. */
export class DeliverUsageError extends Error {}

export const DESTINATIONS = ['artifact', 'loom', 'slack', 'local', 'other'] as const;
export type Destination = typeof DESTINATIONS[number];
export type CriterionState = 'Cumple' | 'Revisar';
export type TotalState = CriterionState | 'No pasó la revisión del video';
/** The machine code of each total state (the receipt's stateCode). Stable: a code is never renamed, whatever the words say. */
export const STATE_CODES = { 'Cumple': 'meets', 'Revisar': 'needs-review', 'No pasó la revisión del video': 'video-review-failed' } as const satisfies Record<TotalState, string>;
export type StateCode = typeof STATE_CODES[TotalState];

/** Largest file a claude.ai Artifact page carries, with a margin under the 15 MB limit. */
export const ARTIFACT_MAX_BYTES = 14 * 1024 * 1024;
const MB = 1024 * 1024;
/** A path as a shell word: left alone when it is plain, else in single quotes. */
export const shq = (p: string) => /^[\w@%+=:,./-]+$/.test(p) ? p : `'${p.replace(/'/g, '\'\\\'\'')}'`;
const AUDIO_BITRATE = 160e3; // what the exporter's audio track takes (cli/export.ts)

export interface DeliveryCriterion {
  id: string
  text: string
  state: CriterionState
  /** mm:ss in the final video, or null when the proof was cut. */
  minute: string | null
  /** Seconds of the proof in the final video. */
  t: number | null
}

/** What cli/demo.ts says about a folder: whether it can be delivered and, if so, what the video proves. */
export interface DeliveryState {
  ok: boolean
  /** When not ok: one message per problem, each naming what to run. */
  problems: string[]
  title: string
  lang: 'es' | 'en'
  commit: { repo?: string, sha: string } | null
  preview: string
  recordedAt: { from: string, to: string } | null
  criteria: DeliveryCriterion[]
  warnings: string[]
  /** The verifier gate (cli/demo.ts readGate): passed, the highest round and the open findings. */
  gate: Gate
}

/** `rounds` is the count review recorded (round-N in the verdict names), or null when it recorded none. */
export interface Gate { passed: boolean, rounds: number | null, open: string[] }

export interface Receipt {
  kind: 'explain-release-demo'
  version: 1
  lang: 'es' | 'en'
  title: string
  url: string | null
  destination: Destination
  shared: boolean
  visibility: string | null
  commit: { repo?: string, sha: string } | null
  preview: string
  recordedAt: { from: string, to: string } | null
  deliveredAt: string | null
  video: { file: string, bytes: number, sha256: string, seconds: number | null, height: number, compressor: 'ffmpeg' | 'webcodecs' }
  /** The exported MP4 that was compressed (basename and sha256 of the file before compression). */
  source: { file: string, sha256: string, bytes: number }
  /** The review it was delivered against: the sha256 of review/review.json and of the MP4 that review recorded. */
  review: { manifestSha256: string, mp4Sha256: string | null }
  criteria: DeliveryCriterion[]
  state: TotalState
  /** STATE_CODES[state]. Absent in a receipt written before the field existed. */
  stateCode?: StateCode
  gate: Gate
  warnings: string[]
}

// ---------------------------------------------------------------------------
// Pure rules
// ---------------------------------------------------------------------------

/** The total state: failed video review when the gate did not pass, review when any criterion needs it, else met. */
export function totalState(criteria: DeliveryCriterion[], gate: Gate): TotalState {
  if (!gate.passed) { return 'No pasó la revisión del video'; }
  return criteria.length > 0 && criteria.every(c => c.state === 'Cumple') ? 'Cumple' : 'Revisar';
}

/**
 * A receipt belongs to one commit. It is current when the pull request's head is that commit, or when both commits hold
 * the same tree (an empty commit on top, a reworded message). demo.json takes a 7 to 40 character sha, so two shas match
 * when one starts with the other (each at least 7 hex characters). explain runs no git: whoever has the repository
 * compares the trees (`git diff --quiet <commit.sha> <head>`) and passes `sameTree`. Left out, or anything but true, it
 * does not count.
 */
export function receiptIsCurrent(receipt: Pick<Receipt, 'commit'>, headSha: string, sameTree?: boolean): boolean {
  if (receipt.commit === null) { return false; }
  const a = receipt.commit.sha.trim().toLowerCase();
  const b = headSha.trim().toLowerCase();
  if (!/^[0-9a-f]{7,40}$/.test(a) || !/^[0-9a-f]{7,40}$/.test(b)) { return false; }
  return a.startsWith(b) || b.startsWith(a) || sameTree === true;
}

/** The most bytes a destination takes; Infinity for the ones without a limit. --max-mb can lower the budget, never raise an artifact above its 14 MB. */
export function budgetBytes(to: Destination, maxMb?: number): number {
  const cap = to === 'artifact' ? ARTIFACT_MAX_BYTES : Number.POSITIVE_INFINITY;
  return maxMb === undefined ? cap : Math.min(cap, Math.round(maxMb * MB));
}

/** The message for a video over its budget; the budget is shown with the decimals a small --max-mb needs. */
export function overBudget(bytes: number, budget: number, where: string): string {
  const mb = (n: number) => n >= 10 * MB ? (n / MB).toFixed(0) : (n / MB).toFixed(n >= MB ? 1 : 3);
  return `the video is ${(bytes / MB).toFixed(1)} MB ${where}, over the ${mb(budget)} MB this destination takes: publish it with Loom (--to loom) or as a local file`;
}

export interface Rendition { height: 1080 | 720, bytes: number, fits: boolean }

/**
 * Pick the rendition for a budget: 1080p when it fits, else 720p, else 720p with a warning that recommends Loom.
 * `encode` writes the video at that height and returns its size; a budget without limit encodes once at 1080p.
 */
export async function chooseRendition(budget: number, encode: (height: 1080 | 720) => Promise<number>): Promise<{ height: 1080 | 720, bytes: number, warning: string | null }> {
  const first = await encode(1080);
  if (first <= budget) { return { height: 1080, bytes: first, warning: null }; }
  const second = await encode(720);
  if (second <= budget) { return { height: 720, bytes: second, warning: null }; };
  return { height: 720, bytes: second, warning: overBudget(second, budget, 'at 720p') };
}

/** The bitrate (bits per second) that makes a video of `seconds` fit `budget` bytes, with a 8 % margin for the container and the audio. */
export function bitrateFor(budget: number, seconds: number): number {
  if (!Number.isFinite(budget)) { return 5e6; }
  return Math.max(200e3, Math.floor((budget * 8 * 0.92) / Math.max(1, seconds) - AUDIO_BITRATE));
}

const MARK_OPEN = (sha: string) => `<!-- explain:release-demo v1 sha=${sha} -->`;
const MARK_CLOSE = '<!-- /explain:release-demo -->';
const BLOCK = /<!-- explain:release-demo v1 sha=[^\s>]* -->[\s\S]*?<!-- \/explain:release-demo -->/;

const WORDS = {
  es: { title: 'Video de la release demo', pending: '(sin publicar)', state: 'estado', commit: 'commit', noCommit: 'sin commit: no se puede ligar a un commit de un PR', notShared: 'enlace sin compartir: falta que la persona lo comparta y confirme que lo pueden abrir (receipt --shared)', crit: 'Criterio', minute: 'Minuto', st: 'Estado', preview: 'Preview', recorded: 'Grabado', delivered: 'Entregado', gate: 'Revisión del video', gateOk: 'pasó', gateNo: 'no pasó', rounds: 'rondas', open: 'Hallazgos abiertos', none: 'ninguno', warnings: 'Avisos de la grabación', chapters: 'Capítulos', literal: 'Texto literal', from: 'a' },
  en: { title: 'Release demo video', pending: '(not published yet)', state: 'state', commit: 'commit', noCommit: 'no commit: it cannot be tied to a pull request commit', notShared: 'link not shared yet: the person must share it and confirm the reviewers can open it (receipt --shared)', crit: 'Criterion', minute: 'Minute', st: 'State', preview: 'Preview', recorded: 'Recorded', delivered: 'Delivered', gate: 'Video review', gateOk: 'passed', gateNo: 'did not pass', rounds: 'rounds', open: 'Open findings', none: 'none', warnings: 'Recording warnings', chapters: 'Chapters', literal: 'Literal text', from: 'to' },
} as const;
/** The word a person reads for a state. The stored values are the Spanish ones, whatever the video's language. */
export const stateWord = (s: string, lang: 'es' | 'en') => lang === 'es' ? s : s === 'Cumple' ? 'Meets' : s === 'Revisar' ? 'Review' : 'Did not pass the video review';
/** Text that goes into delivery.md or the page: one line, no table pipe, and no HTML comment marker (it would break the PR block). */
const neutral = (s: string) => s.replace(/<!--/g, '&lt;!--').replace(/-->/g, '--&gt;');
const cell = (s: string) => neutral(s.replace(/\|/g, '/').replace(/\s+/g, ' ').trim());
const oneLine = (s: string) => s.replace(/\s+/g, ' ').trim();
const day = (iso: string | null) => (iso ?? '').slice(0, 10);

/** delivery.md: the block a pull request carries, between stable markers. */
export function deliveryBlock(r: Receipt): string {
  const w = WORDS[r.lang];
  const sha = cell(r.commit?.sha ?? 'none').replace(/\s/g, '');
  // The URL stays out of the block until the person confirms it opens for the reviewers (shared), for every destination.
  const link = r.url !== null && r.shared ? cell(r.url) : r.url === null ? w.pending : w.notShared;
  return [
    MARK_OPEN(sha),
    `**${w.title}:** ${link} · ${w.state}: ${stateWord(r.state, r.lang)} · ${r.commit ? `${w.commit} ${cell(r.commit.sha.slice(0, 7))}` : w.noCommit} · ${day(r.deliveredAt ?? r.recordedAt?.to ?? null)}`,
    '',
    `| ${w.crit} | ${w.minute} | ${w.st} |`,
    '| --- | --- | --- |',
    ...r.criteria.map(c => `| ${cell(c.id)} ${cell(c.text)} | ${c.minute ?? '-'} | ${stateWord(c.state, r.lang)} |`),
    MARK_CLOSE,
    '',
  ].join('\n');
}

/** Put a block into a PR body: replaces an existing marked block (never accumulates), else goes on top. Idempotent. */
export function replaceBlock(body: string, block: string): string {
  const clean = block.trimEnd();
  if (BLOCK.test(body)) { return body.replace(BLOCK, () => clean); }
  return `${clean}\n\n${body}`;
}

// ---------------------------------------------------------------------------
// Receipt file
// ---------------------------------------------------------------------------

export const receiptFile = (dir: string) => join(dir, 'delivery.json');

/** Parse and check a receipt; the message names the first thing wrong. */
export function parseReceipt(text: string): Receipt {
  let raw: unknown;
  try { raw = JSON.parse(text); }
  catch { throw new DeliverError('delivery.json is not valid JSON; run deliver again'); }
  const r = raw as Partial<Receipt> | null;
  if (typeof r !== 'object' || r === null || r.kind !== 'explain-release-demo') { throw new DeliverError('delivery.json is not an explain release-demo receipt (kind)'); }
  if (r.version !== 1) { throw new DeliverError(`delivery.json has version ${String(r.version)}; this build reads version 1`); }
  if (!DESTINATIONS.includes(r.destination as Destination)) { throw new DeliverError('delivery.json has an unknown destination'); }
  if (typeof r.shared !== 'boolean' || !Array.isArray(r.criteria) || typeof r.video !== 'object' || r.video === null || typeof r.source !== 'object' || r.source === null || typeof r.review !== 'object' || r.review === null || (r.url !== null && typeof r.url !== 'string')) {
    throw new DeliverError('delivery.json is malformed (url, shared, criteria, video, source or review: a receipt from an older build has no source hash); run deliver again');
  }
  if (r.stateCode !== undefined && r.stateCode !== STATE_CODES[r.state as TotalState]) {
    throw new DeliverError(`delivery.json says stateCode ${JSON.stringify(r.stateCode)}, which does not match its state ${JSON.stringify(r.state)}; run deliver again`);
  }
  return r as Receipt;
}

// ---------------------------------------------------------------------------
// The delivery page
// ---------------------------------------------------------------------------

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/** delivery/index.html: self-contained (inline style and script), the video beside it as video.mp4. Works from file:// and as an artifact. */
export function deliveryPage(r: Receipt): string {
  const w = WORDS[r.lang];
  const clock = (t: string | null) => t ?? '-';
  // A fragment, not a whole document: claude.ai wraps an artifact in its own skeleton, and a browser opening the file
  // from disk adds the missing html, head and body itself. Colors are tokens so the page follows the viewer's theme.
  const open = r.gate.open.length;
  return [
    `<title>${esc(r.title)}</title>`,
    '<meta name="claude:viewport-fit-sides" content="cover">',
    '<meta name="viewport" content="width=device-width, initial-scale=1">',
    '<style>',
    '/* One evidence column: the video first, then chapters, criteria, the gate and provenance. */',
    ':root{--bg:#fbfbfa;--fg:#1d2126;--muted:#5d6670;--line:#dfe2e6;--link:#1f5fa8;--ok:#17692f;--warn:#a4380f;--panel:#f1f2f3}',
    '@media (prefers-color-scheme:dark){:root:not([data-theme="light"]){--bg:#15181b;--fg:#e8eaed;--muted:#a3abb4;--line:#2e343a;--link:#8cbcf2;--ok:#6fcf8b;--warn:#f0a07a;--panel:#1d2125;color-scheme:dark}}',
    ':root[data-theme="dark"]{--bg:#15181b;--fg:#e8eaed;--muted:#a3abb4;--line:#2e343a;--link:#8cbcf2;--ok:#6fcf8b;--warn:#f0a07a;--panel:#1d2125;color-scheme:dark}',
    'body{background:var(--bg);color:var(--fg);font:16px/1.55 system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;margin:0}',
    'main{max-width:960px;margin:0 auto;padding-block:24px 40px;padding-left:max(16px,env(safe-area-inset-left,0px));padding-right:max(16px,env(safe-area-inset-right,0px));display:flex;flex-direction:column;gap:20px}',
    'h1{font-size:1.5rem;line-height:1.25;margin:0;text-wrap:balance}h2{font-size:1.05rem;margin:0 0 8px}',
    '.meta{color:var(--muted);font-size:.9rem;margin:0;font-variant-numeric:tabular-nums}',
    '.state{font-weight:600}.ok{color:var(--ok)}.warn{color:var(--warn)}',
    'video{display:block;width:100%;max-width:100%;aspect-ratio:16/9;background:#000;border-radius:6px}',
    'ol{margin:0;padding-left:22px}a{color:var(--link)}a:focus-visible{outline:2px solid var(--link);outline-offset:2px}',
    '.scroll{overflow-x:auto}table{border-collapse:collapse;width:100%;font-size:.95rem}',
    'th,td{border-bottom:1px solid var(--line);text-align:left;padding:8px;vertical-align:top}th{color:var(--muted);font-weight:600}',
    'td.num{font-variant-numeric:tabular-nums;white-space:nowrap}',
    'details{background:var(--panel);border-radius:6px;padding:10px 12px}summary{cursor:pointer}details ul{margin:8px 0 0;padding-left:20px;color:var(--muted);font-size:.92rem}',
    '</style>',
    `<main lang="${r.lang}">`,
    '<header>',
    `<h1>${esc(r.title)}</h1>`,
    `<p class="meta"><span class="state ${r.state === 'Cumple' ? 'ok' : 'warn'}">${esc(stateWord(r.state, r.lang))}</span> · ${r.commit ? `${w.commit} ${esc(r.commit.sha.slice(0, 7))}${r.commit.repo ? ` (${esc(r.commit.repo)})` : ''}` : esc(w.noCommit)} · ${esc(day(r.deliveredAt ?? r.recordedAt?.to ?? null))}</p>`,
    '</header>',
    '<video id="v" controls preload="metadata" src="video.mp4"></video>',
    `<section><h2>${w.chapters}</h2><ol>`,
    ...r.criteria.map(c => c.t === null
      ? `<li>${esc(c.id)}: ${esc(oneLine(c.text))}</li>`
      : `<li><a href="#v" data-t="${c.t}">${clock(c.minute)} · ${esc(c.id)}: ${esc(oneLine(c.text))}</a></li>`),
    '</ol></section>',
    `<section><h2>${w.crit}</h2><div class="scroll"><table><thead><tr><th>ID</th><th>${w.literal}</th><th>${w.minute}</th><th>${w.st}</th></tr></thead><tbody>`,
    ...r.criteria.map(c => `<tr><td>${esc(c.id)}</td><td>${esc(c.text)}</td><td class="num">${clock(c.minute)}</td><td class="state ${c.state === 'Cumple' ? 'ok' : 'warn'}">${esc(stateWord(c.state, r.lang))}</td></tr>`),
    '</tbody></table></div></section>',
    `<section><h2>${w.gate}</h2><p class="meta">${r.gate.passed ? w.gateOk : w.gateNo} · ${r.gate.rounds === null ? '' : ` · ${w.rounds}: ${r.gate.rounds}`}</p>`,
    ...(open > 0 ? [`<details><summary>${w.open}: ${open}</summary><ul>`, ...r.gate.open.map(o => `<li>${esc(o)}</li>`), '</ul></details>'] : [`<p class="meta">${w.open}: ${w.none}</p>`]),
    '</section>',
    ...(r.warnings.length > 0 ? [`<section><h2>${w.warnings}</h2><ul>`, ...r.warnings.map(o => `<li>${esc(o)}</li>`), '</ul></section>'] : []),
    `<p class="meta">${w.preview}: ${esc(r.preview)}<br>${w.recorded}: ${r.recordedAt ? `${esc(r.recordedAt.from)} ${w.from} ${esc(r.recordedAt.to)}` : '-'}<br>${w.delivered}: ${esc(r.deliveredAt ?? '-')}</p>`,
    '</main>',
    '<script>',
    '(function () {',
    '  var v = document.getElementById("v");',
    '  document.addEventListener("click", function (e) {',
    '    var a = e.target.closest ? e.target.closest("a[data-t]") : null;',
    '    if (!a) { return; }',
    '    e.preventDefault();',
    '    var t = Number(a.getAttribute("data-t"));',
    '    if (isFinite(t)) { v.currentTime = t; v.scrollIntoView({ block: "center" }); v.play().catch(function () {}); }',
    '  });',
    '})();',
    '</script>',
    '',
  ].join('\n');
}

// ---------------------------------------------------------------------------
// Compression
// ---------------------------------------------------------------------------

async function run(cmd: string[]): Promise<{ code: number, err: string }> {
  const proc = Bun.spawn(cmd, { stdout: 'ignore', stderr: 'pipe' });
  const [code, err] = await Promise.all([proc.exited, new Response(proc.stderr).text()]);
  return { code, err };
}

/** libx264 crf 26 at the given height, AAC mono 64 kbps, faststart. Returns the size. */
async function encodeFfmpeg(ffmpeg: string, src: string, out: string, height: number): Promise<number> {
  const { code, err } = await run([ffmpeg, '-v', 'error', '-y', '-i', src, '-vf', `scale=-2:${height}`, '-c:v', 'libx264', '-preset', 'slow', '-crf', '26', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-ac', '1', '-b:a', '64k', '-movflags', '+faststart', out]);
  if (code !== 0 || !existsSync(out)) { throw new DeliverError(`ffmpeg failed: ${err.trim().split('\n').slice(-3).join(' ')}`); }
  return statSync(out).size;
}

/** The duration of a media file in seconds, read from ffmpeg's banner; null when it cannot be read. */
async function mediaSeconds(ffmpeg: string | null, file: string): Promise<number | null> {
  if (!ffmpeg) { return null; }
  const { err } = await run([ffmpeg, '-hide_banner', '-i', file]);
  const m = /Duration: (\d+):(\d+):(\d+(?:\.\d+)?)/.exec(err);
  return m ? Math.round((Number(m[1]) * 3600 + Number(m[2]) * 60 + Number(m[3])) * 100) / 100 : null;
}

/**
 * Without ffmpeg: render the page again with WebCodecs at the bitrate the budget allows. The exporter writes 1920x1080
 * only, so there is no 720p here: the bitrate steps down (100 %, 75 %, then 50 % of the first) until the file fits.
 * The frame rate and the preset are the folder's own (the page's fps, explain.json through ensureBuilt).
 */
async function reexport(dir: string, out: string, budget: number): Promise<{ bytes: number, seconds: number, warning: string | null }> {
  const { ensureBuilt, footageDir, resolveTarget } = await import('./index.ts');
  const target = resolveTarget(dir);
  const build = await ensureBuilt(target, undefined);
  const html = readFileSync(build.index, 'utf8');
  const { duration, fps } = await inspectPage(html, 120_000, undefined, { info: true, assetsDir: footageDir(target) });
  const first = bitrateFor(budget, duration);
  let res = { bytes: Number.POSITIVE_INFINITY };
  for (const factor of [1, 0.75, 0.5]) {
    res = await exportVideo({ html, out, duration, fps, bitrate: Math.max(100e3, Math.floor(first * factor)), assetsDir: footageDir(target) });
    if (res.bytes <= budget) { break; }
  }
  const warning = res.bytes > budget ? overBudget(res.bytes, budget, 'at 1080p (re-rendered without ffmpeg; install ffmpeg for a 720p try)') : null;
  return { bytes: res.bytes, seconds: duration, warning };
}

// ---------------------------------------------------------------------------
// deliver
// ---------------------------------------------------------------------------

export interface DeliverOptions {
  to?: Destination
  maxMb?: number
  /** The exported MP4. */
  mp4: string
  /** The --out the person gave deliver, so the printed receipt command carries it. */
  out?: string
  inspect?: (dir: string, mp4: string) => Promise<DeliveryState>
  /** Command flags handed to the deliverability check (--allow-hand-scene, --allow-app-errors). */
  flags?: Record<string, string | true>
  now?: () => Date
  /** Path of ffmpeg, or null to use the WebCodecs re-export. Default: EXPLAIN_NO_FFMPEG=1 gives null, else ffmpeg on PATH. */
  ffmpeg?: string | null
}

export interface DeliverResult { dir: string, receipt: Receipt, steps: string[] }

/** cli/demo.ts deliverable(), mapped to the receipt's vocabulary. */
export function toDeliveryState(r: Deliverable): DeliveryState {
  return {
    ok: r.ok,
    problems: r.problems,
    title: r.title,
    lang: r.lang,
    commit: r.commit === null ? null : { ...(r.commit.repo === null ? {} : { repo: r.commit.repo }), sha: r.commit.sha },
    preview: r.preview,
    recordedAt: r.recordedAt,
    criteria: r.criteria.map(c => ({ id: c.id, text: c.text, state: c.review ? 'Revisar' : 'Cumple', minute: c.minute, t: c.t })),
    warnings: r.warnings,
    gate: { passed: r.gate.passed, rounds: r.gate.rounds, open: r.gate.open },
  };
}

async function defaultInspect(dir: string, mp4: string, flags: Record<string, string | true> = {}): Promise<DeliveryState> {
  const { deliverable } = await import('./demo.ts');
  return toDeliveryState(await deliverable(dir, { allowHandScene: flags['allow-hand-scene'] === true, allowAppErrors: flags['allow-app-errors'] === true, mp4, flags }));
}

const sha256Of = (file: string) => createHash('sha256').update(readFileSync(file)).digest('hex');

/** The exported MP4 deliver compresses and the review it is delivered against: what the receipt must still match. */
export function provenance(dir: string, mp4: string): Pick<Receipt, 'source' | 'review'> {
  const review = join(dir, 'review', 'review.json');
  let reviewed: string | null = null;
  try { reviewed = ((JSON.parse(readFileSync(review, 'utf8')) as { mp4?: { sha256?: unknown } | null }).mp4?.sha256 as string | undefined) ?? null; }
  catch { reviewed = null; }
  return {
    source: { file: basename(mp4), sha256: sha256Of(mp4), bytes: statSync(mp4).size },
    review: { manifestSha256: existsSync(review) ? sha256Of(review) : '', mp4Sha256: reviewed },
  };
}

/** Problems with the MP4: missing, or older than scene.js or any clip (so it shows an older recording). */
export function mp4Problems(dir: string, mp4: string): string[] {
  if (!existsSync(mp4)) { return [`no MP4 at ${mp4}: run: explain export ${shq(dir)}`]; }
  const when = statSync(mp4).mtimeMs;
  const sources = [join(dir, 'scene.js')];
  const footage = join(dir, 'footage');
  if (existsSync(footage)) {
    for (const d of readdirSync(footage)) {
      const clip = join(footage, d, 'clip.json');
      if (existsSync(clip)) { sources.push(clip); }
    }
  }
  const newer = sources.filter(f => existsSync(f) && statSync(f).mtimeMs > when).map(f => relative(dir, f));
  return newer.length > 0 ? [`the MP4 is older than ${newer.join(', ')}: run: explain export ${shq(dir)}`] : [];
}

function dirBytes(dir: string): number {
  if (!existsSync(dir)) { return 0; }
  return readdirSync(dir, { withFileTypes: true }).reduce((n, e) => n + (e.isDirectory() ? dirBytes(join(dir, e.name)) : statSync(join(dir, e.name)).size), 0);
}

/** What to do next, per destination. */
export function nextSteps(to: Destination, dir: string, bytes: number, diskBytes: number, out?: string): string[] {
  const d = join(dir, 'delivery');
  const receipt = (extra: string) => `then record it: explain receipt ${shq(dir)} --url <url> --to ${to}${out === undefined ? '' : ` --out ${shq(out)}`}${extra}`;
  const shared = ' (add --shared only when the person confirms the reviewers can open the link: until then the PR block leaves the URL out)';
  switch (to) {
    case 'artifact':
      return [
        `The Artifact tool reads only from the working directory or the session scratchpad: copy ${shq(join(d, 'index.html'))} and ${shq(join(d, 'video.mp4'))} into a folder there, then publish with file_path <that folder>/index.html, files [{ path: "video.mp4" }], root <that folder>. Comments need no capability: the viewer offers them.`,
        'A new artifact is private and you cannot share it: tell the person to share it from Share, and wait for their "done".',
        receipt(' --shared'),
      ];
    case 'loom':
      return [
        'Ask the person which visibility the video gets (the workspace default may be public) before you upload.',
        `With the Rovo Loom connector: createLoomObjectUpload (size ${bytes} bytes), upload the file ${shq(join(d, 'video.mp4'))} with curl from the shell (the bytes never pass through the model), then publishLoomObject.`,
        receipt(' --visibility "<what the person chose>"') + shared,
      ];
    case 'slack':
      return [
        'Slack takes the link only: the connector cannot upload files. Publish with artifact or loom first, or ask the person to upload the MP4 by hand, then send the link to the channel.',
        receipt('') + shared,
      ];
    case 'other':
      return [`Ask the person where to publish ${shq(join(d, 'video.mp4'))} (or ${join(d, 'index.html')} with the video beside it) and for the URL.`, receipt('') + shared];
    default:
      return [`The delivery stays on this machine: ${d} (the folder takes ${(diskBytes / MB).toFixed(0)} MB with the clips). Nothing is deleted.`];
  }
}

/** Check, compress and write <dir>/delivery/. */
export async function deliverDemo(dirArg: string, opts: DeliverOptions): Promise<DeliverResult> {
  const dir = resolve(dirArg);
  const to = opts.to ?? 'artifact';
  const state = await (opts.inspect ?? (async (x, m) => defaultInspect(x, m, opts.flags)))(dir, opts.mp4);
  if (!state.ok) { throw new DeliverError(`the folder is not deliverable:\n${state.problems.map(p => `  - ${p}`).join('\n')}`); }
  const problems = mp4Problems(dir, opts.mp4);
  if (problems.length > 0) { throw new DeliverError(problems.join('\n')); }

  const outDir = join(dir, 'delivery');
  mkdirSync(outDir, { recursive: true });
  const out = join(outDir, 'video.mp4');
  const part = join(outDir, 'video.part.mp4');
  const budget = budgetBytes(to, opts.maxMb);
  const ffmpeg = opts.ffmpeg !== undefined ? opts.ffmpeg : process.env.EXPLAIN_NO_FFMPEG === '1' ? null : Bun.which('ffmpeg');
  const warnings = [...state.warnings];
  let height: number;
  let bytes: number;
  let seconds: number | null;
  let compressor: 'ffmpeg' | 'webcodecs';
  if (ffmpeg) {
    compressor = 'ffmpeg';
    const r = Number.isFinite(budget)
      ? await chooseRendition(budget, async h => encodeFfmpeg(ffmpeg, opts.mp4, part, h))
      : { height: 1080 as const, bytes: await encodeFfmpeg(ffmpeg, opts.mp4, part, 1080), warning: null };
    height = r.height;
    bytes = r.bytes;
    if (r.warning) { warnings.push(r.warning); }
    seconds = await mediaSeconds(ffmpeg, part);
  }
  else {
    compressor = 'webcodecs';
    const r = await reexport(dir, part, budget);
    height = 1080;
    bytes = r.bytes;
    seconds = Math.round(r.seconds * 100) / 100;
    if (r.warning) { warnings.push(r.warning); }
  }
  // A destination with a hard limit never gets a file over it: say so and point to Loom instead of printing its steps.
  if (to === 'artifact' && bytes > budget) { throw new DeliverError(`${warnings.pop() ?? overBudget(bytes, budget, '')}\nNothing was delivered (the oversize file stays at ${part}). Deliver it with: explain deliver ${shq(dir)} --to loom`); }
  renameSync(part, out);
  if (state.commit === null) { warnings.push('demo.json has no commit: the receipt cannot be tied to a pull request commit'); }

  const gate = state.gate;
  const total = totalState(state.criteria, gate);
  const receipt: Receipt = {
    kind: 'explain-release-demo',
    version: 1,
    lang: state.lang,
    title: state.title,
    url: null,
    destination: 'local',
    shared: false,
    visibility: null,
    commit: state.commit,
    preview: state.preview,
    recordedAt: state.recordedAt,
    deliveredAt: null,
    video: { file: 'delivery/video.mp4', bytes, sha256: createHash('sha256').update(readFileSync(out)).digest('hex'), seconds, height, compressor },
    ...provenance(dir, opts.mp4),
    criteria: state.criteria,
    state: total,
    stateCode: STATE_CODES[total],
    gate,
    warnings,
  };
  writeReceipt(dir, receipt);
  return { dir: outDir, receipt, steps: nextSteps(to, dir, bytes, dirBytes(join(dir, 'footage')) + bytes, opts.out) };
}

/** Write delivery.json, delivery.md and the page from a receipt. Overwrites; deletes nothing. */
export function writeReceipt(dir: string, receipt: Receipt): void {
  mkdirSync(join(dir, 'delivery'), { recursive: true });
  writeFileSync(receiptFile(dir), `${JSON.stringify(receipt, null, 2)}\n`);
  writeFileSync(join(dir, 'delivery.md'), deliveryBlock(receipt));
  writeFileSync(join(dir, 'delivery', 'index.html'), deliveryPage(receipt));
}

// ---------------------------------------------------------------------------
// receipt
// ---------------------------------------------------------------------------

export interface ReceiptOptions {
  url?: string
  to: Destination
  shared?: boolean
  visibility?: string
  now?: () => Date
  /** The exported MP4 deliver compressed (default: the folder's own, as export names it). */
  mp4?: string
  /** --out of export, to find the MP4. */
  out?: string | true
  inspect?: (dir: string, mp4: string) => Promise<DeliveryState>
  flags?: Record<string, string | true>
}

/** What a receipt says that the folder no longer says: its state, gate, commit, criteria or video. Empty when it still matches. */
export function receiptMismatches(receipt: Receipt, fresh: DeliveryState, videoFile: string, current: Pick<Receipt, 'source' | 'review'>): string[] {
  const out: string[] = [];
  const sameJson = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
  const now = totalState(fresh.criteria, fresh.gate);
  if (receipt.state !== now) { out.push(`state: the receipt says ${stateWord(receipt.state, fresh.lang)}, the clips and the gate say ${stateWord(now, fresh.lang)}`); }
  if (receipt.gate.passed !== fresh.gate.passed || receipt.gate.rounds !== fresh.gate.rounds || !sameJson(receipt.gate.open, fresh.gate.open)) { out.push('gate: the receipt records another gate verdict than review/verdicts/'); }
  if ((receipt.commit?.sha ?? null) !== (fresh.commit?.sha ?? null) || (receipt.commit?.repo ?? null) !== (fresh.commit?.repo ?? null)) {
    out.push(`commit: the receipt says ${receipt.commit?.sha ?? 'none'}, demo.json says ${fresh.commit?.sha ?? 'none'}`);
  }
  if (!sameJson(receipt.criteria, fresh.criteria)) { out.push('criteria: the states or minutes of the receipt differ from the current clips'); }
  if (receipt.source.sha256 !== current.source.sha256) { out.push('source: the exported MP4 is not the one that was delivered (export again, review, and deliver again)'); }
  if (receipt.review.manifestSha256 !== current.review.manifestSha256 || receipt.review.mp4Sha256 !== current.review.mp4Sha256) { out.push('review: review/ was made again since deliver (the verdicts judged another video)'); }
  if (!sameJson(receipt.recordedAt, fresh.recordedAt)) { out.push('recordedAt: the clips were recorded again since deliver'); }
  if (receipt.title !== fresh.title) { out.push('title: the receipt has another title than demo.json'); }
  if (!existsSync(videoFile)) { out.push(`video: ${videoFile} is missing`); }
  else {
    const bytes = readFileSync(videoFile);
    if (bytes.length !== receipt.video.bytes || createHash('sha256').update(bytes).digest('hex') !== receipt.video.sha256) { out.push('video: delivery/video.mp4 is not the file the receipt describes (size or sha256 differ)'); }
  }
  return out;
}

/**
 * Fill the receipt in after publishing: url, destination, shared, visibility and the delivery time. First it checks
 * again what deliver checked: the folder is deliverable, the MP4 is newer than the scene and the clips, delivery/video.mp4
 * is the file the receipt hashed, and the receipt's state, gate, commit and criteria are what the clips and demo.json say
 * now. Any difference refuses the receipt (a URL never lands on a swapped video or an edited receipt). delivery.md is
 * rewritten whole, so a second run changes nothing but the time.
 */
export async function applyReceipt(dirArg: string, opts: ReceiptOptions): Promise<Receipt> {
  const dir = resolve(dirArg);
  if (!existsSync(receiptFile(dir))) { throw new DeliverError(`no delivery.json in ${dir}: run: explain deliver ${shq(dir)}`); }
  if (!DESTINATIONS.includes(opts.to)) { throw new DeliverUsageError(`--to must be one of ${DESTINATIONS.join(', ')}`); }
  if (opts.to === 'local' && opts.url !== undefined) { throw new DeliverUsageError('a local delivery has no URL: drop --url, or pick the destination the URL belongs to'); }
  if (opts.to !== 'local' && opts.url === undefined) { throw new DeliverUsageError(`receipt needs --url for ${opts.to}`); }
  if (opts.url !== undefined && !/^https:\/\/[^\s<>]+$/i.test(opts.url)) { throw new DeliverUsageError('--url must start with https:// and hold no space, < or >'); }
  const receipt = parseReceipt(readFileSync(receiptFile(dir), 'utf8'));
  if (opts.to === 'artifact' && receipt.video.bytes > ARTIFACT_MAX_BYTES) { throw new DeliverError(`the delivered video is ${(receipt.video.bytes / MB).toFixed(1)} MB, over the ${ARTIFACT_MAX_BYTES / MB} MB an artifact takes: run: explain deliver ${shq(dir)} --to artifact again, or publish it with Loom`); }
  const mp4 = opts.mp4 ?? await sourceMp4(dir, opts.out);
  const fresh = await (opts.inspect ?? (async (x, m) => defaultInspect(x, m, opts.flags)))(dir, mp4);
  if (!fresh.ok) { throw new DeliverError(`the folder is not deliverable any more:\n${fresh.problems.map(p => `  - ${p}`).join('\n')}`); }
  const problems = [...mp4Problems(dir, mp4), ...(existsSync(mp4) ? receiptMismatches(receipt, fresh, join(dir, 'delivery', 'video.mp4'), provenance(dir, mp4)) : [])];
  if (problems.length > 0) { throw new DeliverError(`the receipt does not match the folder, so no URL was recorded:\n${problems.map(p => `  - ${p}`).join('\n')}\nrun: explain deliver ${shq(dir)} again`); }
  const next: Receipt = {
    ...receipt,
    url: opts.url ?? null,
    destination: opts.to,
    shared: opts.shared === true,
    visibility: opts.visibility ?? null,
    deliveredAt: (opts.now ?? (() => new Date()))().toISOString(),
  };
  writeReceipt(dir, next);
  return next;
}

async function sourceMp4(dir: string, out?: string | true): Promise<string> {
  const { resolveOut, resolveTarget } = await import('./index.ts');
  return resolveOut(out, resolveTarget(dir));
}

// ---------------------------------------------------------------------------
// Commands
// ---------------------------------------------------------------------------

function fail(e: unknown): number {
  const message = e instanceof Error ? e.message : String(e);
  if (e instanceof DeliverUsageError) {
    console.error(`explain: ${message}\nRun with --help for usage.`);
    return 2;
  }
  console.error(`explain: ${message}`);
  return 1;
}

const destination = (v: string | true | undefined, fallback?: Destination): Destination => {
  const to = v === undefined ? fallback : v;
  if (typeof to !== 'string' || !DESTINATIONS.includes(to as Destination)) { throw new DeliverUsageError(`--to must be one of ${DESTINATIONS.join(', ')}`); }
  return to as Destination;
};

/** explain deliver <dir> [--to artifact|loom|slack|local|other] [--max-mb N] [--out <mp4>]: prints the delivery folder; the next steps go to stderr. */
export async function deliverCommand(positional: string[], flags: Record<string, string | true>, deps: Pick<DeliverOptions, 'inspect'> = {}): Promise<number> {
  try {
    const dirArg = positional[0];
    if (!dirArg) { throw new DeliverUsageError('deliver needs the explainer folder'); }
    const dir = resolve(dirArg);
    if (!existsSync(dir)) { throw new DeliverUsageError(`explainer folder not found: ${dir}`); }
    const to = destination(flags.to, 'artifact');
    let maxMb: number | undefined;
    if (flags['max-mb'] !== undefined) {
      maxMb = Number(flags['max-mb']);
      if (!Number.isFinite(maxMb) || maxMb <= 0) { throw new DeliverUsageError('--max-mb needs a positive number'); }
    }
    const { resolveOut, resolveTarget } = await import('./index.ts');
    const mp4 = resolveOut(flags.out, resolveTarget(dir));
    const r = await deliverDemo(dir, { to, maxMb, mp4, flags, ...deps, ...(typeof flags.out === 'string' ? { out: flags.out } : {}) });
    for (const w of r.receipt.warnings) { console.error(`explain: warning: ${w}`); }
    console.error(`${r.receipt.video.compressor}: ${(r.receipt.video.bytes / MB).toFixed(1)} MB at ${r.receipt.video.height}p; state ${stateWord(r.receipt.state, r.receipt.lang)}`);
    for (const s of r.steps) { console.error(`- ${s}`); }
    console.log(r.dir);
    return 0;
  }
  catch (e) { return fail(e); }
}

/** explain receipt <dir> --url <url> --to <dest> [--shared] [--visibility <text>]: prints the receipt path. */
export async function receiptCommand(positional: string[], flags: Record<string, string | true>, deps: { inspect?: (dir: string, mp4: string) => Promise<DeliveryState>, mp4?: string } = {}): Promise<number> {
  try {
    const dirArg = positional[0];
    if (!dirArg) { throw new DeliverUsageError('receipt needs the explainer folder'); }
    if (flags.url === true || flags.visibility === true) { throw new DeliverUsageError('--url and --visibility need a value'); }
    const to = destination(flags.to);
    await applyReceipt(dirArg, { to, url: flags.url, shared: flags.shared === true, visibility: flags.visibility, out: flags.out, flags, ...deps });
    console.log(receiptFile(resolve(dirArg)));
    return 0;
  }
  catch (e) { return fail(e); }
}
