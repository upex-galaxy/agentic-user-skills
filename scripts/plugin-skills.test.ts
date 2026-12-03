/**
 * Guards the `upex-skills` plugin: its root is `skills/`, and
 * `skills/.claude-plugin/plugin.json` lists the skill folders it publishes.
 */
import { existsSync, lstatSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, test } from 'bun:test';

const repo = join(import.meta.dir, '..');
const skillsDir = join(repo, 'skills');

function readJson(path: string): Record<string, unknown> {
  return JSON.parse(readFileSync(join(repo, path), 'utf8')) as Record<string, unknown>;
}

const manifest = readJson('skills/.claude-plugin/plugin.json');
const marketplace = readJson('.claude-plugin/marketplace.json');
const entry = (marketplace.plugins as Record<string, unknown>[]).find(p => p.name === 'upex-skills');
const selected = manifest.skills as string[];

/** Skills with a cli/ that were run from an installed plugin, locally and in a cloud session. */
const VERIFIED_CLI = ['mkd'];

/** Entries the plugin cannot publish, one line each. */
function problems(list: string[]): string[] {
  return list.flatMap((item) => {
    const name = /^\.\/([a-z0-9-]+)$/.exec(item)?.[1];
    if (!name) {
      return [`${item}: write it as ./<skill-folder>`];
    }
    const dir = join(skillsDir, name);
    if (!existsSync(join(dir, 'SKILL.md'))) {
      return [`${item}: no skills/${name}/SKILL.md`];
    }
    const found: string[] = [];
    if (existsSync(join(dir, 'cli')) && !VERIFIED_CLI.includes(name)) {
      found.push(`${item}: bundles a cli/ that nobody has run from the plugin yet`);
    }
    // claude.ai drops symbolic links when it syncs a marketplace.
    if (readdirSync(dir, { recursive: true, encoding: 'utf8' }).some(f => lstatSync(join(dir, f)).isSymbolicLink())) {
      found.push(`${item}: holds a symbolic link`);
    }
    // claude.ai requires the frontmatter name to match the folder.
    if (!new RegExp(`^name: ${name}$`, 'm').test(readFileSync(join(dir, 'SKILL.md'), 'utf8'))) {
      found.push(`${item}: the frontmatter name differs from the folder`);
    }
    return found;
  });
}

describe('upex-skills plugin', () => {
  test('every listed skill is a publishable folder', () => {
    expect(selected.length).toBeGreaterThan(0);
    expect(new Set(selected).size).toBe(selected.length);
    expect(problems(selected)).toEqual([]);
  });

  test('the check rejects a missing folder and an unverified cli/', () => {
    expect(problems(['./no-such-skill'])).toEqual(['./no-such-skill: no skills/no-such-skill/SKILL.md']);
    expect(problems(['./explain'])).toEqual(['./explain: bundles a cli/ that nobody has run from the plugin yet']);
  });

  test('the marketplace entry leaves the list to plugin.json', () => {
    expect(entry?.source).toBe('./skills');
    expect(manifest.name).toBe('upex-skills');
    // A second list here would be appended to the one in plugin.json.
    for (const key of ['skills', 'commands', 'agents', 'hooks', 'strict']) {
      expect(entry).not.toHaveProperty(key);
    }
  });

  test('no version, so every push is an update', () => {
    expect(manifest).not.toHaveProperty('version');
    expect(entry).not.toHaveProperty('version');
  });

  test('the plugin root holds nothing that loads without being listed', () => {
    // A folder with one of these names would load by default: skills/skills would add every
    // skill inside it, and a top-level bin/ makes claude.ai reject the plugin.
    const defaults = ['skills', 'commands', 'agents', 'hooks', 'bin', 'workflows', 'themes', 'monitors', 'output-styles', '.mcp.json', '.lsp.json', 'settings.json', 'SKILL.md'];
    expect(defaults.filter(n => existsSync(join(skillsDir, n)))).toEqual([]);
  });
});
