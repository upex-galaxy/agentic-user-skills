import { spawnSync } from 'node:child_process';
import { chmodSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
// Offline checks for the claude-cloud environment scripts: the setup template, its renderer and the
// secrets variant. Every value below is invented. Needs bash.
import { describe, expect, test } from 'bun:test';

const DIR = resolve(import.meta.dir, '../skills/claude-cloud/scripts');
const root = mkdtempSync(join(tmpdir(), 'claude-cloud-env-'));
const bin = join(root, 'bin');
const home = join(root, 'home');
mkdirSync(bin, { recursive: true });
mkdirSync(home, { recursive: true });

function script(path: string, body: string) {
  writeFileSync(path, `#!/bin/bash\n${body}\n`);
  chmodSync(path, 0o755);
}

// Fake clipboard and fake playwright-cli: they record what they receive so the test can look for leaks.
script(join(bin, 'fakeclip'), 'echo called >> "$ROOT/clip-calls.txt"\ncat > "$ROOT/clip.txt"');
// The fake page is driven by env vars. Each eval carries a marker comment the script sends:
// focus-check, read-back, locate, verify. PW_PRESS_FAIL=Meta+A makes that key press fail.
/* eslint-disable no-template-curly-in-string -- shell expansions, not JS templates */
script(join(bin, 'playwright-cli'), [
  'echo "$*" >> "$ROOT/pw-args.txt"',
  'case "$*" in',
  '  *focus-check*) echo "\\"${PW_FOCUS-TEXTAREA||dialog|Variables de entorno}\\"" ;;',
  '  *read-back*) echo "\\"${PW_READBACK-APP_URL API_KEY}\\"" ;;',
  '  *locate*) echo "\\"${PW_LOCATE-DIV|1}\\"" ;;',
  '  *verify*) echo "\\"${PW_VERIFY-clean}\\"" ;;',
  '  *"press ${PW_PRESS_FAIL:-no-such-key}"*) exit 1 ;;',
  'esac',
].join('\n'));
/* eslint-enable no-template-curly-in-string */
writeFileSync(join(root, 'ack-yes'), 'yes\n');
writeFileSync(join(root, 'ack-no'), 'no\n');
writeFileSync(join(root, 'fake.env'), 'APP_URL=https://example.test\nAPI_KEY="fake-secret-123"\nEMPTY=\nOTHER=ignored-value\n');
mkdirSync(join(root, 'profile'), { recursive: true });

function sh(file: string, args: string[], env: Record<string, string> = {}, cwd = root) {
  const run = spawnSync('bash', [join(DIR, file), ...args], {
    encoding: 'utf8',
    cwd,
    timeout: 20_000,
    env: { PATH: `${bin}:${process.env.PATH}`, HOME: home, ROOT: root, ...env },
  });
  return { code: run.status, out: run.stdout, err: run.stderr };
}

describe('render-setup.sh + setup-template.sh', () => {
  test('renders names only, under the claude-cloud home', () => {
    const r = sh('render-setup.sh', ['--names', 'APP_URL,API_KEY', '--name', 't'], { CLAUDE_CLOUD_HOME: join(root, 'cc') });
    expect(r.code).toBe(0);
    expect(r.out.trim()).toBe(join(root, 'cc/setup/t.sh'));
    expect(readFileSync(r.out.trim(), 'utf8')).toContain('NAMES="APP_URL API_KEY"');
  });
  test('rejects a name that is not UPPER_SNAKE_CASE', () => {
    expect(sh('render-setup.sh', ['--names', 'bad-name'], { CLAUDE_CLOUD_HOME: join(root, 'cc') }).code).toBe(1);
  });
  test('the rendered script writes .env once, skips empty names, prints no values', () => {
    const repo = join(root, 'repo');
    mkdirSync(repo, { recursive: true });
    spawnSync('git', ['init', '-q'], { cwd: repo });
    const rendered = sh('render-setup.sh', ['--names', 'APP_URL,API_KEY,EMPTY', '--name', 'run'], { CLAUDE_CLOUD_HOME: join(root, 'cc') }).out.trim();
    const run = () => spawnSync('bash', [rendered], { encoding: 'utf8', cwd: repo, env: { PATH: `${bin}:${process.env.PATH}`, HOME: home, APP_URL: 'https://example.test', API_KEY: 'fake-secret-123', EMPTY: '' } });
    const first = run();
    expect(first.stdout).toContain('.env written with 2 variables');
    expect(first.stdout + first.stderr).not.toContain('fake-secret-123');
    expect(readFileSync(join(repo, '.env'), 'utf8')).toBe('APP_URL=\'https://example.test\'\nAPI_KEY=\'fake-secret-123\'\n');
    expect(run().stdout).toContain('left untouched');
  });
});

describe('fill-env-secrets.sh', () => {
  const base = ['--env-file', join(root, 'fake.env'), '--names', 'APP_URL,API_KEY,EMPTY,MISSING'];
  test('--dry-run counts and lists names, never values', () => {
    const r = sh('fill-env-secrets.sh', [...base, '--dry-run']);
    expect(r.code).toBe(0);
    expect(r.out).toContain('2 variables');
    expect(r.out + r.err).not.toContain('fake-secret-123');
  });
  test('exits 6 without a profile', () => {
    expect(sh('fill-env-secrets.sh', base, { CLAUDE_CLOUD_CLIP_CMD: 'fakeclip' }).code).toBe(6);
  });
  test('exits 7 when the person does not confirm, and copies nothing', () => {
    const r = sh('fill-env-secrets.sh', base, { CLAUDE_CLOUD_PLAYWRIGHT_PROFILE: join(root, 'profile'), CLAUDE_CLOUD_CLIP_CMD: 'fakeclip', CLAUDE_CLOUD_ACK_DEVICE: join(root, 'ack-no') });
    expect(r.code).toBe(7);
    expect(r.err).toContain('can read these values');
  });
  test('after a yes: pastes through stdin, clears the clipboard, reads names back, leaks nothing', () => {
    const r = sh('fill-env-secrets.sh', base, { CLAUDE_CLOUD_PLAYWRIGHT_PROFILE: join(root, 'profile'), CLAUDE_CLOUD_CLIP_CMD: 'fakeclip', CLAUDE_CLOUD_ACK_DEVICE: join(root, 'ack-yes') });
    expect(r.code).toBe(0);
    expect(r.out).toContain('read back by name');
    expect(r.out + r.err).not.toContain('fake-secret-123');
    expect(readFileSync(join(root, 'clip.txt'), 'utf8')).toBe('');
    const pwArgs = readFileSync(join(root, 'pw-args.txt'), 'utf8');
    expect(pwArgs).toContain('press Meta+V');
    expect(pwArgs).not.toContain('fake-secret-123');
  });

  const env = (extra: Record<string, string> = {}) => ({ CLAUDE_CLOUD_PLAYWRIGHT_PROFILE: join(root, 'profile'), CLAUDE_CLOUD_CLIP_CMD: 'fakeclip', CLAUDE_CLOUD_ACK_DEVICE: join(root, 'ack-yes'), ...extra });
  const reset = () => {
    for (const f of ['clip-calls.txt', 'clip.txt', 'pw-args.txt']) {
      writeFileSync(join(root, f), '');
    }
  };
  const pwArgs = () => readFileSync(join(root, 'pw-args.txt'), 'utf8');
  const clipCalls = () => readFileSync(join(root, 'clip-calls.txt'), 'utf8');

  test('focus guard: the English label is accepted too', () => {
    reset();
    expect(sh('fill-env-secrets.sh', base, env({ PW_FOCUS: 'TEXTAREA||dialog|Environment variables' })).code).toBe(0);
  });
  test('focus guard: CLAUDE_CLOUD_ENV_FIELD_LABEL accepts another label', () => {
    reset();
    expect(sh('fill-env-secrets.sh', base, env({ PW_FOCUS: 'TEXTAREA||dialog|Variabili', CLAUDE_CLOUD_ENV_FIELD_LABEL: 'variabili' })).code).toBe(0);
  });
  test('focus guard: a contenteditable outside the dialog exits 9, never touches the clipboard, never pastes', () => {
    reset();
    const r = sh('fill-env-secrets.sh', base, env({ PW_FOCUS: 'DIV|textbox|nodialog|Mensaje' }));
    expect(r.code).toBe(9);
    expect(clipCalls()).toBe('');
    expect(pwArgs()).not.toContain('press');
    expect(r.err).toContain('focus guard');
    expect(r.out + r.err).not.toContain('fake-secret-123');
  });
  test('focus guard: a textarea with the wrong label, or outside a dialog, exits 9', () => {
    for (const focus of ['TEXTAREA||dialog|Nombre', 'TEXTAREA||nodialog|Variables de entorno', 'none']) {
      reset();
      expect(sh('fill-env-secrets.sh', base, env({ PW_FOCUS: focus })).code).toBe(9);
      expect(clipCalls()).toBe('');
    }
  });
  test('failed paste, clean recovery: empties the element, exits 2, clipboard cleared', () => {
    reset();
    const r = sh('fill-env-secrets.sh', base, env({ PW_READBACK: '', PW_LOCATE: 'DIV|1' }));
    expect(r.code).toBe(2);
    expect(r.err).toContain('names missing');
    expect(pwArgs()).toContain('press Meta+A');
    expect(pwArgs()).toContain('press Backspace');
    expect(readFileSync(join(root, 'clip.txt'), 'utf8')).toBe('');
    expect(r.out + r.err).not.toContain('fake-secret-123');
    expect(pwArgs()).not.toContain('fake-secret-123');
  });
  test('failed paste, nothing landed anywhere: no clearing keys, exits 2', () => {
    reset();
    const r = sh('fill-env-secrets.sh', base, env({ PW_READBACK: '', PW_LOCATE: 'DIV|0' }));
    expect(r.code).toBe(2);
    expect(pwArgs()).not.toContain('Meta+A');
  });
  test('failed paste, cleanup impossible: exits 10 and tells the person to check, clipboard cleared', () => {
    reset();
    const r = sh('fill-env-secrets.sh', base, env({ PW_READBACK: '', PW_LOCATE: 'DIV|1', PW_VERIFY: 'dirty' }));
    expect(r.code).toBe(10);
    expect(r.err).toContain('ask the person to check');
    expect(readFileSync(join(root, 'clip.txt'), 'utf8')).toBe('');
    const r2 = sh('fill-env-secrets.sh', base, env({ PW_READBACK: '', PW_LOCATE: 'DIV|1', PW_PRESS_FAIL: 'Meta+A' }));
    expect(r2.code).toBe(10);
  });
});
