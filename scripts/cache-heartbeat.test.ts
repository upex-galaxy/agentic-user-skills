import { spawn, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
// Runs the real cache-heartbeat hook script with fake hook input. Needs bash and jq.
import { afterAll, describe, expect, test } from 'bun:test';

const SCRIPT = resolve(import.meta.dir, '../skills/cache-heartbeat/scripts/cache-heartbeat.sh');
const root = mkdtempSync(join(tmpdir(), 'cache-heartbeat-test-'));
const home = join(root, 'state');
const cwd = join(root, 'project');
mkdirSync(cwd, { recursive: true });

// The test runner itself may run inside Orca or a cloud session: none of that may leak in.
const base: Record<string, string> = {};
for (const [k, v] of Object.entries(process.env)) {
  if (v !== undefined && !/^(?:ORCA_|CLAUDE_CODE_REMOTE$|CACHE_HEARTBEAT_)/.test(k)) { base[k] = v; }
}

function env(extra: Record<string, string> = {}) {
  return { ...base, HOME: root, CACHE_HEARTBEAT_HOME: home, CACHE_HEARTBEAT_INTERVAL: '1', CACHE_HEARTBEAT_SETTLE: '0', ...extra };
}

function transcript(name: string, context: number) {
  const path = join(root, `${name}.jsonl`);
  const usage = { input_tokens: 2, cache_read_input_tokens: context - 102, cache_creation_input_tokens: 100, output_tokens: 7 };
  writeFileSync(path, `${JSON.stringify({ type: 'user', message: { content: 'hi' } })}\n${JSON.stringify({ type: 'assistant', message: { usage } })}\n`);
  return path;
}

function input(session: string, extra: Record<string, unknown> = {}) {
  return JSON.stringify({ session_id: session, cwd, transcript_path: transcript(session, 50_000), ...extra });
}

function run(args: string[], stdin = '', extra: Record<string, string> = {}) {
  const r = spawnSync('bash', [SCRIPT, ...args], { input: stdin, encoding: 'utf8', timeout: 20_000, env: env(extra) });
  return { code: r.status, out: r.stdout, err: r.stderr };
}

interface Settings { model?: string, hooks: Record<string, { hooks: Record<string, unknown>[] }[]> }
const settingsOf = (path: string) => JSON.parse(readFileSync(path, 'utf8')) as Settings;

function log(session: string) {
  const path = join(home, 'sessions', session, 'cache-heartbeat.log');
  return existsSync(path) ? readFileSync(path, 'utf8') : '';
}

afterAll(() => rmSync(root, { recursive: true, force: true }));

describe('cache-heartbeat', () => {
  test('a session outside the allowlist never pings and leaves no state', () => {
    const r = run(['stop'], input('outsider'));
    expect(r.code).toBe(0);
    expect(existsSync(join(home, 'sessions', 'outsider'))).toBe(false);
  });

  test('Orca workers, bot chats and cloud sessions are excluded even when allowlisted', () => {
    run(['allow', `dir:${cwd}`]);
    const cases: Record<string, string>[] = [{ ORCA_STRUCTURED_SESSION: '1' }, { ORCA_TERMINAL_HANDLE: 'structworker_x' }, { CLAUDE_CODE_REMOTE: 'true' }];
    for (const extra of cases) {
      expect(run(['stop'], input('excluded'), extra).code).toBe(0);
    }
    expect(existsSync(join(home, 'sessions', 'excluded'))).toBe(false);
  });

  test('an allowlisted idle session is woken with the ping message, then capped', () => {
    const first = run(['stop'], input('pilot'), { CACHE_HEARTBEAT_MAX: '1' });
    expect(first.code).toBe(2);
    expect(first.err).toContain('Cache heartbeat:');
    expect(log('pilot')).toContain('fired\tping 1 of 1');

    // The ping comes back as a prompt; it must not reset the counter.
    expect(run(['prompt'], JSON.stringify({ session_id: 'pilot', prompt: 'Stop hook feedback: Cache heartbeat: reply only \'ok\', no thinking, no tools.' })).code).toBe(0);
    // A ping sent under the skill's old name is still recognized as a ping.
    expect(run(['prompt'], JSON.stringify({ session_id: 'pilot', prompt: 'Stop hook feedback: Latido: respondé solo \'ok\', sin pensar ni usar herramientas.' })).code).toBe(0);
    expect(log('pilot')).not.toContain('cancelled');
    const second = run(['stop'], input('pilot'), { CACHE_HEARTBEAT_MAX: '1' });
    expect(second.code).toBe(0);
    expect(log('pilot')).toMatch(/pong\tctx=50000 cache_read=49898 cache_write=100/);
    expect(log('pilot')).toContain('cap\tpings=1');
  });

  test('a real prompt cancels the pending ping and resets the counter', async () => {
    run(['deny', `dir:${cwd}`]);
    run(['allow', 'waiting']);
    const child = spawn('bash', [SCRIPT, 'stop'], { env: env({ CACHE_HEARTBEAT_INTERVAL: '30' }) });
    child.stdin.end(input('waiting'));
    const exited = new Promise<number | null>(done => child.on('exit', (code, signal) => done(code ?? (signal ? -1 : null))));
    for (let i = 0; i < 50 && !log('waiting').includes('scheduled'); i++) { await Bun.sleep(100); }
    expect(run(['prompt'], JSON.stringify({ session_id: 'waiting', prompt: 'next task' })).code).toBe(0);
    expect(await exited).not.toBe(2);
    expect(log('waiting')).toContain('cancelled\treal prompt');
    expect(existsSync(join(home, 'sessions', 'waiting', 'count'))).toBe(false);
  });

  test('a session above the token limit is left alone', () => {
    run(['allow', 'huge']);
    const big = JSON.stringify({ session_id: 'huge', cwd, transcript_path: transcript('huge', 800_000) });
    expect(run(['stop'], big).code).toBe(0);
    expect(log('huge')).toContain('needs a handoff');
  });

  test('the global switch stops every ping', () => {
    run(['allow', 'switched']);
    run(['off']);
    expect(run(['stop'], input('switched')).code).toBe(0);
    run(['on']);
    expect(run(['stop'], input('switched')).code).toBe(2);
  });

  test('install is a dry run by default, idempotent, and uninstall removes only its hooks', () => {
    const settings = join(root, 'settings.json');
    const other = { type: 'command', command: 'other.sh' };
    writeFileSync(settings, JSON.stringify({ model: 'x', hooks: { Stop: [{ hooks: [other] }] } }));
    expect(run(['install', settings]).out).toContain('dry run');
    expect(settingsOf(settings).hooks.Stop).toHaveLength(1);

    run(['install', settings, '--apply']);
    run(['install', settings, '--apply']);
    const installed = settingsOf(settings);
    expect(installed.model).toBe('x');
    expect(installed.hooks.Stop).toHaveLength(2);
    expect(installed.hooks.Stop[1].hooks[0]).toMatchObject({ asyncRewake: true, timeout: 3600 });
    expect(installed.hooks.UserPromptSubmit).toHaveLength(1);

    run(['uninstall', settings, '--apply']);
    expect(settingsOf(settings).hooks).toEqual({ Stop: [{ hooks: [other] }] });
  });

  test('install swaps hooks still pointing at the old latido.sh for the new ones in one write', () => {
    const settings = join(root, 'legacy-settings.json');
    const old = (arg: string) => ({ type: 'command', command: `/x/skills/latido/scripts/latido.sh ${arg}` });
    writeFileSync(settings, JSON.stringify({ hooks: {
      Stop: [{ hooks: [old('stop')] }],
      UserPromptSubmit: [{ hooks: [old('prompt')] }],
      SessionEnd: [{ hooks: [old('end')] }],
    } }));
    run(['install', settings, '--apply']);
    const text = readFileSync(settings, 'utf8');
    expect(text).not.toContain('/latido.sh');
    const installed = settingsOf(settings);
    for (const event of ['Stop', 'UserPromptSubmit', 'SessionEnd']) { expect(installed.hooks[event]).toHaveLength(1); }
    expect(installed.hooks.Stop[0].hooks[0]).toMatchObject({ asyncRewake: true, timeout: 3600 });
  });

  test('the first run under the new name copies the old state, logs included', () => {
    const profile = join(root, 'profile');
    mkdirSync(join(profile, 'latido', 'sessions', 'old-session'), { recursive: true });
    writeFileSync(join(profile, 'latido', 'allowlist'), 'old-session\n');
    writeFileSync(join(profile, 'latido', 'sessions', 'old-session', 'latido.log'), '2026-12-05T00:00:00Z\tturn\tctx=1 cache_read=1 cache_write=0 input=0 output=0\n');
    const profileEnv = { ...base, HOME: root, CLAUDE_CONFIG_DIR: profile };
    const migrated = (args: string[]) => spawnSync('bash', [SCRIPT, ...args], { encoding: 'utf8', timeout: 20_000, env: profileEnv });
    expect(migrated(['list']).stdout).toContain('old-session');
    expect(readFileSync(join(profile, 'cache-heartbeat', 'allowlist'), 'utf8')).toBe('old-session\n');
    expect(existsSync(join(profile, 'cache-heartbeat', 'sessions', 'old-session', 'cache-heartbeat.log'))).toBe(true);
    expect(existsSync(join(profile, 'cache-heartbeat', 'sessions', 'old-session', 'latido.log'))).toBe(false);
    expect(migrated(['report']).stdout).toContain('old-session');
    // The old folder stays, and a second run does not copy over newer state.
    writeFileSync(join(profile, 'cache-heartbeat', 'allowlist'), 'new-only\n');
    migrated(['list']);
    expect(readFileSync(join(profile, 'cache-heartbeat', 'allowlist'), 'utf8')).toBe('new-only\n');
    expect(existsSync(join(profile, 'latido', 'allowlist'))).toBe(true);
  });
});
