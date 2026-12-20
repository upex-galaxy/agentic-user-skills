#!/usr/bin/env bun
/**
 * illustrate: a self-contained didactic HTML page from one page.js.
 * stdout carries the resulting path; diagnostics go to stderr. Output lands under ~/illustrations/
 * (override: ILLUSTRATE_HOME) or the --out folder.
 */
import { copyFileSync, existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { build, defaultOutDir, PageError } from './build.ts';
import { finalize } from './finalize.ts';
import { audienceLook, AUDIENCES, describeGuess, FORMS, getForm, guide } from './forms.ts';
import { gallery } from './gallery.ts';
import { LOOK_DESCRIPTIONS, LOOKS, PRESETS, resolveLook } from './page.ts';
import { datedDir, SKILL_DIR, slugify } from './paths.ts';
import { checkScroll, createScroll } from './scroll.ts';

const USAGE = `illustrate <command>
  new <slug> [--preset concept|system|procedure|pitch|inverse] [--look executive|developer|mentor|playful|editorial|folio|lumen]
      Create <root>/<yyyy-mm-dd>-<slug>/page.js from the starting page; prints its path.
  new <slug> --format scroll
      Create <root>/<yyyy-mm-dd>-<slug>/index.html from the scroll template (EN/ES + light/dark, one file); prints its path.
  check <index.html>
      Check a scroll page (dictionary parity, no requests, aria, one h1); prints problems, exit 1 if any.
  new <slug> --form <flow|steps|map|comparison|timeline|architecture|concept|motion-walkthrough|mockup> [--audience me|team|other]
      Create the page from the starting page of a form (it sets the structure). --audience picks the look when --look is absent.
  guide "<topic>"
      Route a sentence about the topic to a form, a structure and components; prints them. Free: keywords only.
  finalize <dir|page.js> [--out <dir>] [--look <name>] [--no-browser]
      Build, check, and look at every screen in headless Chrome (wide and narrow, light and dark, with screenshots). Prints one JSON
      receipt: findings with rule codes and fixes. Exit 1 when an error finding remains. Without Chrome, static checks only.
  build <dir|page.js> [--out <dir>] [--look <name>]
      Check the page and write index.html; prints its path. (--style aliases --look)
  gallery <dir|page.js> [--out <dir>]
      Build the same page in every look (<look>.html) plus an index.html that links them; prints the index path.
  presets
      List available visual looks and pedagogical structures.
Root: ~/illustrations, or ILLUSTRATE_HOME. Exit: 0 ok, 1 the page does not pass or the build failed, 2 usage.`;

class UsageError extends Error {}

function create(slug: string | undefined, preset: string, look?: string, formName?: string, audience?: string): string {
  const clean = slugify(slug ?? '');
  if (!clean) { throw new UsageError('new needs a slug with letters or digits'); }
  if (formName && preset !== 'concept') { throw new UsageError('--form already sets the structure: drop --preset'); }
  if (!PRESETS[preset]) { throw new UsageError(`--preset must be one of ${Object.keys(PRESETS).join(', ')}`); }
  const form = formName ? getForm(formName) : undefined;
  const resolvedLook = look ? resolveLook(look) : (audience ? resolveLook(audienceLook(audience as typeof AUDIENCES[number], form)) : undefined);
  if (look && !resolvedLook) { throw new UsageError(`--look must be one of ${LOOKS.join(', ')}`); }
  const dir = datedDir(clean);
  const file = join(dir, 'page.js');
  if (existsSync(file)) { throw new Error(`already exists: ${file}`); }
  mkdirSync(dir, { recursive: true });
  if (formName && !form) { throw new UsageError(`--form must be one of ${FORMS.map(f => f.name).join(', ')}`); }
  if (audience && !(AUDIENCES as string[]).includes(audience)) { throw new UsageError(`--audience must be one of ${AUDIENCES.join(', ')}`); }
  const template = form ? join(SKILL_DIR, form.example) : join(SKILL_DIR, 'examples', `${preset}.page.js`);
  const src = existsSync(template) ? template : join(SKILL_DIR, 'examples', 'concept.page.js');
  copyFileSync(src, file);
  let content = readFileSync(file, 'utf8');
  // One starting page serves every structure: its preset and the four roles are renamed in order.
  if (src !== template) {
    const roles = new Map(PRESETS.concept.roles.map((role, n) => [role, PRESETS[preset].roles[n]]));
    content = content
      .replace(/preset:\s*'[^']*'/, `preset: '${preset}'`)
      .replace(/role:\s*'([^']*)'/g, (all, role: string) => (roles.has(role) ? `role: '${roles.get(role)}'` : all));
  }
  if (resolvedLook) {
    content = /look:\s*'[^']*'/.test(content)
      ? content.replace(/look:\s*'[^']*'/, `look: '${resolvedLook}'`)
      : content.replace(/(preset:\s*'[^']*',)/, `$1\n  look: '${resolvedLook}',`);
  }
  writeFileSync(file, content);
  return file;
}

