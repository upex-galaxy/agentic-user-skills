import { chmodSync, existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { afterAll, describe, expect, test } from 'bun:test';
import { ciLimit } from '../engine/ci-limit.ts';
import { findChrome, isHeadlessShell, launchChrome, sandboxArgs, systemChromePaths } from './chrome.ts';

const temps: string[] = [];
const temp = (p: string) => {
  const d = mkdtempSync(join(tmpdir(), p));
  temps.push(d);
  return d;
};
afterAll(() => { for (const d of temps) { rmSync(d, { recursive: true, force: true }); } });

const touch = (p: string) => {
  mkdirSync(dirname(p), { recursive: true });
  writeFileSync(p, '');
  return p;
};
const CFT = 'Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing';

describe('sandbox', () => {
  const cloud = { CLAUDE_CODE_REMOTE: 'true' };

  test('only root in a Linux cloud session turns it off', () => {
    expect(sandboxArgs('linux', 0, cloud)).toEqual(['--no-sandbox']);
  });

  test('never on a local machine, never for a normal user', () => {
    expect(sandboxArgs('linux', 0, {})).toEqual([]);
    expect(sandboxArgs('linux', 0, { CLAUDE_CODE_REMOTE: 'false' })).toEqual([]);
    expect(sandboxArgs('linux', 1000, cloud)).toEqual([]);
    expect(sandboxArgs('darwin', 0, cloud)).toEqual([]);
  });
});

describe('chrome discovery order (fake directory tree)', () => {
  const none = { env: {}, systemPaths: [], which: () => null };

  test('EXPLAIN_CHROME wins, and a missing one is an error, not a silent fallback', () => {
    const home = temp('explain-chrome-');
    const forced = touch(join(home, 'my-chrome'));
    const system = touch(join(home, 'Applications/Chrome'));
    expect(findChrome({ ...none, home, env: { EXPLAIN_CHROME: forced }, systemPaths: [system] })).toBe(forced);
    expect(() => findChrome({ ...none, home, env: { EXPLAIN_CHROME: join(home, 'gone') } })).toThrow('EXPLAIN_CHROME');
  });

  test('system Chrome, then the newest full Playwright browser (numeric revision), then PATH, then the headless shell', () => {
    const home = temp('explain-chrome-');
    const cache = join(home, 'Library/Caches/ms-playwright');
    const shell = touch(join(cache, 'chromium_headless_shell-1300/chrome-headless-shell-mac-arm64/chrome-headless-shell'));
    expect(findChrome({ ...none, home })).toBe(shell);
    expect(findChrome({ ...none, home, which: n => n === 'chromium' ? '/usr/bin/chromium' : null })).toBe('/usr/bin/chromium');
    const old = touch(join(cache, 'chromium-999/chrome-mac/Chromium.app/Contents/MacOS/Chromium'));
    expect(findChrome({ ...none, home })).toBe(old);
    const newest = touch(join(cache, 'chromium-1254/chrome-mac-arm64', CFT));
    touch(join(cache, 'chromium-1223/chrome-mac-arm64', CFT));
    expect(findChrome({ ...none, home, which: () => '/usr/bin/chromium' })).toBe(newest);
    const system = touch(join(home, 'Google Chrome'));
    expect(findChrome({ ...none, home, systemPaths: [system] })).toBe(system);
  });

  test('the Linux cache layout and PLAYWRIGHT_BROWSERS_PATH are searched', () => {
    const home = temp('explain-chrome-');
    const linux = touch(join(home, '.cache/ms-playwright/chromium-1254/chrome-linux64/chrome'));
    expect(findChrome({ ...none, home })).toBe(linux);
    const custom = temp('explain-pw-');
    const pinned = touch(join(custom, 'chromium-2000/chrome-linux/chrome'));
    expect(findChrome({ ...none, home, env: { PLAYWRIGHT_BROWSERS_PATH: custom } })).toBe(pinned);
  });

  test('the Windows layouts: installer paths from the environment, and the Playwright cache under LOCALAPPDATA', () => {
    const paths = systemChromePaths('win32', { 'PROGRAMFILES': 'P1', 'PROGRAMFILES(X86)': 'P2', 'LOCALAPPDATA': 'L3' }, 'H');
    expect(paths).toHaveLength(3);
    for (const [i, root] of ['P1', 'P2', 'L3'].entries()) { expect(paths[i].startsWith(root)).toBe(true); expect(paths[i].endsWith('chrome.exe')).toBe(true); }
    expect(systemChromePaths('linux')).toEqual([]);
    expect(systemChromePaths('darwin', {}, '/h')).toHaveLength(2);
    const local = temp('explain-localappdata-');
    const exe = touch(join(local, 'ms-playwright/chromium-1300/chrome-win/chrome.exe'));
    expect(findChrome({ ...none, home: temp('explain-chrome-'), env: { LOCALAPPDATA: local } })).toBe(exe);
    const shell = touch(join(local, 'ms-playwright/chromium_headless_shell-1300/chrome-headless-shell-win64/chrome-headless-shell.exe'));
    expect(isHeadlessShell(shell)).toBe(true);
  });

  test('headless shell detection', () => {
    expect(isHeadlessShell('/x/chromium_headless_shell-1254/chrome-headless-shell-mac-arm64/chrome-headless-shell')).toBe(true);
    expect(isHeadlessShell(`/x/chromium-1254/chrome-mac-arm64/${CFT}`)).toBe(false);
  });
});

describe('chrome process handling', () => {
  test('kill() leaves no profile even when a helper process writes into it after Chrome exits', async () => {
    const dir = temp('explain-late-writer-');
    const bin = join(dir, 'late-writer');
    // Like Chrome's helpers on Linux: exits on SIGTERM, but a child writes into the profile 0.3 s later.
    writeFileSync(bin, '#!/bin/sh\nfor a in "$@"; do case "$a" in --user-data-dir=*) P=$(printf %s "$a" | sed "s/^--user-data-dir=//");; esac; done\nmkdir -p "$P"\ntrap \'( sleep 0.3; mkdir -p "$P/late"; touch "$P/late/x" ) & exit 0\' TERM\nwhile :; do sleep 0.05; done\n');
    chmodSync(bin, 0o755);
    const chrome = launchChrome('http://127.0.0.1:1/', bin);
    await Bun.sleep(ciLimit(300, 3));
    await chrome.kill();
    await Bun.sleep(600);
    expect(existsSync(chrome.profile!)).toBe(false);
  }, 15_000);
  test('kill() returns within seconds even when the process ignores SIGTERM', async () => {
    const dir = temp('explain-stubborn-');
    const bin = join(dir, 'stubborn');
    writeFileSync(bin, '#!/bin/sh\ntrap \'\' TERM\necho "stubborn started" >&2\nwhile :; do sleep 0.1; done\n');
    chmodSync(bin, 0o755);
    const chrome = launchChrome('http://127.0.0.1:1/', bin);
    // The script must have set its trap and written to stderr before kill().
    await Bun.sleep(ciLimit(300, 3));
    const start = performance.now();
    await chrome.kill();
    expect(performance.now() - start).toBeLessThan(ciLimit(6500, 1.5));
    expect(chrome.stderrTail()).toContain('stubborn started');
  }, 15_000);
});
