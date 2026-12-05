import { spawn, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
// Runs the real latido hook script with fake hook input. Needs bash and jq.
import { afterAll, describe, expect, test } from 'bun:test';

const SCRIPT = resolve(import.meta.dir, '../skills/latido/scripts/latido.sh');
const root = mkdtempSync(join(tmpdir(), 'latido-test-'));
const home = join(root, 'state');
const cwd = join(root, 'project');
mkdirSync(cwd, { recursive: true });

// The test runner itself may run inside Orca or a cloud session: none of that may leak in.
const base: Record<string, string> = {};
for (const [k, v] of Object.entries(process.env)) {
  if (v !== undefined && !/^(?:ORCA_|CLAUDE_CODE_REMOTE$|LATIDO_)/.test(k)) { base[k] = v; }
}

function env(extra: Record<string, string> = {}) {
  return { ...base, HOME: root, LATIDO_HOME: home, LATIDO_INTERVAL: '1', LATIDO_SETTLE: '0', ...extra };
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
  const path = join(home, 'sessions', session, 'latido.log');
  return existsSync(path) ? readFileSync(path, 'utf8') : '';
}

afterAll(() => rmSync(root, { recursive: true, force: true }));

describe('latido', () => {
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
    const first = run(['stop'], input('pilot'), { LATIDO_MAX: '1' });
    expect(first.code).toBe(2);
    expect(first.err).toContain('Latido:');
    expect(log('pilot')).toContain('fired\tping 1 of 1');

    // The ping comes back as a prompt; it must not reset the counter.
    expect(run(['prompt'], JSON.stringify({ session_id: 'pilot', prompt: 'Stop hook feedback: Latido: respondé solo \'ok\', sin pensar ni usar herramientas.' })).code).toBe(0);
    const second = run(['stop'], input('pilot'), { LATIDO_MAX: '1' });
    expect(second.code).toBe(0);
    expect(log('pilot')).toMatch(/pong\tctx=50000 cache_read=49898 cache_write=100/);
    expect(log('pilot')).toContain('cap\tpings=1');
  });

  test('a real prompt cancels the pending ping and resets the counter', async () => {
    run(['deny', `dir:${cwd}`]);
    run(['allow', 'waiting']);
    const child = spawn('bash', [SCRIPT, 'stop'], { env: env({ LATIDO_INTERVAL: '30' }) });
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
});
