/**
 * MKD (`mkd`) - named local URLs through portless.
 *
 * A served deck (Orca flow, `--wait`) listens on a loopback port. When the
 * portless proxy (https://portless.sh) is already running in plain HTTP, the
 * deck also gets a stable readable name, `http://mkd-<name>.localhost:<proxy
 * port>/`, registered with `portless alias` and removed again on exit. The
 * name says what the server is, and the origin stays the same even when the
 * deck's port moves, so saved answers survive a busy port.
 *
 * Safety contract (owner decision): mkd never STARTS the proxy, never asks
 * for HTTPS, never touches the trust store, the hosts file or sudo. It only
 * attaches to a proxy that already answers in plain HTTP. Every spawn runs
 * with stdin closed and `PORTLESS_SYNC_HOSTS=0`. Anything unexpected falls
 * back to the plain loopback URL with one warning on stderr.
 *
 * Every spawn and fetch goes through injectable seams so the decision logic
 * is unit-testable without portless installed (see `portless.test.ts`).
 *
 * Bun built-ins only, zero external deps (stays extractable).
 */

// ============================================================================
// SEAMS (injectable)
// ============================================================================

export interface PortlessRunOutput {
  /** Exit code, or null when the process could not be spawned / timed out. */
  code: number | null
  stdout: string
  stderr: string
}

export type PortlessRunner = (cmd: string[], timeoutMs: number) => Promise<PortlessRunOutput>;

/** Resolves when `url` answers over HTTP with any status; null when nothing answers. */
export type Probe = (url: string, timeoutMs: number) => Promise<{ status: number, body: string } | null>;

/** Environment every portless spawn gets: never write /etc/hosts (that needs root). */
const SAFE_ENV = { PORTLESS_SYNC_HOSTS: '0' };

/** Default runner: stdin closed, stdout + stderr captured, killed after `timeoutMs`. Never throws. */
export const defaultPortlessRunner: PortlessRunner = async (cmd, timeoutMs) => {
  let proc: ReturnType<typeof Bun.spawn>;
  try {
    proc = Bun.spawn(cmd, {
      stdin: 'ignore',
      stdout: 'pipe',
      stderr: 'pipe',
      env: { ...process.env, ...SAFE_ENV },
    });
  }
  catch {
    return { code: null, stdout: '', stderr: '' };
  }
  let timedOut = false;
  const timer = setTimeout(() => {
    timedOut = true;
    proc.kill();
  }, timeoutMs);
  try {
    const [stdout, stderr, code] = await Promise.all([
      new Response(proc.stdout as ReadableStream).text(),
      new Response(proc.stderr as ReadableStream).text(),
      proc.exited,
    ]);
    return { code: timedOut ? null : code, stdout, stderr };
  }
  catch {
    return { code: null, stdout: '', stderr: '' };
  }
  finally {
    clearTimeout(timer);
  }
};

/** Default probe: one GET, no redirects followed, aborted after `timeoutMs`. Never throws. */
export const defaultProbe: Probe = async (url, timeoutMs) => {
  try {
    const response = await fetch(url, {
      redirect: 'manual',
      signal: AbortSignal.timeout(timeoutMs),
    });
    const body = await response.text();
    return { status: response.status, body };
  }
  catch {
    return null;
  }
};

const RUN_TIMEOUT_MS = 5000;
const PROBE_TIMEOUT_MS = 2000;

// ============================================================================
// NAMING
// ============================================================================

/** DNS label limit (63) minus the `mkd-` prefix. */
const MAX_SLUG = 59;

/**
 * The route name for a deck: `mkd-<slug>`, where the slug is the deck name
 * lowercased with every run of characters outside [a-z0-9] turned into one
 * hyphen. Stable per deck, a valid DNS label.
 */
export function deckRouteName(deckName: string): string {
  const slug = deckName
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, MAX_SLUG)
    .replace(/-+$/, '');
  return `mkd-${slug || 'deck'}`;
}

// ============================================================================
// REGISTER + RELEASE
// ============================================================================

export type PortlessRoute
  = | { ok: true, name: string, url: string }
    | { ok: false, reason: string };

export interface RegisterOptions {
  /** Deck name (spec name or session). */
  deckName: string
  /** Loopback port the deck server is bound to. */
  port: number
  /** Absolute path of the portless executable, or null when it is not installed. */
  bin: string | null
  run?: PortlessRunner
  probe?: Probe
}

/** Find the portless executable on PATH. */
export function findPortless(): string | null {
  return Bun.which('portless');
}

/**
 * Register `mkd-<name>` -> 127.0.0.1:<port> with a running HTTP proxy and
 * check it serves the deck. Returns the named URL, or a reason to fall back.
 * A route this call registered but could not verify is removed again.
 */
export async function registerDeckRoute(opts: RegisterOptions): Promise<PortlessRoute> {
  const run = opts.run ?? defaultPortlessRunner;
  const probe = opts.probe ?? defaultProbe;
  const name = deckRouteName(opts.deckName);

  if (!opts.bin) {
    return { ok: false, reason: 'portless is not installed' };
  }

  // 1. The URL the proxy would serve for this name. `get` only composes it:
  // it starts nothing. --no-worktree keeps the branch prefix out of the name.
  const got = await run([opts.bin, 'get', name, '--no-worktree'], RUN_TIMEOUT_MS);
  const composed = got.code === 0 ? got.stdout.trim().split('\n').pop()?.trim() ?? '' : '';
  let url: URL;
  try {
    url = new URL(composed);
  }
  catch {
    return { ok: false, reason: `\`portless get\` returned no URL${got.stderr ? ` (${firstLine(got.stderr)})` : ''}` };
  }
  if (url.protocol !== 'http:') {
    return { ok: false, reason: `the proxy is set to ${url.protocol.replace(':', '')}; mkd only uses a plain HTTP proxy (start it with \`portless proxy start --unprivileged -p 1355 --no-tls\`)` };
  }

  // 2. The proxy must already be up. mkd never starts it: `alias` on a
  // stopped proxy could try to start one on a privileged port.
  const before = await probe(url.href, PROBE_TIMEOUT_MS);
  if (before === null) {
    return { ok: false, reason: `the portless proxy is not running (nothing answers at ${url.origin})` };
  }

  // 3. Register the static route (replaces an earlier alias of the same name).
  const alias = await run([opts.bin, 'alias', name, String(opts.port)], RUN_TIMEOUT_MS);
  if (alias.code !== 0) {
    return { ok: false, reason: `\`portless alias ${name} ${opts.port}\` failed${alias.stderr ? `: ${firstLine(alias.stderr)}` : ''}` };
  }

  // 4. The named URL must serve the deck page, not a proxy error.
  const after = await probe(url.href, PROBE_TIMEOUT_MS);
  if (after === null || after.status !== 200 || !after.body.includes('<html')) {
    await releaseDeckRoute({ name, bin: opts.bin, run });
    return { ok: false, reason: `the route ${name} did not serve the deck (status ${after?.status ?? 'none'})` };
  }

  const href = url.pathname === '/' ? url.href : `${url.origin}/`;
  return { ok: true, name, url: href };
}

/** Remove the static route. Best-effort, never throws. */
export async function releaseDeckRoute(opts: { name: string, bin: string, run?: PortlessRunner }): Promise<boolean> {
  const run = opts.run ?? defaultPortlessRunner;
  const out = await run([opts.bin, 'alias', '--remove', opts.name], RUN_TIMEOUT_MS);
  return out.code === 0;
}

function firstLine(text: string): string {
  return text.trim().split('\n')[0]?.trim() ?? '';
}
