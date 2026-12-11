#!/usr/bin/env bun
/**
 * Wait, at zero model tokens, until one person writes in one Slack conversation.
 * Read-only: it calls `auth.test`, `conversations.history` and `conversations.replies`, never posts.
 * Runtime built-ins only (`node:` modules and fetch), so it travels with the wake-on skill. Run it with Bun.
 *
 *   bun slack-wait.ts --channel <C/G/D id> --user <U id> [--thread <ts>] [--oldest <ts>] [--interval 60] [--max-wait 7000]
 *   bun slack-wait.ts --snapshot --channel <id> --user <U id> --oldest <ts> [--thread <ts>]   (one poll, used by the slack-reply preset)
 *   bun slack-wait.ts --check             (is there a token, and does Slack accept it)
 *   <secret-manager read> | bun slack-wait.ts --cache-token   (once per machine, and after a rotation)
 *   bun slack-wait.ts --clear-token
 *
 * Token: a Slack USER token (xoxp-) with the history scopes. First found wins, never printed:
 *   1. `SLACK_USER_TOKEN` in the environment (cloud sessions, CI, Windows)
 *   2. the OS secure store: macOS Keychain (`security`), Linux Secret Service (`secret-tool`). Reading it
 *      never prompts, so an unattended wait is not blocked by a secret manager. `SLACK_WAIT_STORE=off` skips it.
 * `--cache-token` fills step 2: it reads the token from stdin when piped, else runs `SLACK_USER_TOKEN_CMD`
 * (for example `op read op://<vault>/<item>/credential`) once. Nothing at wait time ever asks the manager.
 *
 * Exit codes:
 *   0  a message from --user appeared; one line `ts<TAB>user<TAB>text` per message is printed
 *   2  the API failed 10 polls in a row (network, Slack error); in --snapshot mode, this one poll failed
 *   3  no token, or Slack refused the token or the conversation (not_authed, missing_scope, channel_not_found)
 *   4  --max-wait passed with no message: re-arm with the `--oldest` it printed
 *   64 bad arguments
 */

import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import process from 'node:process';

export interface SlackMessage {
  ts: string
  user?: string
  text?: string
  subtype?: string
  edited?: { ts?: string }
}

export interface Options {
  channel: string
  user: string
  thread?: string
  oldest: string
  intervalSec: number
  maxWaitSec: number
}

export type PollResult
  = | { kind: 'ok', found: SlackMessage[], newestTs: string }
    | { kind: 'auth-error', error: string }
    | { kind: 'error', error: string, retryAfterSec?: number };

export const EXIT = { found: 0, apiFailing: 2, auth: 3, timeout: 4, usage: 64 } as const;

const NAME = 'slack-wait';
const STORE_SERVICE = 'wake-on-slack-user-token';
const STORE_LABEL = 'wake-on Slack user token';

const AUTH_ERRORS = new Set([
  'not_authed',
  'invalid_auth',
  'account_inactive',
  'token_revoked',
  'token_expired',
  'missing_scope',
  'no_permission',
  'not_allowed_token_type',
  'channel_not_found',
  'not_in_channel',
]);

const SETUP_HINT = 'Setup: <wake-on>/references/slack-wait.md. Set SLACK_USER_TOKEN, or cache the token once with '
  + '`<read from your secret manager> | bun <wake-on>/scripts/slack-wait.ts --cache-token`.';

function apiBase(): string {
  return (process.env.SLACK_API_URL || 'https://slack.com/api').replace(/\/$/, '');
}

// ---------------------------------------------------------------------------
// token: env, then OS secure store
// ---------------------------------------------------------------------------

type Store = 'keychain' | 'secret-service' | null;

function store(): Store {
  if (process.env.SLACK_WAIT_STORE === 'off') { return null; }
  if (process.platform === 'darwin') { return 'keychain'; }
  if (process.platform === 'linux') { return 'secret-service'; }
  return null;
}

function storeName(): string {
  const s = store();
  if (s === 'keychain') { return 'macOS Keychain'; }
  if (s === 'secret-service') { return 'Linux Secret Service'; }
  return 'no secure store on this system';
}

function account(): string {
  return process.env.USER || process.env.USERNAME || 'default';
}

