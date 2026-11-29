import { spawnSync } from 'node:child_process';
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
// Runs the real wake-on engine and pr-review preset against a fake `gh`. Needs bash and jq.
// CI runs it on Linux, so it also covers the GNU side of the shell code.
import { afterAll, describe, expect, test } from 'bun:test';

const ENGINE = resolve(import.meta.dir, '../skills/wake-on/scripts/wake-on.sh');
const root = mkdtempSync(join(tmpdir(), 'wake-on-test-'));
const state = join(root, 'state');
const bin = join(root, 'bin');
mkdirSync(bin, { recursive: true });

function script(path: string, body: string) {
  writeFileSync(path, `#!/bin/bash\n${body}\n`);
  chmodSync(path, 0o755);
}

script(join(bin, 'gh'), `
case "$*" in
  *"--json author"*) echo ann-dev ;;
  *"--json state"*) echo "pr:state=$(cat "$FAKE_GH/state") decision=none" ;;
  *"issues/comments/"*) echo "a body" ;;
  *"issues/1/comments"*) cat "$FAKE_GH/comments.json" ;;
  *) echo '[]' ;;
esac`);

function fixture(name: string) {
  const dir = join(root, name);
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, 'state'), 'OPEN\n');
  writeFileSync(join(dir, 'comments.json'), '[]\n');
  return dir;
}

function wo(fx: string, args: string[], path = '') {
  const run = spawnSync('bash', [ENGINE, ...args], {
    encoding: 'utf8',
    timeout: 25_000,
    env: { ...process.env, HOME: root, WAKE_ON_HOME: state, FAKE_GH: fx, PATH: [path, bin, process.env.PATH].filter(Boolean).join(':') },
  });
  return { code: run.status, out: `${run.stdout}${run.stderr}` };
}

const instance = (name: string) => join(state, 'instances', name);
const start = (fx: string, name: string, ...params: string[]) =>
  wo(fx, ['start', 'pr-review', name, 'REPO=o/r', 'PR=1', 'INTERVAL=1', ...params]);

async function until(check: () => boolean) {
  for (let i = 0; i < 100 && !check(); i++) { await Bun.sleep(100); }
  expect(check()).toBe(true);
}

function comment(id: number, login: string) {
  return { id, user: { login }, updated_at: `t${id}` };
}

afterAll(() => {
  const dir = join(state, 'instances');
  for (const name of existsSync(dir) ? readdirSync(dir) : []) { wo(root, ['stop', name]); }
  rmSync(root, { recursive: true, force: true });
});

describe('wake-on pr-review', () => {
  test('reports other people, ignoring only whole logins, then ends itself on merge', async () => {
    const fx = fixture('merge');
    expect(start(fx, 'merge', 'IGNORE=Noisy').code).toBe(0);
    // A heartbeat age that cannot be read shows up as 999999.
    expect(wo(fx, ['status', 'merge']).out).toMatch(/ALIVE .* last poll \d{1,2}s ago/);

    const comments = [comment(1, 'ann-dev'), comment(2, 'ann'), comment(3, 'noisy'), comment(4, 'ci[bot]')];
    writeFileSync(join(fx, 'comments.json'), JSON.stringify(comments));
    writeFileSync(join(fx, 'state'), 'MERGED\n');
    await until(() => existsSync(join(instance('merge'), 'ended')));

    expect(start(fx, 'merge').out).toContain('unread events');
    const woken = wo(fx, ['wake', 'merge']);
    expect(woken.code).toBe(0);
    expect(woken.out).toContain('PR COMMENT ann |');
    expect(woken.out).not.toMatch(/COMMENT (?:ann-dev|noisy|ci\[bot\])/);
    expect(woken.out).toContain('WATCH ENDED: PR merged');
    expect(start(fx, 'merge').out).toContain('all its events were delivered');
    expect(wo(fx, ['status', 'merge']).out).toContain('merge: ENDED');
  }, 30_000);

  test('keeps ignoring the SELF login saved by an older watch', async () => {
    const fx = fixture('legacy');
    expect(start(fx, 'legacy', 'SELF=me-user').code).toBe(0);
    writeFileSync(join(fx, 'comments.json'), JSON.stringify([comment(5, 'me-user'), comment(6, 'zed')]));
    const events = join(instance('legacy'), 'events.log');
    await until(() => readFileSync(events, 'utf8').includes('COMMENT zed'));
    expect(readFileSync(events, 'utf8')).not.toContain('me-user');
  }, 30_000);

  test('delivers the last event when the watcher ends while wake is reading', () => {
    const fx = fixture('race');
    const dir = instance('race');
    mkdirSync(dir, { recursive: true });
    writeFileSync(join(dir, 'meta.env'), 'PRESET=pr-review\n');
    writeFileSync(join(dir, 'events.log'), '');
    // A `wc` that lets the watcher finish right after the events were counted.
    const shim = join(root, 'race-bin');
    mkdirSync(shim);
    script(join(shim, 'wc'), `
out=$(PATH="\${PATH#*:}" wc "$@")
if [ ! -f "${dir}/ended" ]; then echo "EVENT x WATCH ENDED: PR merged" >> "${dir}/events.log"; : > "${dir}/ended"; fi
echo "$out"`);
    const woken = wo(fx, ['wake', 'race'], shim);
    expect(woken.code).toBe(0);
    expect(woken.out).toContain('EVENT x WATCH ENDED');
  }, 30_000);
});