function listPresets(): string {
  const lookLines = LOOKS.map(l => `  ${l.padEnd(11)} ${LOOK_DESCRIPTIONS[l]}`).join('\n');
  const presetLines = Object.entries(PRESETS).map(([k, v]) => `  ${k.padEnd(11)} [${v.roles.join(' -> ')}] — ${v.description}`).join('\n');
  const formLines = FORMS.map(f => `  ${f.name.padEnd(19)} ${f.question} [${f.components.join(', ')}]`).join('\n');
  return `Visual looks (--look / --style):\n${lookLines}\n\nPedagogical structures (--preset):\n${presetLines}\n\nForms (--form):\n${formLines}`;
}

export async function main(argv: string[]): Promise<number> {
  try {
    const { values, positionals } = parseArgs({
      args: argv,
      allowPositionals: true,
      options: {
        'preset': { type: 'string' },
        'out': { type: 'string' },
        'look': { type: 'string' },
        'style': { type: 'string' },
        'format': { type: 'string' },
        'form': { type: 'string' },
        'audience': { type: 'string' },
        'json': { type: 'boolean' },
        'no-browser': { type: 'boolean' },
        'help': { type: 'boolean' },
      },
    });
    const [command, target] = positionals;
    const lookArg = values.look ?? values.style;
    if (values.help || !command) {
      console.log(USAGE);
      return values.help ? 0 : 2;
    }
    if (command === 'presets') {
      console.log(listPresets());
      return 0;
    }
    if (command === 'check') {
      if (!target) { throw new UsageError('check needs an index.html'); }
      const problems = checkScroll(readFileSync(resolve(target), 'utf8'));
      for (const p of problems) { console.error(`error: ${p}`); }
      if (!problems.length) { console.log(resolve(target)); }
      return problems.length ? 1 : 0;
    }
    if (command === 'new' && values.format === 'scroll') {
      const clean = slugify(target ?? '');
      if (!clean) { throw new UsageError('new needs a slug with letters or digits'); }
      console.log(createScroll(clean));
      return 0;
    }
    if (command === 'guide') {
      if (!target) { throw new UsageError('guide needs a sentence about the topic'); }
      const g = guide(target);
      console.log(values.json ? JSON.stringify({ form: g.form.name, secondary: g.secondary?.name, preset: g.form.preset, look: g.form.look, components: g.form.components, matched: g.matched, sure: g.sure }) : describeGuess(g));
      return 0;
    }
    if (command === 'new') {
      console.log(create(target, values.preset ?? 'concept', lookArg, values.form, values.audience));
      return 0;
    }
    if (command === 'finalize') {
      if (!target) { throw new UsageError('finalize needs a folder or a page.js'); }
      const path = resolve(target);
      const file = existsSync(path) && statSync(path).isDirectory() ? join(path, 'page.js') : path;
      const receipt = await finalize(file, { out: values.out, look: lookArg, browser: !values['no-browser'] });
      console.log(JSON.stringify(receipt, null, 2));
      console.error(receipt.summary);
      return receipt.ok ? 0 : 1;
    }
    if (command === 'gallery') {
      if (!target) { throw new UsageError('gallery needs a folder or a page.js'); }
      const path = resolve(target);
      const file = existsSync(path) && statSync(path).isDirectory() ? join(path, 'page.js') : path;
      const { indexHtml, warnings } = await gallery(file, values.out ?? join(defaultOutDir(file), 'gallery'));
      for (const w of warnings) { console.error(`warning: ${w}`); }
      console.log(indexHtml);
      return 0;
    }
    if (command === 'build') {
      if (!target) { throw new UsageError('build needs a folder or a page.js'); }
      const path = resolve(target);
      const file = existsSync(path) && statSync(path).isDirectory() ? join(path, 'page.js') : path;
      const { indexHtml, report } = await build(file, values.out, lookArg);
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
