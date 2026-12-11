import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
// The wake-on slack-reply preset and its slack-wait.ts script, against a fake Slack API on loopback.
// No real token or workspace: the fake accepts one invented token and serves invented messages.
import { afterAll, describe, expect, test } from 'bun:test';
import { formatMessage, parseArgs, pickMessages, resolveToken } from '../skills/wake-on/scripts/slack-wait.ts';

const SCRIPT = resolve(import.meta.dir, '../skills/wake-on/scripts/slack-wait.ts');
const ENGINE = resolve(import.meta.dir, '../skills/wake-on/scripts/wake-on.sh');
const TOKEN = 'xoxp-test-not-a-real-token';
const root = mkdtempSync(join(tmpdir(), 'slack-wait-test-'));

let messages: { ts: string, user: string, text: string }[] = [];
const server = Bun.serve({
  port: 0,
  hostname: '127.0.0.1',
  fetch(req) {
    const url = new URL(req.url);
    if (req.headers.get('authorization') !== `Bearer ${TOKEN}`) { return Response.json({ ok: false, error: 'invalid_auth' }); }
    if (url.pathname === '/auth.test') { return Response.json({ ok: true, user_id: 'U0TEST' }); }
    if (url.pathname === '/conversations.history') {
      if (url.searchParams.get('channel') === 'C0MISSING') { return Response.json({ ok: false, error: 'channel_not_found' }); }
      const oldest = Number(url.searchParams.get('oldest') ?? 0);
      return Response.json({ ok: true, messages: messages.filter(m => Number(m.ts) > oldest).reverse() });
    }
    return Response.json({ ok: false, error: 'unknown_method' });
  },
});

// Async on purpose: a synchronous spawn would block the event loop that serves the fake API.
async function run(cmd: string, args: string[], env: Record<string, string> = {}) {
  const p = Bun.spawn([cmd, ...args], {
    stdout: 'pipe',
    stderr: 'pipe',
    env: { ...process.env, SLACK_USER_TOKEN: '', SLACK_WAIT_STORE: 'off', SLACK_API_URL: `http://127.0.0.1:${server.port}`, WAKE_ON_HOME: join(root, 'state'), ...env },
  });
  const [out, err, code] = await Promise.all([new Response(p.stdout).text(), new Response(p.stderr).text(), p.exited]);
  return { code, out, err };
}

afterAll(async () => {
  await run('bash', [ENGINE, 'stop', 'slack-e2e']);
  await server.stop(true);
  rmSync(root, { recursive: true, force: true });
});

describe('slack-wait.ts', () => {
  test('parses ids and rejects bad ones', () => {
    expect(parseArgs(['--channel', 'D0AB', '--user', 'U0CD'], 100).oldest).toBe('100.000000');
    expect(() => parseArgs(['--channel', 'general', '--user', 'U0CD'], 0)).toThrow();
    expect(() => parseArgs(['--channel', 'C0AB', '--user', 'U0CD', '--interval', '5'], 0)).toThrow();
  });

  test('picks only the person, after oldest, oldest first', () => {
    const got = pickMessages([
      { ts: '30.0', user: 'U1', text: 'b' },
      { ts: '10.0', user: 'U1', text: 'old' },
      { ts: '20.0', user: 'U1', text: 'a' },
      { ts: '25.0', user: 'U2', text: 'other' },
    ], 'U1', '15.0');
    expect(got.map(m => m.text)).toEqual(['a', 'b']);
    expect(formatMessage({ ts: '1.0', user: 'U1', text: 'hi\nthere', edited: { ts: '2.0' } })).toBe('1.0\tU1\thi there (edited 2.0)');
  });

  test('token order: env first, then the store', () => {
    expect(resolveToken({ SLACK_USER_TOKEN: 'a' }, () => 'b')).toEqual({ token: 'a', source: 'env' });
    expect(resolveToken({}, () => 'b')).toEqual({ token: 'b', source: 'store' });
    expect(resolveToken({}, () => null).source).toBe('none');
  });

  test('no token: exit 3 with the setup pointer', async () => {
    const r = await run('bun', [SCRIPT, '--channel', 'C0AB', '--user', 'U0CD']);
    expect(r.code).toBe(3);
    expect(r.err).toContain('references/slack-wait.md');
  });

  test('a refused conversation is exit 3, a reply is exit 0, silence is exit 4', async () => {
    messages = [{ ts: '200.000001', user: 'U0CD', text: 'yes, go ahead' }];
    expect((await run('bun', [SCRIPT, '--channel', 'C0MISSING', '--user', 'U0CD'], { SLACK_USER_TOKEN: TOKEN })).code).toBe(3);
    const found = await run('bun', [SCRIPT, '--channel', 'C0AB', '--user', 'U0CD', '--oldest', '100'], { SLACK_USER_TOKEN: TOKEN });
    expect(found.code).toBe(0);
    expect(found.out).toBe('200.000001\tU0CD\tyes, go ahead\n');
    const quiet = await run('bun', [SCRIPT, '--channel', 'C0AB', '--user', 'U0CD', '--oldest', '300', '--max-wait', '1'], { SLACK_USER_TOKEN: TOKEN });
    expect(quiet.code).toBe(4);
    expect(quiet.out).toContain('--oldest 300');
  });
});

describe('wake-on slack-reply preset', () => {
  test('a new reply becomes a SLACK REPLY event', async () => {
    messages = [{ ts: '9999999999.000001', user: 'U0CD', text: 'looks good' }];
    const started = await run('bash', [ENGINE, 'start', 'slack-reply', 'slack-e2e', 'CHANNEL=C0AB', 'FROM=U0CD', 'OLDEST=100', 'INTERVAL=30'], { SLACK_USER_TOKEN: TOKEN, WAKE_ON_TEST_DROP: '1' });
    expect(started.out).toContain('started');
    const woke = await run('bash', [ENGINE, 'wake', 'slack-e2e'], { SLACK_USER_TOKEN: TOKEN });
    expect(woke.code).toBe(0);
    expect(woke.out).toContain('SLACK REPLY ts=9999999999.000001 U0CD looks good');
    expect((await run('bash', [ENGINE, 'stop', 'slack-e2e'])).out).toContain('stopped');
  });

  test('start refuses without a token and says why', async () => {
    const r = await run('bash', [ENGINE, 'start', 'slack-reply', 'slack-none', 'CHANNEL=C0AB', 'FROM=U0CD']);
    expect(r.code).toBe(1);
    expect(r.err).toContain('no Slack token');
    expect(existsSync(join(root, 'state/instances/slack-none/meta.env'))).toBe(true);
    expect(readFileSync(join(root, 'state/instances/slack-none/meta.env'), 'utf8')).not.toContain('OLDEST');
  }, 40_000);
});
