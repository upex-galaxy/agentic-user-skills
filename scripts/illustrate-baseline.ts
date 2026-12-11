#!/usr/bin/env bun
/**
 * Maintainer tooling for the illustrate upgrade (not distributed with the skill).
 *   bun scripts/illustrate-baseline.ts measure [--json]   build the pages in docs/illustrate-baseline and print sizes and token estimates
 *   bun scripts/illustrate-baseline.ts shots <outDir>     the same pages as PNGs, wide and narrow, light and dark (needs Chrome: CI only)
 * Tokens are an estimate (bytes / 4), not a metered count. Output goes to a temp folder, never into the repo.
 */
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { findChrome } from '../skills/explain/cli/chrome.ts';
import { build } from '../skills/illustrate/cli/build.ts';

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
    const name = basename(file).replace('.page.js', '');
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

function shoot(chrome: string, url: string, file: string, w: number, h: number, dark: boolean) {
  const args = ['--headless=new', '--no-sandbox', '--disable-gpu', '--hide-scrollbars', '--virtual-time-budget=8000', `--window-size=${w},${h}`, `--screenshot=${file}`];
  if (dark) { args.push('--force-dark-mode', '--enable-features=WebContentsForceDark'); }
  const r = spawnSync(chrome, [...args, url], { encoding: 'utf8', timeout: 60_000 });
  if (r.status !== 0) { throw new Error(`chrome failed for ${url}: ${r.stderr.slice(0, 300)}`); }
}

async function shots(outDir: string, dir = PAGES) {
  const chrome = findChrome();
  if (!chrome) { throw new Error('no Chrome or Chromium found'); }
  const { htmlDirs } = await measure(dir, [join(SKILL, 'examples/kit.page.js')]);
  mkdirSync(outDir, { recursive: true });
  for (const [name, d] of Object.entries(htmlDirs)) {
    const html = readFileSync(join(d, 'index.html'), 'utf8');
    const ids = [...html.matchAll(/<section class="screen" id="s-([a-z0-9-]+)"/g)].map(m => m[1]);
    for (const id of ids) {
      const url = `${pathToFileURL(join(d, 'index.html')).href}#${id}`;
      shoot(chrome, url, join(outDir, `${name}-${id}-wide.png`), 1280, 800, false);
      shoot(chrome, url, join(outDir, `${name}-${id}-narrow.png`), 400, 800, false);
      shoot(chrome, url, join(outDir, `${name}-${id}-dark.png`), 1280, 800, true);
    }
  }
}

if (import.meta.main) {
  const [cmd, arg] = process.argv.slice(2);
  if (cmd === 'measure') {
    const m = await measure();
    console.log(arg === '--json' ? JSON.stringify({ rows: m.rows, readBytes: m.readBytes }, null, 2) : table(m));
  }
  else if (cmd === 'shots' && arg) { await shots(resolve(arg)); console.log(`screenshots in ${resolve(arg)}`); }
  else { console.error('usage: illustrate-baseline.ts measure [--json] | shots <outDir>'); process.exit(2); }
}
