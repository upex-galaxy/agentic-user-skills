#!/usr/bin/env bun
/**
 * illustrate: a self-contained didactic HTML page from one page.js.
 * stdout carries the resulting path; diagnostics go to stderr. Output lands under ~/illustrations/
 * (override: ILLUSTRATE_HOME) or the --out folder.
 */
import { copyFileSync, existsSync, mkdirSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { build, PageError } from './build.ts';
import { PRESETS } from './page.ts';
import { datedDir, SKILL_DIR, slugify } from './paths.ts';

const USAGE = `illustrate <command>
  new <slug> [--preset concept]
      Create <root>/<yyyy-mm-dd>-<slug>/page.js from the preset's starting page; prints its path.
  build <dir|page.js> [--out <dir>] [--look ink|clay|signal]
      Check the page and write index.html; prints its path.
Root: ~/illustrations, or ILLUSTRATE_HOME. Exit: 0 ok, 1 the page does not pass or the build failed, 2 usage.`;

class UsageError extends Error {}

function create(slug: string | undefined, preset: string): string {
  const clean = slugify(slug ?? '');
  if (!clean) { throw new UsageError('new needs a slug with letters or digits'); }
  if (!PRESETS[preset]) { throw new UsageError(`--preset must be one of ${Object.keys(PRESETS).join(', ')}`); }
  const dir = datedDir(clean);
  const file = join(dir, 'page.js');
  if (existsSync(file)) { throw new Error(`already exists: ${file}`); }
  mkdirSync(dir, { recursive: true });
  copyFileSync(join(SKILL_DIR, 'examples', `${preset}.page.js`), file);
  return file;
}

export async function main(argv: string[]): Promise<number> {
  try {
    const { values, positionals } = parseArgs({ args: argv, allowPositionals: true, options: { preset: { type: 'string' }, out: { type: 'string' }, look: { type: 'string' }, help: { type: 'boolean' } } });
    const [command, target] = positionals;
    if (values.help || !command) {
      console.log(USAGE);
      return values.help ? 0 : 2;
    }
    if (command === 'new') {
      console.log(create(target, values.preset ?? 'concept'));
      return 0;
    }
    if (command === 'build') {
      if (!target) { throw new UsageError('build needs a folder or a page.js'); }
      const path = resolve(target);
      const file = existsSync(path) && statSync(path).isDirectory() ? join(path, 'page.js') : path;
      const { indexHtml, report } = await build(file, values.out, values.look);
      for (const w of report.warnings) { console.error(`warning: ${w}`); }
      console.log(indexHtml);
      return 0;
    }
    throw new UsageError(`unknown command: ${command}`);
  }
  catch (err) {
    const usage = err instanceof UsageError || (err as { code?: string }).code?.startsWith('ERR_PARSE_ARGS');
    console.error(err instanceof PageError || err instanceof Error ? err.message : String(err));
    if (usage) { console.error(USAGE); }
    return usage ? 2 : 1;
  }
}

if (import.meta.main) { process.exit(await main(process.argv.slice(2))); }
