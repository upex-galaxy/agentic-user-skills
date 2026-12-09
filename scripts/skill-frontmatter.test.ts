/**
 * Every `skills/<name>/SKILL.md` must open with a frontmatter block that is valid YAML,
 * or the skills CLI skips the skill at install time.
 */
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test } from 'bun:test';

const skillsDir = join(import.meta.dir, '..', 'skills');

function frontmatterOf(path: string): string | null {
  return /^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/.exec(readFileSync(path, 'utf8'))?.[1] ?? null;
}

test('every SKILL.md frontmatter parses as YAML and carries name and description', () => {
  const problems: string[] = [];
  for (const entry of readdirSync(skillsDir, { withFileTypes: true })) {
    const file = join(skillsDir, entry.name, 'SKILL.md');
    if (!entry.isDirectory() || !existsSync(file)) {
      continue;
    }
    const block = frontmatterOf(file);
    if (block === null) {
      problems.push(`${entry.name}: no frontmatter block`);
      continue;
    }
    try {
      const data = Bun.YAML.parse(block) as Record<string, unknown> | null;
      for (const key of ['name', 'description']) {
        if (typeof data?.[key] !== 'string' || data[key] === '') {
          problems.push(`${entry.name}: frontmatter lacks a text \`${key}\``);
        }
      }
    }
    catch (error) {
      problems.push(`${entry.name}: ${(error as Error).message.split('\n')[0]}`);
    }
  }
  expect(problems).toEqual([]);
});
