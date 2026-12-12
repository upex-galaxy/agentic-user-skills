#!/usr/bin/env bun
/**
 * Maintainer tooling for the illustrate upgrade (not distributed with the skill).
 *   bun scripts/illustrate-baseline.ts measure [--json]   build the pages in docs/illustrate-baseline and print sizes and token estimates
 *   bun scripts/illustrate-baseline.ts compare            the phase 0 pages against their rebuilds with the upgraded skill (markdown)
 *   bun scripts/illustrate-baseline.ts shots <outDir>     the same pages as PNGs, wide and narrow, light and dark (needs Chrome: CI only)
 * Tokens are an estimate (bytes / 4), not a metered count. Output goes to a temp folder, never into the repo.
 */
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, dirname, join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { CdpClient } from '../skills/explain/cli/cdp.ts';
import { findChrome, launchChrome } from '../skills/explain/cli/chrome.ts';
import { build } from '../skills/illustrate/cli/build.ts';
import { finalize } from '../skills/illustrate/cli/finalize.ts';

const ROOT = resolve(import.meta.dir, '..');
const SKILL = join(ROOT, 'skills/illustrate');
const PAGES = join(ROOT, 'docs/illustrate-baseline');

export const tokens = (bytes: number) => Math.ceil(bytes / 4);
const size = (path: string) => statSync(path).size;

/** What the skill's loop tells an agent to read before writing a page (SKILL.md and its page-writing references). */
export const READ_FILES = ['SKILL.md', 'references/teaching-guide.md', 'references/page-js.md', 'references/presets.md', 'examples/concept.page.js'];

export function pageFiles(dir = PAGES): string[] {
  return readdirSync(dir).filter(f => f.endsWith('.page.js')).sort();
}

export interface Row { name: string, pageJsBytes: number, pageJsTokens: number, htmlBytes: number, warnings: number, screens: number }

export async function measure(dir = PAGES, extra: string[] = []): Promise<{ rows: Row[], readBytes: number, htmlDirs: Record<string, string> }> {
  const tmp = mkdtempSync(join(tmpdir(), 'illustrate-baseline-'));
  const rows: Row[] = [];
  const htmlDirs: Record<string, string> = {};
  for (const file of [...pageFiles(dir).map(f => join(dir, f)), ...extra]) {
    const name = `${basename(dirname(file)) === 'kit' ? 'rebuilt-' : ''}${basename(file).replace('.page.js', '')}`;
    const out = join(tmp, name);
    const { indexHtml, report } = await build(file, out);
    htmlDirs[name] = out;
    const src = readFileSync(file, 'utf8');
    rows.push({ name, pageJsBytes: size(file), pageJsTokens: tokens(size(file)), htmlBytes: size(indexHtml), warnings: report.warnings.length, screens: (src.match(/^\s{6}id: '/gm) ?? []).length });
  }
  const readBytes = READ_FILES.reduce((s, f) => s + size(join(SKILL, f)), 0);
  return { rows, readBytes, htmlDirs };
}

function table({ rows, readBytes }: Awaited<ReturnType<typeof measure>>): string {
  const lines = ['| Topic | Screens | page.js bytes | page.js tokens (est.) | index.html bytes | Warnings |', '|---|---|---|---|---|---|'];
  for (const r of rows) { lines.push(`| ${r.name} | ${r.screens} | ${r.pageJsBytes} | ${r.pageJsTokens} | ${r.htmlBytes} | ${r.warnings} |`); }
  lines.push('', `Instructions an agent reads first (${READ_FILES.join(', ')}): ${readBytes} bytes, about ${tokens(readBytes)} tokens.`);
  return lines.join('\n');
}

const SIZES = [{ tag: 'wide', w: 1280, h: 800, dark: false }, { tag: 'narrow', w: 400, h: 800, dark: false }, { tag: 'dark', w: 1280, h: 800, dark: true }];

/** One Chrome over CDP for the whole run: a hash change per screen is what a reader's scroll does, and it needs real time for the reveal. */
async function shots(outDir: string, dir = PAGES) {
  const binary = findChrome();
  if (!binary) { throw new Error('no Chrome or Chromium found'); }
  const { htmlDirs } = await measure(dir, [...readdirSync(join(SKILL, 'examples')).filter(f => /^kit.*\.page\.js$/.test(f)).map(f => join(SKILL, 'examples', f)), ...pageFiles(join(dir, 'kit')).map(f => join(dir, 'kit', f))]);
  mkdirSync(outDir, { recursive: true });
  const port = 9300 + Math.floor(Math.random() * 500);
  const chrome = launchChrome('about:blank', binary, { args: [`--remote-debugging-port=${port}`, '--hide-scrollbars', '--disable-gpu', '--no-sandbox'] });
  try {
    let target: { webSocketDebuggerUrl: string } | undefined;
    for (let i = 0; i < 150 && !target; i++) {
      try {
        const list = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json() as Array<{ type: string, webSocketDebuggerUrl: string }>;
        target = list.find(t => t.type === 'page');
      }
      catch { await Bun.sleep(200); }
    }
    if (!target) { throw new Error(`Chrome did not open its debugging port: ${chrome.stderrTail()}`); }
    const cdp = await CdpClient.connect(target.webSocketDebuggerUrl);
    await cdp.send('Page.enable');
    for (const [name, d] of Object.entries(htmlDirs)) {
      const file = join(d, 'index.html');
      const ids = [...readFileSync(file, 'utf8').matchAll(/<section class="screen" id="s-([a-z0-9-]+)"/g)].map(m => m[1]);
      for (const size of SIZES) {
        await cdp.send('Emulation.setDeviceMetricsOverride', { width: size.w, height: size.h, deviceScaleFactor: 1, mobile: size.tag === 'narrow' });
        await cdp.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value: size.dark ? 'dark' : 'light' }] });
        await cdp.send('Page.navigate', { url: pathToFileURL(file).href });
        await Bun.sleep(800);
        for (const id of ids) {
          await cdp.send('Runtime.evaluate', { expression: `location.hash = '#${id}'` });
          await Bun.sleep(2200);
          const shot = await cdp.send('Page.captureScreenshot', { format: 'png' });
          await Bun.write(join(outDir, `${name}-${id}-${size.tag}.png`), Buffer.from(String(shot.data), 'base64'));
        }
      }
    }
    cdp.close();
  }
  finally { await chrome.kill(); }
}

