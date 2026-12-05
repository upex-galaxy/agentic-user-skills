import { existsSync, mkdirSync, readdirSync, rmSync, statSync } from 'node:fs';
import { homedir } from 'node:os';
import { basename, join } from 'node:path';

export interface ChromeSearch {
  env: Record<string, string | undefined>
  home: string
  /** System Chrome install paths, checked in order. */
  systemPaths: string[]
  which: (name: string) => string | null
}

/** System Chrome install paths: the macOS app bundle, or the three places the Windows installer uses. Linux relies on PATH. */
export function systemChromePaths(platform: string = process.platform, env: Record<string, string | undefined> = process.env, home: string = homedir()): string[] {
  if (platform === 'darwin') {
    return ['/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', join(home, 'Applications/Google Chrome.app/Contents/MacOS/Google Chrome')];
  }
  if (platform === 'win32') {
    const exe = 'Google\\Chrome\\Application\\chrome.exe';
    return [env.PROGRAMFILES ?? 'C:\\Program Files', env['PROGRAMFILES(X86)'] ?? 'C:\\Program Files (x86)', env.LOCALAPPDATA ?? join(home, 'AppData', 'Local')].map(root => join(root, exe));
  }
  return [];
}

const defaultSearch = (): ChromeSearch => ({
  env: process.env,
  home: homedir(),
  systemPaths: systemChromePaths(),
  which: name => Bun.which(name),
});

/** The Playwright headless shell encodes full-range video (yuvj420p): fine for QA and stills, refused for export. */
export const isHeadlessShell = (binary: string) => /headless[-_]shell/.test(basename(binary));

const listDirs = (dir: string) => {
  try { return readdirSync(dir); }
  catch { return []; }
};

/** Playwright browser roots: PLAYWRIGHT_BROWSERS_PATH, then the macOS, Linux and Windows default caches. */
function playwrightRoots(s: ChromeSearch): string[] {
  const roots = [s.env.PLAYWRIGHT_BROWSERS_PATH, join(s.home, 'Library/Caches/ms-playwright'), join(s.home, '.cache/ms-playwright'), join(s.env.LOCALAPPDATA ?? join(s.home, 'AppData', 'Local'), 'ms-playwright')];
  return [...new Set(roots.filter((r): r is string => !!r && r !== '0' && existsSync(r)))];
}

/** Newest-first binaries under `<root>/<prefix><revision>/<platform dir>/<binary>`. */
function playwrightBinaries(s: ChromeSearch, prefix: string, binaries: (platformDir: string) => string[]): string[] {
  const found: { rev: number, path: string }[] = [];
  for (const root of playwrightRoots(s)) {
    for (const d of listDirs(root).filter(d => d.startsWith(prefix))) {
      const rev = Number(d.slice(prefix.length));
      if (!Number.isFinite(rev)) { continue; }
      for (const pd of listDirs(join(root, d))) {
        for (const rel of binaries(pd)) {
          const p = join(root, d, pd, rel);
          if (existsSync(p)) { found.push({ rev, path: p }); }
        }
      }
    }
  }
  return found.sort((a, b) => b.rev - a.rev).map(f => f.path);
}

const fullBrowser = (pd: string) => pd.startsWith('chrome-mac')
  ? ['Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing', 'Chromium.app/Contents/MacOS/Chromium']
  : pd.startsWith('chrome-linux') ? ['chrome'] : pd.startsWith('chrome-win') ? ['chrome.exe'] : [];
const headlessShell = (pd: string) => pd.startsWith('chrome-headless-shell') ? ['chrome-headless-shell', 'chrome-headless-shell.exe'] : [];

/**
 * Locate a Chrome/Chromium binary, or return null. Order: EXPLAIN_CHROME (an error when set but missing), system
 * Chrome, the newest full Playwright browser (Chrome for Testing or Chromium; macOS, Linux and Windows layouts), a browser on
 * PATH, and last the Playwright headless shell.
 */
export function findChrome(search: Partial<ChromeSearch> = {}): string | null {
  const s = { ...defaultSearch(), ...search };
  const forced = s.env.EXPLAIN_CHROME;
  if (forced) {
    if (!existsSync(forced)) { throw new Error(`EXPLAIN_CHROME is set but does not exist: ${forced}`); }
    return forced;
  }
  for (const p of s.systemPaths) { if (existsSync(p)) { return p; } }
  const playwright = playwrightBinaries(s, 'chromium-', fullBrowser);
  if (playwright.length) { return playwright[0]; }
  for (const name of ['google-chrome', 'google-chrome-stable', 'chromium', 'chromium-browser']) {
    const found = s.which(name);
    if (found) { return found; }
  }
  return playwrightBinaries(s, 'chromium_headless_shell-', headlessShell)[0] ?? null;
}

