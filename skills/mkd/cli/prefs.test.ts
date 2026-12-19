import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'bun:test';
import { configPath, parseSwitch, readPreference } from './prefs.ts';

const homes: string[] = [];
function tempHome(config?: string): string {
  const home = mkdtempSync(join(tmpdir(), 'mkd-prefs-'));
  homes.push(home);
  if (config !== undefined) {
    mkdirSync(join(home, '.mkd'), { recursive: true });
    writeFileSync(configPath(home), config);
  }
  return home;
}
afterEach(() => {
  for (const home of homes.splice(0)) { rmSync(home, { recursive: true, force: true }); }
});

describe('parseSwitch', () => {
  it('reads on and off words, ignores the rest', () => {
    for (const v of ['1', 'true', 'YES', ' on ']) { expect(parseSwitch(v)).toBe(true); }
    for (const v of ['0', 'false', 'No', 'off']) { expect(parseSwitch(v)).toBe(false); }
    for (const v of [undefined, '', 'maybe', '2']) { expect(parseSwitch(v)).toBeUndefined(); }
  });
});

describe('readPreference', () => {
  it('defaults to false with no env and no config (backward compatible)', () => {
    expect(readPreference({}, tempHome())).toMatchObject({ preferArtifact: false, source: 'default' });
  });
  it('reads the config file', () => {
    expect(readPreference({}, tempHome('{"preferArtifact": true}'))).toMatchObject({ preferArtifact: true, source: 'config' });
  });
  it('lets the env var override the config both ways', () => {
    expect(readPreference({ MKD_PREFER_ARTIFACT: '0' }, tempHome('{"preferArtifact": true}'))).toMatchObject({ preferArtifact: false, source: 'env' });
    expect(readPreference({ MKD_PREFER_ARTIFACT: '1' }, tempHome())).toMatchObject({ preferArtifact: true, source: 'env' });
  });
  it('ignores an unrecognised env value and a malformed or non-boolean config', () => {
    expect(readPreference({ MKD_PREFER_ARTIFACT: 'maybe' }, tempHome('{"preferArtifact": true}')).source).toBe('config');
    expect(readPreference({}, tempHome('not json')).source).toBe('default');
    expect(readPreference({}, tempHome('{"preferArtifact": "yes"}')).source).toBe('default');
    expect(readPreference({}, tempHome('[true]')).source).toBe('default');
  });
});

describe('cli: prefs', () => {
  const cli = join(import.meta.dir, 'index.ts');
  function run(home: string, args: string[], extraEnv: Record<string, string> = {}): { code: number, stdout: string, stderr: string } {
    const env: Record<string, string | undefined> = { ...process.env, HOME: home, USERPROFILE: home, ORCA_TERMINAL_HANDLE: '', ...extraEnv };
    if (!('MKD_PREFER_ARTIFACT' in extraEnv)) { delete env.MKD_PREFER_ARTIFACT; }
    const proc = Bun.spawnSync(['bun', cli, ...args], { env, stdout: 'pipe', stderr: 'pipe' });
    return { code: proc.exitCode, stdout: proc.stdout.toString(), stderr: proc.stderr.toString() };
  }

  it('prints one JSON line with the default', () => {
    const r = run(tempHome(), ['prefs']);
    expect(r.code).toBe(0);
    expect(r.stdout).toBe('{"preferArtifact":false,"source":"default"}\n');
  });
  it('saves prefer-artifact on, keeping other keys, and reads it back', () => {
    const home = tempHome('{"other": 1}');
    const r = run(home, ['prefs', 'prefer-artifact', 'on']);
    expect(r.code).toBe(0);
    expect(r.stdout).toBe('{"preferArtifact":true,"source":"config"}\n');
    expect(JSON.parse(readFileSync(configPath(home), 'utf8'))).toEqual({ other: 1, preferArtifact: true });
  });
  it('reports an env override', () => {
    const r = run(tempHome('{"preferArtifact": true}'), ['prefs'], { MKD_PREFER_ARTIFACT: 'off' });
    expect(r.stdout).toBe('{"preferArtifact":false,"source":"env"}\n');
    expect(r.stderr).toContain('overrides the config file');
  });
  it('rejects a bad usage with exit 2', () => {
    for (const args of [['prefs', 'prefer-artifact'], ['prefs', 'prefer-artifact', 'maybe'], ['prefs', 'other', 'on']]) {
      const r = run(tempHome(), args);
      expect(r.code).toBe(2);
      expect(r.stdout).toBe('');
    }
  });
  it('warns on a local deck when the preference is on, and stays silent when off', () => {
    const spec = { session: 'prefs-test', title: 'T', items: [{ id: 'R1', type: 'report', title: 'Section', content: 'x' }] };
    for (const [config, warned] of [['{"preferArtifact": true}', true], [undefined, false]] as const) {
      const home = tempHome(config);
      const specPath = join(home, 'spec-p.json');
      writeFileSync(specPath, JSON.stringify(spec));
      const r = run(home, [specPath, '--copy', '--no-open']);
      expect(r.code).toBe(0);
      expect(r.stderr.includes('re-run with --artifact')).toBe(warned);
    }
  });
});
