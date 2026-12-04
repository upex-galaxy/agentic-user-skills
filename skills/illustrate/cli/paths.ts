// Where the skill lives and where its output goes.
import { existsSync, realpathSync } from 'node:fs';
import { homedir } from 'node:os';
import { basename, dirname, isAbsolute, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

export const SKILL_DIR = resolve(dirname(fileURLToPath(import.meta.url)), '..');

/** The folder every page lands under: ILLUSTRATE_HOME, else ~/illustrations. */
export const outputRoot = () => process.env.ILLUSTRATE_HOME ? resolve(process.env.ILLUSTRATE_HOME) : join(homedir(), 'illustrations');

/** The path with symlinks resolved, also for a path whose tail does not exist yet. */
function real(p: string): string {
  let cur = resolve(p);
  const tail: string[] = [];
  while (!existsSync(cur) && dirname(cur) !== cur) {
    tail.unshift(basename(cur));
    cur = dirname(cur);
  }
  return join(realpathSync(cur), ...tail);
}

export function isInside(child: string, parent: string): boolean {
  const rel = relative(real(parent), real(child));
  return rel === '' || (rel !== '..' && !rel.startsWith(`..${sep}`) && !isAbsolute(rel));
}

export function slugify(input: string): string {
  return input.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60);
}

/** <root>/<yyyy-mm-dd>-<slug>, with the local date. */
export function datedDir(slug: string, d = new Date()): string {
  const two = (n: number) => String(n).padStart(2, '0');
  return join(outputRoot(), `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}-${slug}`);
}