export interface ChromeHandle {
  binary: string
  /** Resolves with the exit code when Chrome exits on its own or is killed. */
  exited: Promise<number>
  /** The throwaway user-data-dir; Chrome writes DevToolsActivePort in it once the debugging port is open. */
  profile?: string
  /** The last lines Chrome wrote to stderr. */
  stderrTail: () => string
  /** SIGTERM, then SIGKILL after 3 s; returns within about 5 s whatever Chrome does. */
  kill: () => Promise<void>
}

const PROFILE_MAX_AGE_MS = 24 * 3600_000;
const TAIL_CHARS = 4096;

const within = async (p: Promise<unknown>, ms: number) => Promise.race([p.then(() => true), Bun.sleep(ms).then(() => false)]);

/** Remove throwaway profiles older than a day (left by an interrupted run). */
function sweepProfiles(root: string): void {
  const now = Date.now();
  for (const d of listDirs(root).filter(d => d.startsWith('p-'))) {
    try {
      if (now - statSync(join(root, d)).mtimeMs > PROFILE_MAX_AGE_MS) { rmSync(join(root, d), { recursive: true, force: true }); }
    }
    catch {}
  }
}

/**
 * Chrome refuses to start as root on Linux while its sandbox is on. Only a Claude Code cloud session
 * (`CLAUDE_CODE_REMOTE=true`) gets the sandbox turned off: a throwaway VM, never the user's own machine.
 */
export function sandboxArgs(platform: string = process.platform, uid = process.getuid?.(), env: Record<string, string | undefined> = process.env): string[] {
  return platform === 'linux' && uid === 0 && env.CLAUDE_CODE_REMOTE === 'true' ? ['--no-sandbox'] : [];
}

export interface LaunchOptions {
  /** Extra Chrome arguments, placed after the default ones and before the URL. */
  args?: string[]
}

/** Spawn headless Chrome on `url` with a throwaway profile under ~/.explain/chrome-profile. */
export function launchChrome(url: string, binary = findChrome(), options: LaunchOptions = {}): ChromeHandle {
  if (!binary) { throw new Error('No Chrome/Chromium found. Install Google Chrome, run `bunx playwright install chromium`, or set EXPLAIN_CHROME to a binary path.'); }
  const root = join(homedir(), '.explain', 'chrome-profile');
  mkdirSync(root, { recursive: true });
  sweepProfiles(root);
  const profile = join(root, `p-${process.pid}-${Date.now()}`);
  const args = [
    '--headless=new',
    ...sandboxArgs(),
    '--no-first-run',
    '--no-default-browser-check',
    // Without these, Chrome for Testing on macOS waits on the keychain and never loads the page.
    '--use-mock-keychain',
    '--password-store=basic',
    '--autoplay-policy=no-user-gesture-required',
    `--user-data-dir=${profile}`,
    ...(options.args ?? []),
    url,
  ];
  const proc = Bun.spawn([binary, ...args], { stdout: 'ignore', stderr: 'pipe' });
  // Drain stderr continuously (Chrome is chatty; a full pipe would block it) and keep only the tail.
  let tail = '';
  void (async () => {
    const decoder = new TextDecoder();
    const reader = proc.stderr.getReader();
    try {
      for (;;) {
        const { done, value } = await reader.read();
        if (done) { break; }
        tail = (tail + decoder.decode(value, { stream: true })).slice(-TAIL_CHARS);
      }
    }
    catch {}
  })();
  let killing: Promise<void> | undefined;
  return {
    binary,
    profile,
    exited: proc.exited,
    stderrTail: () => tail.trim().split('\n').slice(-12).join('\n'),
    async kill() {
      killing ??= (async () => {
        proc.kill('SIGTERM');
        if (!await within(proc.exited, 3000)) {
          proc.kill('SIGKILL');
          await within(proc.exited, 2000);
        }
        // Chrome's helper processes can outlive it for a moment and write into the profile again after a delete (seen on
        // Linux): delete, then confirm it stays gone, for up to 1.5 s. The profile is ours and disposable.
        const deadline = Date.now() + 1500;
        for (;;) {
          try { rmSync(profile, { recursive: true, force: true }); }
          catch {}
          await Bun.sleep(150);
          if (!existsSync(profile)) {
            await Bun.sleep(250);
            if (!existsSync(profile)) { return; }
          }
          if (Date.now() > deadline) { return; }
        }
      })();
      return killing;
    },
  };
}
