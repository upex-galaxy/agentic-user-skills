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
// A minimal page for PW_DOM=1: one textarea in a dialog, kept in dom.json between calls. It runs the script's own
// eval code, so the replace-by-name and read-back logic is what gets tested. Meta+V inserts the fake clipboard
// at the cursor. PW_DOM_FROZEN=1: the app puts the old value back. PW_DOM_DOUBLE=1: the paste lands twice.
writeFileSync(join(bin, 'fakedom.js'), `
const fs = require('node:fs')
const file = process.env.ROOT + '/dom.json'
const s = JSON.parse(fs.readFileSync(file, 'utf8'))
const args = process.argv.slice(2)
class HTMLTextAreaElement {
  get value() { return s.value }
  set value(v) { s.value = v; s.cursor = v.length }
  get tagName() { return 'TEXTAREA' }
  getAttribute(n) { return n === 'aria-label' ? 'Variables de entorno' : null }
  closest() { return {} }
  setSelectionRange(a) { s.cursor = a }
  dispatchEvent(ev) { s.events.push(ev.type); if (process.env.PW_DOM_FROZEN) s.value = s.initial }
}
const field = new HTMLTextAreaElement()
const window = { __ccWant: s.want, __ccEnvField: s.marked ? field : undefined }
if (args.includes('eval')) {
  const document = { activeElement: field, body: { innerText: '' }, getElementById: () => null, querySelectorAll: () => [field] }
  const out = new Function('window', 'document', 'HTMLTextAreaElement', 'return ' + args.at(-1))(window, document, HTMLTextAreaElement)
  s.marked = window.__ccEnvField === field; s.want = window.__ccWant
  s.returned.push(out)
  console.log(JSON.stringify(out))
}
else if (args.at(-1) === 'Meta+V') {
  const clip = fs.readFileSync(process.env.ROOT + '/clip.txt', 'utf8').repeat(process.env.PW_DOM_DOUBLE ? 2 : 1)
  s.value = s.value.slice(0, s.cursor) + clip + s.value.slice(s.cursor)
}
else if (args.at(-1) === 'Backspace') s.value = ''
fs.writeFileSync(file, JSON.stringify(s))
`);
// The fake page is driven by env vars. Each eval carries a marker comment the script sends:
// focus-check, strip-names, strip-check, read-back, locate, verify. PW_PRESS_FAIL=Meta+A makes that key press fail.
/* eslint-disable no-template-curly-in-string -- shell expansions, not JS templates */
script(join(bin, 'playwright-cli'), [
  'echo "$*" >> "$ROOT/pw-args.txt"',
  `[ -n "\${PW_DOM:-}" ] && exec "${process.execPath}" "$(dirname "$0")/fakedom.js" "$@"`,
  'case "$*" in',
  '  *focus-check*) echo "\\"${PW_FOCUS-TEXTAREA||dialog|Variables de entorno}\\"" ;;',
  '  *strip-names*) echo "\\"${PW_STRIP-ok 0}\\"" ;;',
  '  *strip-check*) echo "\\"${PW_STRIP_CHECK-ok}\\"" ;;',
  '  *read-back*) echo "\\"${PW_READBACK-APP_URL:1 API_KEY:1}\\"" ;;',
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

  const OLD = '# API_KEY=commented\nOTHER_URL=keep-me\nAPI_KEY=old-fake\nexport APP_URL=https://old.test\n\nAPI_KEY=older-fake\nLAST=x';
  const NEW = '# API_KEY=commented\nOTHER_URL=keep-me\n\nLAST=x\nAPP_URL=https://example.test\nAPI_KEY=fake-secret-123\n';
  const page = (value: string, cursor = 3) => {
    reset();
    writeFileSync(join(root, 'dom.json'), JSON.stringify({ value, initial: value, cursor, events: [], returned: [] }));
  };
  const dom = () => JSON.parse(readFileSync(join(root, 'dom.json'), 'utf8')) as { value: string, events: string[], returned: string[] };
  const fill = (extra: Record<string, string> = {}) => sh('fill-env-secrets.sh', base, env({ PW_DOM: '1', ...extra }));

  test('replaces by name: old lines go, other lines and comments stay, twice never duplicates', () => {
    page(OLD);
    const r = fill();
    expect(r.code).toBe(0);
    expect(r.out).toContain('replaced 3 old lines');
    expect(dom().value).toBe(NEW);
    expect(dom().events).toEqual(['input']);
    expect(fill().code).toBe(0);
    expect(dom().value).toBe(NEW);
  });
  test('no eval returns field text', () => {
    page(OLD);
    const r = fill();
    const seen = r.out + r.err + dom().returned.join('\n');
    for (const secret of ['old-fake', 'older-fake', 'keep-me', 'fake-secret-123']) {
      expect(seen).not.toContain(secret);
    }
    expect(dom().returned).toContain('ok 3');
  });
  test('the app reverts the removal: exits 11, no clipboard, no paste', () => {
    page(OLD);
    const r = fill({ PW_DOM_FROZEN: '1' });
    expect(r.code).toBe(11);
    expect(r.err).toContain('do NOT save');
    expect(clipCalls()).toBe('');
    expect(pwArgs()).not.toContain('press');
  });
  test('a quoted value that continues on the next line: exits 11, field untouched', () => {
    const multi = 'API_KEY="first\nsecond"';
    page(multi);
    const r = fill();
    expect(r.code).toBe(11);
    expect(r.err).toContain('multi-line-value');
    expect(dom().value).toBe(multi);
    expect(clipCalls()).toBe('');
  });
  test('no answer from the removal or its check: exits 11, clipboard untouched', () => {
    const answers: Record<string, string>[] = [{ PW_STRIP: '' }, { PW_STRIP: 'fail focus-moved' }, { PW_STRIP_CHECK: '' }];
    for (const extra of answers) {
      reset();
      expect(sh('fill-env-secrets.sh', base, env(extra)).code).toBe(11);
      expect(clipCalls()).toBe('');
      expect(pwArgs()).not.toContain('press');
    }
  });
  test('read-back finds a name set twice: failed paste, says the old lines are gone', () => {
    page(OLD);
    const r = fill({ PW_DOM_DOUBLE: '1' });
    expect(r.code).toBe(2);
    expect(r.err).toContain('set more than once: APP_URL API_KEY');
    expect(r.err).toContain('3 old line(s)');
    expect(r.err).toContain('are NOT back');
    expect(dom().value).toBe('');
    expect(r.out + r.err).not.toContain('fake-secret-123');
  });
  test('a name repeated in --names is pasted once', () => {
    page('');
    expect(sh('fill-env-secrets.sh', ['--env-file', join(root, 'fake.env'), '--names', 'API_KEY,API_KEY'], env({ PW_DOM: '1' })).code).toBe(0);
    expect(dom().value).toBe('API_KEY=fake-secret-123\n');
  });
});
