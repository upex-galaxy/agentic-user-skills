import { spawnSync } from 'node:child_process';
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
// Offline checks for the claude-cloud environment scripts: the setup template, its renderer, the session
// hook, the single-task launcher and the secrets variant. Every value below is invented. Needs bash, git
// and python3.
import { describe, expect, test } from 'bun:test';

const DIR = resolve(import.meta.dir, '../skills/claude-cloud/scripts');
// The key the scripts press for a Command shortcut: Meta on macOS, Control elsewhere.
const MOD = process.platform === 'darwin' ? 'Meta' : 'Control';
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
// eval code, so the replace-by-name and read-back logic is what gets tested. Control+V (Meta+V on macOS) inserts the fake clipboard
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
else if (args.at(-1) === '${MOD}+V') {
  const clip = fs.readFileSync(process.env.ROOT + '/clip.txt', 'utf8').repeat(process.env.PW_DOM_DOUBLE ? 2 : 1)
  s.value = s.value.slice(0, s.cursor) + clip + s.value.slice(s.cursor)
}
else if (args.at(-1) === 'Backspace') s.value = ''
fs.writeFileSync(file, JSON.stringify(s))
`);
// The fake page is driven by env vars. Each eval carries a marker comment the script sends:
// focus-check, strip-names, strip-check, read-back, locate, verify. PW_PRESS_FAIL=<mod>+A makes that key press fail.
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

// A PATH with only the given fakes and the system tools, so no real bun, npm, op or claude can answer.
function fakes(name: string, tools: Record<string, string>) {
  const dir = join(root, 'fakes', name);
  mkdirSync(dir, { recursive: true });
  for (const [tool, body] of Object.entries(tools)) {
    script(join(dir, tool), `echo "${tool} $*" >> "$CALLS"\n${body}`);
  }
  return { dir, calls: join(dir, 'calls.log') };
}

function run(file: string, args: string[], fake: { dir: string, calls: string }, cwd: string, env: Record<string, string> = {}) {
  writeFileSync(fake.calls, '');
  const r = spawnSync('bash', [file, ...args], {
    encoding: 'utf8',
    cwd,
    timeout: 30_000,
    env: { PATH: `${fake.dir}:/usr/bin:/bin`, HOME: home, CALLS: fake.calls, ...env },
  });
  return { code: r.status, out: r.stdout, err: r.stderr, calls: readFileSync(fake.calls, 'utf8') };
}

function project(name: string, files: Record<string, string>) {
  const dir = join(root, 'projects', name);
  mkdirSync(join(dir, '.claude'), { recursive: true });
  spawnSync('git', ['init', '-q', '-b', 'main'], { cwd: dir });
  for (const [file, body] of Object.entries(files)) {
    writeFileSync(join(dir, file), body);
  }
  return dir;
}

const render = (args: string[]) => sh('render-setup.sh', args, { CLAUDE_CLOUD_HOME: join(root, 'cc') });

describe('render-setup.sh + setup-template.sh', () => {
  test('renders without variable names; op is off unless asked', () => {
    const r = render(['--name', 't']);
    expect(r.code).toBe(0);
    expect(r.out.trim()).toBe(join(root, 'cc/setup/t.sh'));
    expect(readFileSync(r.out.trim(), 'utf8')).toContain('OP_VERSION=""');
    expect(readFileSync(render(['--op', '--name', 'o']).out.trim(), 'utf8')).toContain('OP_VERSION="v2.43.0"');
    expect(readFileSync(render(['--op-version', 'v2.41.0', '--name', 'v']).out.trim(), 'utf8')).toContain('OP_VERSION="v2.41.0"');
    expect(render(['--op-version', 'latest']).code).toBe(1);
  });
  test('an old invocation with names still renders and says the names are ignored', () => {
    for (const args of [['--names', 'APP_URL,API_KEY'], ['--names-file', '/no/such/file'], ['--names']]) {
      const r = render([...args]);
      expect(r.code).toBe(0);
      expect(r.err).toContain('ignored: --names');
      expect(readFileSync(r.out.trim(), 'utf8')).not.toContain('API_KEY');
    }
  });
  test('the template writes no .env and fetches no installer', () => {
    const body = readFileSync(join(DIR, 'setup-template.sh'), 'utf8');
    expect(body).not.toContain('bun.sh');
    expect(body).not.toMatch(/>\s*\.env/);
  });

  const setup = (fake: ReturnType<typeof fakes>, cwd: string, args: string[] = [], env: Record<string, string> = {}) => {
    const rendered = render([...args, '--name', 'run']).out.trim();
    const status = join(fake.dir, 'status');
    const r = run(rendered, [], fake, cwd, { CLAUDE_CLOUD_SETUP_STATUS: status, ...env });
    return { ...r, status: readFileSync(status, 'utf8') };
  };

  test('installs with bun and records it', () => {
    const r = setup(fakes('bun-ok', { bun: 'exit 0', npm: 'exit 0' }), project('bun', { 'package.json': '{}', 'bun.lock': '' }));
    expect(r.code).toBe(0);
    expect(r.calls).toBe('bun install --frozen-lockfile\n');
    expect(r.status).toBe('deps: ok (bun)\nfinished\n');
  });
  test('bun fails: falls back to npm without writing a lockfile, and says so', () => {
    const r = setup(fakes('bun-bad', { bun: 'exit 1', npm: 'exit 0' }), project('fallback', { 'package.json': '{}', 'bun.lock': '' }));
    expect(r.calls).toContain('npm install --no-package-lock');
    expect(r.status).toContain('deps: WARNING installed with npm');
    expect(existsSync(join(root, 'projects/fallback/.env'))).toBe(false);
  });
  test('every manager fails: loud, recorded, still exit 0', () => {
    const r = setup(fakes('all-bad', { bun: 'exit 1', npm: 'exit 1', pnpm: 'exit 1' }), project('broken', { 'package.json': '{}' }));
    expect(r.code).toBe(0);
    expect(r.out).toContain('FAILED');
    expect(r.status).toContain('deps: FAILED');
    expect(r.status).toContain('finished WITH FAILURES');
  });
  test('--op installs the pinned CLI from cache.agilebits.com, and records a failed download', () => {
    const opBin = join(root, 'opbin');
    mkdirSync(opBin, { recursive: true });
    const ok = fakes('op-ok', { curl: 'exit 0', unzip: `printf '#!/bin/sh\\n' > "${opBin}/op"; chmod +x "${opBin}/op"` });
    const empty = project('nodeps', {});
    const r = setup(ok, empty, ['--op'], { CLAUDE_CLOUD_OP_BIN_DIR: opBin });
    expect(r.calls).toContain('https://cache.agilebits.com/dist/1P/op2/pkg/v2.43.0/op_linux_amd64_v2.43.0.zip');
    expect(r.status).toContain('op: ok (v2.43.0)');
    const bad = setup(fakes('op-bad', { curl: 'exit 22', unzip: 'exit 0' }), empty, ['--op'], { CLAUDE_CLOUD_OP_BIN_DIR: opBin });
    expect(bad.code).toBe(0);
    expect(bad.status).toContain('op: FAILED to install v2.43.0');
  });
});

describe('session-start-template.sh', () => {
  const hook = join(DIR, 'session-start-template.sh');
  const repo = project('hook', {
    '.env.op': 'DB_URL=op://dev/db/url\nexport API_KEY="op://dev/api/key"\nPLAIN=fake-plain-999\n',
  });
  const fake = fakes('hook', {
    op: 'case "$1" in\n  whoami) echo "fake-account-detail"; exit ' + '$' + '{OP_RC:-0} ;;\n  run) while [ "$1" != -- ]; do shift; done; shift; exec "$@" ;;\nesac',
    service: 'exit 0',
  });
  const status = join(root, 'hook-status');
  writeFileSync(status, 'deps: ok (bun)\nfinished\n');
  const base = { CLAUDE_CODE_REMOTE: 'true', CLAUDE_PROJECT_DIR: repo, CLAUDE_CLOUD_SETUP_STATUS: status, CLAUDE_CLOUD_AUTH_INSTALL_LOG: join(root, 'auth.log'), OP_SERVICE_ACCOUNT_TOKEN: 'fake-token-123' };

  test('does nothing outside a cloud session', () => {
    const r = run(hook, [], fake, repo, { ...base, CLAUDE_CODE_REMOTE: '', CLAUDE_CLOUD_SERVICES: 'postgresql' });
    expect(r.code).toBe(0);
    expect(r.out + r.calls).toBe('');
  });
  test('reports status and names, never values; starts no service by default', () => {
    const r = run(hook, [], fake, repo, { ...base, CLAUDE_CLOUD_EXPECT_NAMES: 'APP_URL MISSING', APP_URL: 'fake-value-456' });
    expect(r.code).toBe(0);
    expect(r.out).toContain('setup deps: ok (bun)');
    expect(r.out).toContain('APP_URL is set');
    expect(r.out).toContain('MISSING is NOT set');
    expect(r.out).toContain('.env.op references: DB_URL API_KEY');
    expect(r.out).toContain('op signed in');
    for (const secret of ['fake-value-456', 'fake-token-123', 'fake-plain-999', 'fake-account-detail', 'op://']) {
      expect(r.out + r.err).not.toContain(secret);
    }
    expect(r.calls).not.toContain('service');
  });
  test('installs the lockfile dependencies, keeps the output out of the context, and can be turned off', () => {
    const js = project('hook-deps', { 'package.json': '{}', 'bun.lock': '' });
    const tools = fakes('hook-deps', { bun: 'echo fake-bun-output' });
    const env = { ...base, CLAUDE_PROJECT_DIR: js, OP_SERVICE_ACCOUNT_TOKEN: '', CLAUDE_CLOUD_INSTALL_LOG: join(root, 'deps.log') };
    const r = run(hook, [], tools, js, env);
    expect(r.calls).toContain('bun install --frozen-lockfile');
    expect(r.out).toContain('dependencies ok (bun)');
    expect(r.out).not.toContain('fake-bun-output');
    expect(run(hook, [], tools, js, { ...env, CLAUDE_CLOUD_INSTALL: '0' }).calls).not.toContain('bun');
  });
  test('a sign-in without access to the references is visible and skips the credentialed install', () => {
    const denied = fakes('hook-denied', { op: 'case "$1" in\n  run) exit 9 ;;\nesac' });
    const r = run(hook, [], denied, repo, { ...base, CLAUDE_CLOUD_AUTH_INSTALL: 'true' });
    expect(r.code).toBe(0);
    expect(r.out).toContain('op run FAILED');
    expect(r.out).toContain('credentialed install skipped');
  });
  test('runs the credentialed install under op run, keeps its output out of the context, starts opted-in services', () => {
    const r = run(hook, [], fake, repo, { ...base, CLAUDE_CLOUD_AUTH_INSTALL: 'echo fake-install-output', CLAUDE_CLOUD_SERVICES: 'postgresql redis' });
    expect(r.calls).toContain('op run --env-file .env.op -- bash -c');
    expect(r.out).toContain('credentialed install ok');
    expect(r.out).not.toContain('fake-install-output');
    expect(r.calls).toContain('service postgresql start');
    expect(r.calls).toContain('service redis-server start');
  });
  test('a failed sign-in or a missing token is visible and skips the install, still exit 0', () => {
    for (const extra of [{ OP_RC: '1' }, { OP_SERVICE_ACCOUNT_TOKEN: '' }] as Record<string, string>[]) {
      const r = run(hook, [], fake, repo, { ...base, ...extra, CLAUDE_CLOUD_AUTH_INSTALL: 'true' });
      expect(r.code).toBe(0);
      expect(r.out).toContain('op FAILED');
      expect(r.out).toContain('credentialed install skipped');
      expect(r.calls).not.toContain('op run');
    }
  });
});

describe('launch.sh and queue.sh waking default', () => {
  for (const file of ['launch.sh', 'queue.sh']) {
    test(`${file} needs the browser profile only when waking is turned on`, () => {
      const env = { CLAUDE_CLOUD_STATE_DIR: join(root, 'wake-state'), CLAUDE_CLOUD_RUNBOOK: 'runbook.md', CLAUDE_CLOUD_WORKTREE: join(root, 'no-such-worktree'), CLAUDE_CLOUD_PLAYWRIGHT_PROFILE: '' };
      expect(sh(file, ['unit'], { ...env, CLAUDE_CLOUD_WAKE: '1' }).code).toBe(6);
      if (file === 'launch.sh') {
        const off = sh(file, ['unit'], env);
        expect(off.code).toBe(1);
        expect(off.err).toContain('does not exist');
      }
      else {
        // eslint-disable-next-line no-template-curly-in-string -- shell expansion, not a JS template
        expect(readFileSync(join(DIR, file), 'utf8')).toContain('WAKE=${CLAUDE_CLOUD_WAKE:-0}');
      }
    });
  }
});

describe('task.sh', () => {
  const task = join(DIR, 'task.sh');
  const fake = fakes('task', {
    // BSD form: script -q <log> <command…>. util-linux form (Linux, WSL): script -q -c '<command>' <log>.
    script: 'if [ "$2" = -c ]; then bash -c "$3" > "$4"; else log=$2; shift 2; "$@" > "$log"; fi',
    claude: 'printf \'Created cloud session x\\r\\nView: https://claude.ai/code/session_FAKE123\\r\\n\'',
  });
  const origin = join(root, 'origin.git');
  spawnSync('git', ['init', '-q', '--bare', origin]);
  const repo = project('task', { '.gitignore': '.claude/\n' });
  const git = (...args: string[]) => spawnSync('git', ['-c', 'user.name=Test Person', '-c', 'user.email=t@example.test', ...args], { cwd: repo, encoding: 'utf8' }).stdout.trim();
  git('add', '.gitignore');
  git('commit', '-qm', 'init');
  git('remote', 'add', 'origin', origin);
  const config = join(root, 'claude-config');
  mkdirSync(config, { recursive: true });
  writeFileSync(join(config, 'settings.json'), '{"remote":{"defaultEnvironmentId":"env_user"},"env":{"X":"fake-setting-value"}}');
  const env = { CLAUDE_CONFIG_DIR: config, CLAUDE_CLOUD_HOME: join(root, 'cc-task') };

  test('refuses an unpushed branch and a branch ahead of origin', () => {
    const unpushed = run(task, ['do it'], fake, repo, env);
    expect(unpushed.code).toBe(3);
    expect(unpushed.err).toContain('not on origin');
    git('push', '-q', 'origin', 'main');
    git('switch', '-qc', 'work');
    git('push', '-q', 'origin', 'work');
    git('commit', '-qm', 'ahead', '--allow-empty');
    const ahead = run(task, ['do it'], fake, repo, env);
    expect(ahead.code).toBe(3);
    expect(ahead.calls).toBe('');
    git('push', '-q', 'origin', 'work');
  });
  test('--check reports the environment: user, then project, then local settings', () => {
    const check = () => run(task, ['--check'], fake, repo, env);
    expect(check().out).toContain('environment: env_user');
    writeFileSync(join(repo, '.claude/settings.json'), '{"remote":{"defaultEnvironmentId":"env_project"}}');
    expect(check().out).toContain('environment: env_project');
    writeFileSync(join(repo, '.claude/settings.local.json'), '{"remote":{"defaultEnvironmentId":"env_local"}}');
    const r = check();
    expect(r.out).toContain('environment: env_local');
    expect(r.out + r.err).not.toContain('fake-setting-value');
    expect(r.calls).toBe('');
  });
  test('launches without a Playwright profile, records the URL, keeps the branch, forbids a PR', () => {
    const r = run(task, ['--model', 'some-model', 'Fix the date test'], fake, repo, env);
    expect(r.code).toBe(0);
    expect(r.out).toContain('session: https://claude.ai/code/session_FAKE123');
    expect(r.out).toContain('--cloud session_FAKE123');
    expect(r.calls).toContain('claude --permission-mode auto --model some-model --cloud Fix the date test');
    expect(r.calls).toContain('Commit and push ONLY to branch work');
    expect(r.calls).toContain('Do not open a pull request');
    expect(r.calls).toContain('use add_repo');
    expect(readFileSync(join(root, 'cc-task/tasks/tasks.txt'), 'utf8')).toContain('work https://claude.ai/code/session_FAKE123');
    expect(git('symbolic-ref', '--short', 'HEAD')).toBe('work');
  });
  test('on the default branch it pushes elsewhere; --allow-pr points at gh api', () => {
    git('switch', '-q', 'main');
    const r = run(task, ['--dry-run', '--allow-pr', 'do it'], fake, repo, env);
    expect(r.code).toBe(0);
    expect(r.out).toMatch(/Commit and push ONLY to branch cloud\/\d{8}-\d{6}/);
    expect(r.out).toContain('into main');
    expect(r.out).toContain('gh api repos/{owner}/{repo}/pulls');
    expect(r.out).not.toContain('Do not open a pull request');
    expect(r.calls).toBe('');
  });
  test('--wake without a profile exits 6 before creating a session', () => {
    const r = run(task, ['--wake', 'do it'], fake, repo, env);
    expect(r.code).toBe(6);
    expect(r.calls).toBe('');
  });
  test('no URL: exit 4, recorded as NO-URL', () => {
    const silent = fakes('task-silent', { script: 'exit 0', claude: 'exit 0' });
    const r = run(task, ['do it'], silent, repo, { ...env, CLAUDE_CLOUD_URL_WAIT_SEC: '3' });
    expect(r.code).toBe(4);
    expect(readFileSync(join(root, 'cc-task/tasks/tasks.txt'), 'utf8')).toContain('NO-URL');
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
    expect(pwArgs).toContain(`press ${MOD}+V`);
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
  test('no open session: exits 9 and names the missing precondition, nothing copied', () => {
    reset();
    const r = sh('fill-env-secrets.sh', base, env({ PW_FOCUS: '' }));
    expect(r.code).toBe(9);
    expect(r.err).toContain('no answer from the playwright-cli session');
    expect(clipCalls()).toBe('');
  });
  test('failed paste, clean recovery: empties the element, exits 2, clipboard cleared', () => {
    reset();
    const r = sh('fill-env-secrets.sh', base, env({ PW_READBACK: '', PW_LOCATE: 'DIV|1' }));
    expect(r.code).toBe(2);
    expect(r.err).toContain('names missing');
    expect(pwArgs()).toContain(`press ${MOD}+A`);
    expect(pwArgs()).toContain('press Backspace');
    expect(readFileSync(join(root, 'clip.txt'), 'utf8')).toBe('');
    expect(r.out + r.err).not.toContain('fake-secret-123');
    expect(pwArgs()).not.toContain('fake-secret-123');
  });
  test('failed paste, nothing landed anywhere: no clearing keys, exits 2', () => {
    reset();
    const r = sh('fill-env-secrets.sh', base, env({ PW_READBACK: '', PW_LOCATE: 'DIV|0' }));
    expect(r.code).toBe(2);
    expect(pwArgs()).not.toContain(`${MOD}+A`);
  });
  test('failed paste, cleanup impossible: exits 10 and tells the person to check, clipboard cleared', () => {
    reset();
    const r = sh('fill-env-secrets.sh', base, env({ PW_READBACK: '', PW_LOCATE: 'DIV|1', PW_VERIFY: 'dirty' }));
    expect(r.code).toBe(10);
    expect(r.err).toContain('ask the person to check');
    expect(readFileSync(join(root, 'clip.txt'), 'utf8')).toBe('');
    const r2 = sh('fill-env-secrets.sh', base, env({ PW_READBACK: '', PW_LOCATE: 'DIV|1', PW_PRESS_FAIL: `${MOD}+A` }));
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

describe('portable helpers in defaults.sh', () => {
  const sourced = (body: string, env: Record<string, string> = {}) => {
    const r = spawnSync('bash', ['-c', `source "${join(DIR, 'defaults.sh')}"\n${body}`], { encoding: 'utf8', timeout: 30_000, env: { PATH: '/usr/bin:/bin', HOME: home, ...env } });
    return { code: r.status, out: r.stdout, err: r.stderr };
  };
  test('claude_cloud_mod_key is Meta on macOS and Control elsewhere', () => {
    expect(sourced('claude_cloud_mod_key').out.trim()).toBe(MOD);
  });
  test('claude_cloud_sha256 prints the bare hex digest', () => {
    const f = join(root, 'sum.txt');
    writeFileSync(f, 'abc');
    expect(sourced(`claude_cloud_sha256 "${f}"`).out.trim()).toBe('ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad');
  });
  test('claude_cloud_sha256 falls back to sha256sum when shasum is missing', () => {
    const only = join(root, 'only-sha256sum');
    mkdirSync(only, { recursive: true });
    const real = spawnSync('sh', ['-c', 'command -v sha256sum'], { encoding: 'utf8' }).stdout.trim();
    if (!real) { return; } // macOS has no sha256sum: nothing to fall back to
    for (const t of ['bash', 'awk']) { spawnSync('ln', ['-sf', spawnSync('sh', ['-c', `command -v ${t}`], { encoding: 'utf8' }).stdout.trim(), join(only, t)]); }
    spawnSync('ln', ['-sf', real, join(only, 'sha256sum')]);
    const f = join(root, 'sum2.txt');
    writeFileSync(f, 'abc');
    const r = spawnSync(join(only, 'bash'), ['-c', `source "${join(DIR, 'defaults.sh')}"\nclaude_cloud_sha256 "${f}"`], { encoding: 'utf8', env: { PATH: only, HOME: home } });
    expect(r.stdout.trim()).toBe('ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad');
  });
  test('claude_cloud_script gives the command a terminal, keeps arguments with spaces, and writes the log', () => {
    const log = join(root, 'script.log');
    const r = sourced(`claude_cloud_script "${log}" bash -c 'test -t 1 && echo tty; echo "arg=$1"' _ 'a b' </dev/null >/dev/null 2>&1\ncat "${log}"`);
    expect(r.out).toContain('tty');
    expect(r.out).toContain('arg=a b');
  });
});