/** What an agent reads before writing, with the upgraded skill: the slim SKILL.md, the guides it points at, and one starting page. */
export const READ_FILES_AFTER = ['SKILL.md', 'references/teaching-guide.md', 'references/forms.md', 'references/kit.md', 'references/audience.md', 'examples/forms/flow.page.js'];
/** Bytes of the same reading list at phase 0 (commit 17b3995), recorded in README.md. */
export const READ_BYTES_BEFORE = 34348;

/** Baseline against the rebuild, topic by topic, as markdown. */
export async function compare(): Promise<string> {
  const before = await measure();
  const after = await measure(join(ROOT, 'docs/illustrate-baseline/kit'));
  const readAfter = READ_FILES_AFTER.reduce((s, f) => s + size(join(SKILL, f)), 0);
  const lines = ['| Topic | page.js bytes before | after | page.js tokens before | after | index.html bytes before | after | finalize receipt tokens |', '|---|---|---|---|---|---|---|---|'];
  let sumB = 0;
  let sumA = 0;
  let receiptTokens = 0;
  for (const b of before.rows) {
    const a = after.rows.find(r => r.name === `rebuilt-${b.name}`)!;
    const receipt = await finalize(join(ROOT, 'docs/illustrate-baseline/kit', `${b.name}.page.js`), { out: join(tmpdir(), `illustrate-cmp-${b.name}`), browser: false });
    const rt = tokens(JSON.stringify(receipt, null, 2).length);
    receiptTokens += rt;
    sumB += b.pageJsTokens;
    sumA += a.pageJsTokens;
    lines.push(`| ${b.name} | ${b.pageJsBytes} | ${a.pageJsBytes} | ${b.pageJsTokens} | ${a.pageJsTokens} | ${b.htmlBytes} | ${a.htmlBytes} | ${rt} |`);
  }
  const avgReceipt = Math.round(receiptTokens / before.rows.length);
  lines.push('', `Reading before writing: ${READ_BYTES_BEFORE} bytes (about ${tokens(READ_BYTES_BEFORE)} tokens) at phase 0, ${readAfter} bytes (about ${tokens(readAfter)} tokens) now (${READ_FILES_AFTER.join(', ')}).`, '', '| Typical run (tokens, estimated from bytes / 4) | Phase 0 | Now |', '|---|---|---|', `| Read the instructions | ${tokens(READ_BYTES_BEFORE)} | ${tokens(readAfter)} |`, `| Write the page (mean of the three topics) | ${Math.round(sumB / before.rows.length)} | ${Math.round(sumA / before.rows.length)} |`, `| Verify and fix | 10000 to 30000 (past runs, not re-measured: a manual browser loop) | ${avgReceipt} per \`finalize\` receipt |`);
  return lines.join('\n');
}

if (import.meta.main) {
  const [cmd, arg] = process.argv.slice(2);
  if (cmd === 'measure') {
    const m = await measure();
    console.log(arg === '--json' ? JSON.stringify({ rows: m.rows, readBytes: m.readBytes }, null, 2) : table(m));
  }
  else if (cmd === 'compare') { console.log(await compare()); }
  else if (cmd === 'shots' && arg) { await shots(resolve(arg)); console.log(`screenshots in ${resolve(arg)}`); process.exit(0); }
  else { console.error('usage: illustrate-baseline.ts measure [--json] | compare | shots <outDir>'); process.exit(2); }
}
