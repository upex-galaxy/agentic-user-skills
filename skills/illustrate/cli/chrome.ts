// Finds a Chrome or Chromium and runs it headless with a debugging port, for `finalize`. Runtime built-ins only.
import { existsSync, mkdtempSync, rmSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { join } from 'node:path';
import { CdpClient } from './cdp.ts';

/** System Chrome paths: macOS app bundles, the Windows installer folders. Linux relies on PATH. */
export function systemChromePaths(platform: string = process.platform, env: Record<string, string | undefined> = process.env, home: string = homedir()): string[] {
  if (platform === 'darwin') {
    return ['/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', join(home, 'Applications/Google Chrome.app/Contents/MacOS/Google Chrome'), '/Applications/Chromium.app/Contents/MacOS/Chromium'];
  }
  if (platform === 'win32') {
    const exe = 'Google\\Chrome\\Application\\chrome.exe';
    return [env.PROGRAMFILES ?? 'C:\\Program Files', env['PROGRAMFILES(X86)'] ?? 'C:\\Program Files (x86)', env.LOCALAPPDATA ?? join(home, 'AppData', 'Local')].map(root => join(root, exe));
  }
  return [];
}

/** ILLUSTRATE_CHROME (an error when set but missing), a system Chrome, then Chrome or Chromium on PATH. Null when none. */
export function findChrome(env: Record<string, string | undefined> = process.env, which: (name: string) => string | null = n => Bun.which(n)): string | null {
  const forced = env.ILLUSTRATE_CHROME;
  if (forced) {
    if (!existsSync(forced)) { throw new Error(`ILLUSTRATE_CHROME is set but does not exist: ${forced}`); }
    return forced;
  }
  for (const p of systemChromePaths(process.platform, env)) { if (existsSync(p)) { return p; } }
  for (const name of ['google-chrome', 'google-chrome-stable', 'chromium', 'chromium-browser', 'chrome']) {
    const found = which(name);
    if (found) { return found; }
  }
  return null;
}

export interface Session {
  cdp: CdpClient
  close: () => Promise<void>
}

/** Starts headless Chrome on a free-ish port with a throwaway profile and connects to its page. */
export async function openSession(binary: string): Promise<Session> {
  const profile = mkdtempSync(join(tmpdir(), 'illustrate-chrome-'));
  const port = 9200 + Math.floor(Math.random() * 700);
  const proc = Bun.spawn([binary, '--headless=new', '--no-first-run', '--no-default-browser-check', '--use-mock-keychain', '--password-store=basic', '--hide-scrollbars', '--disable-gpu', '--no-sandbox', `--remote-debugging-port=${port}`, `--user-data-dir=${profile}`, 'about:blank'], { stdout: 'ignore', stderr: 'ignore' });
  const close = async () => {
    proc.kill('SIGTERM');
    await Promise.race([proc.exited, Bun.sleep(3000)]);
    if (proc.exitCode === null) { proc.kill('SIGKILL'); }
    await Bun.sleep(200);
    rmSync(profile, { recursive: true, force: true });
  };
  try {
    let wsUrl = '';
    for (let i = 0; i < 150 && !wsUrl; i++) {
      try {
        const list = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json() as Array<{ type: string, webSocketDebuggerUrl: string }>;
        wsUrl = list.find(t => t.type === 'page')?.webSocketDebuggerUrl ?? '';
      }
      catch { await Bun.sleep(200); }
    }
    if (!wsUrl) { throw new Error('Chrome did not open its debugging port'); }
    return { cdp: await CdpClient.connect(wsUrl), close };
  }
  catch (err) {
    await close();
    throw err;
  }
}