function storeRead(): string | null {
  const s = store();
  if (!s) { return null; }
  try {
    const value = s === 'keychain'
      ? execFileSync('security', ['find-generic-password', '-a', account(), '-s', STORE_SERVICE, '-w'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'], timeout: 15_000 })
      : execFileSync('secret-tool', ['lookup', 'service', STORE_SERVICE, 'account', account()], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'], timeout: 15_000 });
    return value.trim() || null;
  }
  catch {
    return null;
  }
}

/** macOS `security` takes the value as an argument (visible to the same user's `ps` for a moment); Linux reads stdin. */
function storeWrite(token: string): void {
  const s = store();
  if (!s) { throw new Error(`${storeName()} (${process.platform}). Use SLACK_USER_TOKEN in the environment instead`); }
  try {
    if (s === 'keychain') {
      execFileSync('security', ['add-generic-password', '-a', account(), '-s', STORE_SERVICE, '-l', STORE_LABEL, '-U', '-w', token], { stdio: ['ignore', 'ignore', 'pipe'], timeout: 15_000 });
    }
    else {
      execFileSync('secret-tool', ['store', `--label=${STORE_LABEL}`, 'service', STORE_SERVICE, 'account', account()], { input: token, stdio: ['pipe', 'ignore', 'pipe'], timeout: 15_000 });
    }
  }
  catch (err) {
    if ((err as { code?: string }).code === 'ENOENT') {
      throw new Error(s === 'keychain' ? 'the macOS `security` tool was not found' : '`secret-tool` is not installed (package libsecret-tools or libsecret) or no secret service is running');
    }
    const first = String((err as { stderr?: string }).stderr ?? '').trim().split('\n')[0];
    throw new Error(`the ${storeName()} refused the write${first ? `: ${first}` : ''}`);
  }
}

function storeClear(): boolean {
  const s = store();
  if (!s) { return false; }
  try {
    if (s === 'keychain') { execFileSync('security', ['delete-generic-password', '-a', account(), '-s', STORE_SERVICE], { stdio: 'ignore', timeout: 10_000 }); }
    else { execFileSync('secret-tool', ['clear', 'service', STORE_SERVICE, 'account', account()], { stdio: 'ignore', timeout: 10_000 }); }
    return true;
  }
  catch {
    return false;
  }
}

export function resolveToken(env: Record<string, string | undefined>, read: () => string | null): { token: string, source: 'env' | 'store' | 'none' } {
  const direct = env.SLACK_USER_TOKEN?.trim();
  if (direct) { return { token: direct, source: 'env' }; }
  const stored = read()?.trim();
  if (stored) { return { token: stored, source: 'store' }; }
  return { token: '', source: 'none' };
}

// ---------------------------------------------------------------------------
// arguments and polling
// ---------------------------------------------------------------------------

const TS = /^\d+(?:\.\d+)?$/;

export function parseArgs(argv: string[], nowSec: number): Options {
  const get = (flag: string): string | undefined => {
    const i = argv.indexOf(flag);
    return i >= 0 ? argv[i + 1] : undefined;
  };
  const channel = get('--channel');
  const user = get('--user');
  if (!channel || !user) { throw new Error('--channel and --user are required'); }
  if (!/^[CGD][A-Z0-9]+$/.test(channel)) { throw new Error('--channel must be a conversation id such as C0123ABCD (channel), G… (private) or D… (DM)'); }
  if (!/^[UW][A-Z0-9]+$/.test(user)) { throw new Error('--user must be a Slack user id such as U0123ABCD'); }
  const interval = Number(get('--interval') ?? 60);
  const maxWait = Number(get('--max-wait') ?? 7000);
  if (!Number.isFinite(interval) || interval < 30) { throw new Error('--interval must be a number of seconds >= 30'); }
  if (!Number.isFinite(maxWait) || maxWait <= 0) { throw new Error('--max-wait must be a positive number of seconds'); }
  const oldest = get('--oldest') ?? nowSec.toFixed(6);
  if (!TS.test(oldest)) { throw new Error('--oldest must be a Slack ts such as 1796684225.079689'); }
  const thread = get('--thread');
  if (thread !== undefined && !TS.test(thread)) { throw new Error('--thread must be the ts of the thread\'s parent message'); }
  return { channel, user, thread, oldest, intervalSec: interval, maxWaitSec: maxWait };
}

/** Messages from `user` newer than `oldest`, oldest first. A thread reply list also returns its parent, which is skipped. */
export function pickMessages(messages: SlackMessage[], user: string, oldest: string): SlackMessage[] {
  return messages
    .filter(m => m.user === user && Number(m.ts) > Number(oldest) && m.subtype !== 'channel_join')
    .sort((a, b) => Number(a.ts) - Number(b.ts));
}

export async function poll(opts: Options, oldest: string, token: string, fetchImpl: typeof fetch = fetch): Promise<PollResult> {
  const method = opts.thread ? 'conversations.replies' : 'conversations.history';
  const params = new URLSearchParams({ channel: opts.channel, oldest, inclusive: 'false', limit: '200' });
  if (opts.thread) { params.set('ts', opts.thread); }
  let res: Response;
  try {
    res = await fetchImpl(`${apiBase()}/${method}?${params}`, { headers: { Authorization: `Bearer ${token}` } });
  }
  catch (err) {
    return { kind: 'error', error: `network: ${(err as Error).message}` };
  }
  if (res.status === 429) { return { kind: 'error', error: 'ratelimited', retryAfterSec: Number(res.headers.get('retry-after') ?? 60) }; }
  let body: { ok?: boolean, error?: string, messages?: SlackMessage[] };
  try {
    body = await res.json() as typeof body;
  }
  catch {
    return { kind: 'error', error: `HTTP ${res.status}, body is not JSON` };
  }
  if (!body.ok) {
    const error = body.error ?? `HTTP ${res.status}`;
    return AUTH_ERRORS.has(error) ? { kind: 'auth-error', error } : { kind: 'error', error };
  }
  const messages = body.messages ?? [];
  const newestTs = messages.reduce((max, m) => (Number(m.ts) > Number(max) ? m.ts : max), oldest);
  return { kind: 'ok', found: pickMessages(messages, opts.user, oldest), newestTs };
}

/** One line per message. The edit ts is part of the line, so an edited message reads as a change. */
export function formatMessage(m: SlackMessage): string {
  const text = (m.text ?? '').replace(/\s+/g, ' ').trim().slice(0, 300);
  const edited = m.edited?.ts ? ` (edited ${m.edited.ts})` : '';
  return `${m.ts}\t${m.user ?? ''}\t${text}${edited}`;
}

// ---------------------------------------------------------------------------
// commands
// ---------------------------------------------------------------------------

function fail(msg: string, code: number): number {
  console.error(`${NAME}: ${msg}`);
  return code;
}

function readStdin(): string {
  try {
    return readFileSync(0, 'utf8').trim();
  }
  catch {
    return '';
  }
}

async function cacheToken(): Promise<number> {
  let token = '';
  if (!process.stdin.isTTY) {
    token = readStdin();
  }
  else if (process.env.SLACK_USER_TOKEN_CMD) {
    try {
      token = execFileSync(process.platform === 'win32' ? 'cmd' : 'sh', process.platform === 'win32' ? ['/c', process.env.SLACK_USER_TOKEN_CMD] : ['-c', process.env.SLACK_USER_TOKEN_CMD], { encoding: 'utf8', stdio: ['inherit', 'pipe', 'inherit'] }).trim();
    }
    catch {
      return fail('SLACK_USER_TOKEN_CMD failed (signed in to your secret manager? right reference?)', EXIT.auth);
    }
  }
  else {
    return fail(`nothing to cache. Pipe the token in, or set SLACK_USER_TOKEN_CMD to a command that prints it. ${SETUP_HINT}`, EXIT.usage);
  }
  if (!token) { return fail('read an empty token', EXIT.auth); }
  if (!token.startsWith('xoxp-')) { return fail('that is not a Slack user token (it must start with xoxp-). Nothing was cached', EXIT.auth); }
  try {
    storeWrite(token);
  }
  catch (err) {
    return fail(`could not cache the token: ${(err as Error).message}`, EXIT.auth);
  }
  console.log(`${NAME}: token cached in the ${storeName()}; later runs will not ask your secret manager.`);
  return EXIT.found;
}

async function check(token: string): Promise<number> {
  let body: { ok?: boolean, error?: string, user_id?: string, team?: string };
  try {
    const res = await fetch(`${apiBase()}/auth.test`, { method: 'POST', headers: { Authorization: `Bearer ${token}` } });
    body = await res.json() as typeof body;
  }
  catch (err) {
    return fail(`could not reach Slack: ${(err as Error).message}`, EXIT.apiFailing);
  }
  if (!body.ok) { return fail(`Slack refused the token: ${body.error}. ${SETUP_HINT}`, EXIT.auth); }
  console.log(`${NAME}: token works (user ${body.user_id}).`);
  return EXIT.found;
}

export async function main(argv: string[]): Promise<number> {
  if (argv.includes('--help') || argv.includes('-h')) {
    console.log('usage: bun slack-wait.ts --channel <id> --user <U id> [--thread <ts>] [--oldest <ts>] [--interval 60] [--max-wait 7000]\n'
      + '       bun slack-wait.ts --snapshot --channel <id> --user <U id> --oldest <ts> [--thread <ts>]\n'
      + '       bun slack-wait.ts --check | --cache-token | --clear-token\n'
      + 'exit: 0 message found, 2 API failing, 3 token or access problem, 4 timeout (re-arm with --oldest), 64 bad arguments');
    return EXIT.found;
  }
  if (argv.includes('--cache-token')) { return cacheToken(); }
  if (argv.includes('--clear-token')) {
    console.log(storeClear() ? `${NAME}: cached token removed from the ${storeName()}.` : `${NAME}: no cached token in the ${storeName()}.`);
    return EXIT.found;
  }

  const snapshot = argv.includes('--snapshot');
  let opts: Options | undefined;
  if (!argv.includes('--check')) {
    try {
      opts = parseArgs(argv, Date.now() / 1000);
      if (snapshot && !argv.includes('--oldest')) { throw new Error('--snapshot needs --oldest, or every poll would start from now'); }
    }
    catch (err) {
      return fail((err as Error).message, EXIT.usage);
    }
  }

  const { token, source } = resolveToken(process.env, storeRead);
  if (!token) { return fail(`no Slack token: SLACK_USER_TOKEN is not set and no cached token was found (${storeName()}). ${SETUP_HINT}`, EXIT.auth); }
  if (!opts) { return check(token); }

  const rotated = source === 'store' ? ' If the token was rotated, cache it again with --cache-token.' : '';

  if (snapshot) {
    const r = await poll(opts, opts.oldest, token);
    if (r.kind === 'auth-error') { return fail(`Slack refused the token or the conversation: ${r.error}.${rotated}`, EXIT.auth); }
    if (r.kind === 'error') { return fail(`poll failed: ${r.error}`, EXIT.apiFailing); }
    for (const m of r.found) { console.log(formatMessage(m)); }
    return EXIT.found;
  }

  const deadline = Date.now() + opts.maxWaitSec * 1000;
  let oldest = opts.oldest;
  let failures = 0;
  for (;;) {
    const r = await poll(opts, oldest, token);
    let waitSec = opts.intervalSec;
    if (r.kind === 'ok' && r.found.length > 0) {
      for (const m of r.found) { console.log(formatMessage(m)); }
      return EXIT.found;
    }
    if (r.kind === 'auth-error') { return fail(`Slack refused the token or the conversation: ${r.error}.${rotated}`, EXIT.auth); }
    if (r.kind === 'error') {
      failures += 1;
      console.error(`${NAME}: poll failed (${failures}/10): ${r.error}`);
      if (failures >= 10) { return EXIT.apiFailing; }
      if (r.retryAfterSec) { waitSec = Math.max(waitSec, r.retryAfterSec); }
    }
    else {
      failures = 0;
      oldest = r.newestTs;
    }
    if (Date.now() + waitSec * 1000 > deadline) {
      console.log(`timeout\tno message from ${opts.user}; re-arm with --oldest ${oldest}`);
      return EXIT.timeout;
    }
    await new Promise(resolve => setTimeout(resolve, waitSec * 1000));
  }
}

if (import.meta.main) {
  process.exit(await main(process.argv.slice(2)));
}
