#!/usr/bin/env bun
/**
 * MKD (`mkd`) - CLI entry point.
 *
 * Three modes:
 *
 * - copy mode (non-blocking; the default OUTSIDE Orca, `--copy` forces it):
 *   read + validate a spec, render the self-contained deck HTML to
 *   `~/.mkd/deck-<name>.html`, open it in the browser, and EXIT 0
 *   immediately. The user answers at their own pace and pastes the copied
 *   result JSON back into the chat. Nothing is written to stdout.
 *
 * - wait mode (blocking; `--wait`, and the default INSIDE Orca): serve the
 *   deck over loopback HTTP on a stable per-deck port, await the browser's
 *   `POST /submit`, then write the result backup and print the result JSON
 *   to stdout - the AI parses it the same turn. Inside Orca the page opens
 *   in a browser tab bound to the current worktree (see `orca.ts`), falling
 *   back to the system browser when the tab cannot open or load. When a
 *   portless proxy already runs in plain HTTP, the deck also gets a named URL
 *   (`http://mkd-<name>.localhost:<proxy port>/`, see `portless.ts`).
 *
 * - artifact mode (`--artifact`, Claude Code only): render a claude.ai
 *   Artifact page fragment to `~/.mkd/artifact-<name>.html`, print its path
 *   on stdout, open nothing and exit 0. The agent publishes it with its own
 *   `Artifact` tool (a CLI cannot call harness tools); the page's Send
 *   button writes the result to the artifact's db and wakes the watching
 *   session. Never the default: `CLAUDECODE=1` proves the harness, not that
 *   this session has the Artifact tool, so the agent opts in (SKILL.md).
 *
 * STDOUT DISCIPLINE (load-bearing): process.stdout carries exactly one
 * machine-readable value per run, emitted once: the result JSON in --wait
 * mode, the fragment path in artifact mode, nothing in copy mode. Everything
 * else - banners, paths, URLs, errors - goes to stderr via console.error.
 * NEVER use console.log (it writes to stdout).
 *
 * Exit codes (repo convention): 0 ok | 1 timeout/runtime | 2 spec validation.
 *
 * Bun built-ins only, zero external deps (stays extractable). No install
 * step: run it from the skill directory with `bun <skill-dir>/cli/index.ts`.
 */

import type { MediaReport } from './media.ts';
import type { Result } from './schema.ts';
import type { ServeHandle } from './server.ts';
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { checkPageBudget, findBlockedResources, fitArtifactPage, formatMb, hasMedia, prepareForArtifact, resolveMedia } from './media.ts';
import { closeOrcaTab, derivePort, detectOrca, openOrcaTab, resolveMode, worktreeSelector } from './orca.ts';
import { expandHome } from './paths.ts';
import { findPortless, registerDeckRoute, releaseDeckRoute } from './portless.ts';
import { configPath, parseSwitch, readConfig, readPreference, withPreferArtifact } from './prefs.ts';
import { artifactDocId, render } from './render.ts';
import { SpecError, validateSpec } from './schema.ts';
import { serve, TimeoutError } from './server.ts';

// All tool output (rendered decks, result backups, persisted images) lands
// under the user's home, NEVER the cwd - so running `mkd` inside any repo
// leaves zero footprint there (no host .gitignore edits needed). Bun's
// `Bun.write` creates this dir.
const MKD_HOME = join(homedir(), '.mkd');

// ============================================================================
// ARG PARSING (self-contained)
// ============================================================================

interface ParsedArgs {
  positional: string[]
  flags: Record<string, string | true>
}

// Flags that take a value; everything else is boolean and never consumes the
// next token (so `mkd --no-open <spec>` keeps <spec> as a positional).
const VALUE_FLAGS = new Set(['port', 'timeout', 'title-prefix']);

function parseArgs(args: string[]): ParsedArgs {
  const positional: string[] = [];
  const flags: Record<string, string | true> = {};

  let i = 0;
  while (i < args.length) {
    const arg = args[i];
    if (arg.startsWith('--')) {
      const key = arg.slice(2);
      const next = args[i + 1];
      if (VALUE_FLAGS.has(key) && next !== undefined && !next.startsWith('-')) {
        flags[key] = next;
        i += 2;
      }
      else {
        flags[key] = true;
        i += 1;
      }
    }
    else {
      positional.push(arg);
      i += 1;
    }
  }

  return { positional, flags };
}

function getFlag(flags: ParsedArgs['flags'], name: string): string | undefined {
  const value = flags[name];
  return typeof value === 'string' ? value : undefined;
}

function getBoolFlag(flags: ParsedArgs['flags'], name: string): boolean {
  return flags[name] === true || flags[name] === 'true';
}

// ============================================================================
// HELP
// ============================================================================

const HELP = `mkd - MKD (Make Decision) interactive decision-deck CLI

USAGE
  bun <skill-dir>/cli/index.ts <specPath> [options]

  bun <skill-dir>/cli/index.ts open-artifact <url>
                      Inside Orca: open a published claude.ai artifact in a tab
                      bound to the current worktree. stdout: opened | skipped

  bun <skill-dir>/cli/index.ts prefs [prefer-artifact on|off]
                      Print the standing flow preference as one JSON line
                      ({"preferArtifact":..,"source":"env|config|default"});
                      with prefer-artifact on|off, save it to ~/.mkd/config.json
                      first. MKD_PREFER_ARTIFACT=1|0 overrides the file.

ARGUMENTS
  specPath            Path to a spec JSON file (required)

DEFAULT MODE
  Inside Orca (ORCA_TERMINAL_HANDLE set, or \`orca status\` reports a reachable
  runtime): wait mode, deck opened in an Orca browser tab bound to the current
  worktree. The CLI BLOCKS until submit - run it in the background.
  Anywhere else: copy mode, system browser, exits immediately.
  Claude Code with artifact tools: pass --artifact (never automatic). With
  the standing preference on (\`prefs\`), pass it whenever the session has an
  artifact tool set.

OPTIONS
  --artifact         Render a claude.ai Artifact page fragment to
                     ~/.mkd/artifact-<name>.html, print its path on stdout,
                     open nothing, exit 0. Publish it with the Artifact tool
                     or the claude-artifacts MCP, capabilities
                     {db: {}, comments: {}}
  --title-prefix <s> artifact mode: page title becomes "<s> · <spec title>"
                     (pass the session name)
  --wait             Blocking mode: serve the deck, await the browser submit,
                     print the result JSON to stdout
  --copy             Copy mode even inside Orca: render a static page, open it
                     in the system browser, exit immediately (the user copies
                     the JSON)
  --port <n>         wait mode: preferred port (default: stable per deck in
                     4747-4946, auto-increments on collision)
  --timeout <min>    wait mode: minutes to wait (fractional ok, default: 1440 = 24h)
  --no-open          Do not open anything (still prints the page path/URL)
  --no-portless      wait mode: skip the named URL; serve on plain loopback only
                     (default: register http://mkd-<name>.localhost:<port>/
                     when a portless proxy already runs in plain HTTP)
  --help             Show this help

OUTPUT
  copy mode:  writes ~/.mkd/deck-<name>.html and exits 0. Nothing on stdout.
  wait mode:  on submit, writes ~/.mkd/result-<name>.json and prints the result
              JSON to stdout (the ONLY thing on stdout).
  artifact:   writes ~/.mkd/artifact-<name>.html and prints that path to stdout
              (the ONLY thing on stdout).
  Banners/paths/errors always go to stderr.

EXIT CODES
  0  ok    1  timeout/runtime    2  spec validation
`;

const DEFAULT_TIMEOUT_MINUTES = 1440;
/** Pause after a submit before closing the Orca tab, so the done screen shows. */
const DONE_SCREEN_MS = 800;

// ============================================================================
// open-artifact: show a published claude.ai artifact in an Orca tab
// ============================================================================

/**
 * `mkd open-artifact <url>`: the agent runs it right after the Artifact tool
 * returns the URL. Inside Orca the artifact opens in a tab bound to the
 * current worktree; the system browser is never used. stdout carries one
 * word: `opened` (the tab exists, loadError null) or `skipped` (no Orca, or
 * the tab failed; stderr says why and the agent gives the link instead).
 * Exit 2 only for a URL that is not a claude.ai https link.
 */
async function runOpenArtifact(url: string | undefined): Promise<void> {
  let parsed: URL | null = null;
  try {
    parsed = url ? new URL(url) : null;
  }
  catch {
    parsed = null;
  }
  if (!parsed || parsed.protocol !== 'https:' || parsed.hostname !== 'claude.ai') {
    console.error('[mkd] error: open-artifact needs one https://claude.ai/... artifact URL.');
    process.exit(2);
  }

  const orca = await detectOrca(process.env, process.platform);
  if (!orca.detected) {
    console.error('[mkd] Orca not detected: give the user the artifact link.');
    console.log('skipped');
    return;
  }
  const selector = await worktreeSelector(process.cwd());
  const opened = await openOrcaTab({ cmd: orca.cmd, url: parsed.href, selector });
  if (opened.ok) {
    console.error(`[mkd] artifact opened in an Orca tab bound to ${selector}.`);
    console.log('opened');
    return;
  }
  console.error(`[mkd] could not open an Orca tab (${opened.reason}): give the user the artifact link.`);
  console.log('skipped');
}

// ============================================================================
// prefs: the standing flow preference (prefs.ts)
// ============================================================================

/**
 * `mkd prefs` prints `{"preferArtifact":bool,"source":"env|config|default"}`
 * on stdout (one line). `mkd prefs prefer-artifact on|off` saves the value
 * to `~/.mkd/config.json` (other keys kept), then prints the same line, which
 * still shows an env override if one is set. Exit 2 for anything else.
 */
function runPrefs(args: string[]): void {
  if (args.length > 0) {
    const value = args[0] === 'prefer-artifact' && args.length === 2 ? parseSwitch(args[1]) : undefined;
    if (value === undefined) {
      console.error('[mkd] error: usage: prefs [prefer-artifact on|off]');
      process.exit(2);
    }
    const path = configPath();
    try {
      mkdirSync(MKD_HOME, { recursive: true });
      writeFileSync(path, `${JSON.stringify(withPreferArtifact(readConfig(path), value), null, 2)}\n`);
    }
    catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      console.error(`[mkd] error: could not write ${path}: ${message}`);
      process.exit(1);
    }
    console.error(`[mkd] saved preferArtifact: ${value} to ${path}.`);
  }
  const pref = readPreference();
  if (pref.source === 'env') {
    console.error('[mkd] note: MKD_PREFER_ARTIFACT is set and overrides the config file.');
  }
  console.log(JSON.stringify({ preferArtifact: pref.preferArtifact, source: pref.source }));
}

// ============================================================================
// MAIN
// ============================================================================

/** What media.ts inlined for this run, for the page-budget messages. */
let pageMedia: MediaReport = { weights: [], inlinedBytes: 0 };

async function main(): Promise<void> {
  const { positional, flags } = parseArgs(process.argv.slice(2));

  if (getBoolFlag(flags, 'help') || getBoolFlag(flags, 'h')) {
    console.error(HELP);
    process.exit(0);
  }

  if (positional[0] === 'open-artifact') {
    await runOpenArtifact(positional[1]);
    return;
  }
  if (positional[0] === 'prefs') {
    runPrefs(positional.slice(1));
    return;
  }

  const specPath = positional[0] === undefined ? undefined : expandHome(positional[0]);
  if (!specPath) {
    console.error('[mkd] error: missing required <specPath> argument.\n');
    console.error(HELP);
    process.exit(2);
  }

  const wait = getBoolFlag(flags, 'wait');
  const copy = getBoolFlag(flags, 'copy');
  const artifact = getBoolFlag(flags, 'artifact');
  const titlePrefix = getFlag(flags, 'title-prefix');
  const explicitPort = parsePort(getFlag(flags, 'port'));
  const timeoutMinutes = parseTimeout(getFlag(flags, 'timeout'));
  const noOpen = getBoolFlag(flags, 'no-open');
  const noPortless = getBoolFlag(flags, 'no-portless');

  if (wait && copy) {
    console.error('[mkd] error: --wait and --copy are mutually exclusive.');
    process.exit(2);
  }
  if (artifact && (wait || copy)) {
    console.error('[mkd] error: --artifact cannot be combined with --wait or --copy.');
    process.exit(2);
  }
  if (flags['title-prefix'] !== undefined && (!artifact || titlePrefix === undefined)) {
    console.error('[mkd] error: --title-prefix takes a value and only applies with --artifact.');
    process.exit(2);
  }

  // Read + validate the spec.
  let raw: unknown;
  try {
    raw = await Bun.file(specPath).json();
  }
  catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    console.error(`[mkd] error: could not read spec file "${specPath}": ${message}`);
    process.exit(2);
  }

  let spec;
  try {
    spec = validateSpec(raw);
  }
  catch (error) {
    if (error instanceof SpecError) {
      console.error(`[mkd] invalid spec at ${error.path}: ${error.message}`);
      process.exit(2);
    }
    throw error;
  }

  // Inline local media, transcode videos, read link previews: once, before
  // any mode renders, so copy / wait / artifact pages are identical.
  let mediaReport: MediaReport = { weights: [], inlinedBytes: 0 };
  if (hasMedia(spec)) {
    try {
      const resolved = await resolveMedia(spec, dirname(resolve(specPath)));
      spec = resolved.spec;
      mediaReport = resolved.report;
    }
    catch (error) {
      if (error instanceof SpecError) {
        console.error(`[mkd] invalid spec at ${error.path}: ${error.message}`);
        process.exit(2);
      }
      throw error;
    }
    console.error(`[mkd] media: ${mediaReport.weights.length} inlined payload(s), ${formatMb(mediaReport.inlinedBytes)}.`);
  }
  pageMedia = mediaReport;

  // Short run id for the fallback filenames + logging.
  const id = Date.now().toString(36);
  const specName = specNameFromPath(specPath);
  const name = specName ?? id;

  // Artifact mode keeps the URLs it may have to go back to (page budget).
  const resolvedSpec = spec;
  if (artifact && hasMedia(spec)) {
    // The artifact viewer loads nothing remote: inline thumbnails and remote
    // images now; whatever cannot be inlined renders without the resource.
    const prepared = await prepareForArtifact(spec);
    spec = prepared.spec;
    pageMedia = { weights: [...pageMedia.weights, ...prepared.report.weights], inlinedBytes: pageMedia.inlinedBytes + prepared.report.inlinedBytes };
    if (prepared.report.weights.length > 0) {
      console.error(`[mkd] artifact: inlined ${prepared.report.weights.length} remote picture(s), ${formatMb(prepared.report.inlinedBytes)}.`);
    }
  }

  if (artifact) {
    // Stable per deck, so a re-run republishes to the same artifact: the spec
    // name when the file is `spec-<name>.json`, else the session slug.
    await runArtifactMode(resolvedSpec, spec, specName ?? spec.session, titlePrefix);
    return;
  }

  const pref = readPreference();
  if (pref.preferArtifact) {
    console.error(`[mkd] note: the standing preference asks for artifact mode (preferArtifact, source: ${pref.source}). If this session has an artifact tool set (the Artifact tools or the claude-artifacts MCP), stop this run and re-run with --artifact; a local deck is only the fallback (references/flows.md, "Standing preference").`);
  }

  // `--copy` never needs Orca, so it never pays for the detection spawn.
  const orca = copy
    ? { detected: false, via: null, cmd: [] }
    : await detectOrca(process.env, process.platform);
  const choice = resolveMode({ wait, copy, noOpen }, orca.detected);
  if (process.env.CLAUDECODE === '1') {
    console.error('[mkd] note: running under Claude Code. If this session has the Artifact tool, --artifact returns the answers through a claude.ai artifact with no copy-paste and no local server (references/flows.md, "Artifact mode").');
  }

  if (backupExists(name)) {
    console.error(`[mkd] note: a result backup from an earlier submit of this deck exists at ${resultPath(name)} (it is overwritten on the next submit).`);
  }

  if (choice.mode === 'copy') {
    await runCopyMode(spec, name, choice.opener !== 'none');
    return;
  }
  if (orca.detected && !wait) {
    console.error('[mkd] Orca detected: serving the deck and waiting for the submit (pass --copy for the copy-paste flow).');
  }
  // Stable per deck: the spec name when the file is `spec-<name>.json`, else
  // the session slug (the epoch fallback would change every run).
  const port = explicitPort ?? derivePort(specName ?? spec.session);
  await runWaitMode(spec, name, {
    port,
    timeoutMinutes,
    opener: choice.opener,
    orcaCmd: orca.cmd,
    routeName: noPortless ? null : (specName ?? spec.session),
  });
}

// ============================================================================
// PAGE BUDGET (media can make a page heavy)
// ============================================================================

/** Report the page weight; exit 2 when an artifact page is over budget. */
function enforcePageBudget(html: string, mode: 'copy' | 'wait' | 'artifact'): void {
  const bytes = new TextEncoder().encode(html).length;
  try {
    checkPageBudget(bytes, mode, pageMedia);
  }
  catch (error) {
    if (error instanceof SpecError) {
      console.error(`[mkd] error: ${error.message}`);
      process.exit(2);
    }
    throw error;
  }
  if (pageMedia.weights.length > 0) {
    console.error(`[mkd] page size: ${formatMb(bytes)} (${mode} mode).`);
  }
}

// ============================================================================
// COPY MODE (default, non-blocking)
// ============================================================================

async function runCopyMode(
  spec: ReturnType<typeof validateSpec>,
  name: string,
  open: boolean,
): Promise<void> {
  const html = render(spec, { mode: 'copy' });
  enforcePageBudget(html, 'copy');
  const pagePath = join(MKD_HOME, `deck-${sanitizeForFilename(name)}.html`);

  try {
    await Bun.write(pagePath, html);
  }
  catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    console.error(`[mkd] error: could not write ${pagePath}: ${message}`);
    process.exit(1);
  }

  if (open) {
    await noteOriginChange(name, `system@file://${pagePath}`);
    openBrowser(pagePath);
  }
  console.error(`[mkd] deck written to ${pagePath}${open ? ' (opened in the browser)' : ''}`);
  console.error('[mkd] the user answers at their own pace and pastes the copied result JSON into the chat.');
  process.exit(0);
}

// ============================================================================
// ARTIFACT MODE (--artifact, non-blocking, Claude Code)
// ============================================================================

async function runArtifactMode(
  resolved: ReturnType<typeof validateSpec>,
  spec: ReturnType<typeof validateSpec>,
  name: string,
  titlePrefix: string | undefined,
): Promise<void> {
  const fitted = fitArtifactPage(resolved, spec, pageMedia, page => render(page, { mode: 'artifact', titlePrefix }));
  const html = fitted.html;
  pageMedia = fitted.report;
  enforcePageBudget(html, 'artifact');
  for (const blocked of findBlockedResources(html)) {
    console.error(`[mkd] warning: the artifact viewer will block this remote resource: ${blocked}`);
  }
  const pagePath = join(MKD_HOME, `artifact-${sanitizeForFilename(name)}.html`);

  try {
    await Bun.write(pagePath, html);
  }
  catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    console.error(`[mkd] error: could not write ${pagePath}: ${message}`);
    process.exit(1);
  }

  const docId = artifactDocId(spec.session);
  console.error(`[mkd] artifact page written to ${pagePath}`);
  console.error('[mkd] publish with the Artifact tool: file_path = that path, capabilities = {db: {}, comments: {}}; then arm the watch (ArtifactComments watch).');
  console.error('[mkd] or with the claude-artifacts MCP: publish_files a copy from your scratchpad (as "index.html"), then declare_capabilities {db: {}, comments: {}}.');
  console.error(`[mkd] on Send the Result JSON lands in field "result" of: ArtifactData get, collection "results", doc_id "${docId}"; or db_get, path "results/${docId}".`);
  console.error('[mkd] watch not armed: read that document on the user\'s next message, and tell them to write one after Send.');
  // THE single stdout write in artifact mode.
  process.stdout.write(`${pagePath}\n`);
  process.exit(0);
}

// ============================================================================
// WAIT MODE (--wait, blocking)
// ============================================================================

interface WaitOptions {
  port: number
  timeoutMinutes: number
  opener: 'orca' | 'system' | 'none'
  orcaCmd: string[]
  /** Deck name for the portless route, or null to skip it (`--no-portless`). */
  routeName: string | null
}

async function runWaitMode(
  spec: ReturnType<typeof validateSpec>,
  name: string,
  opts: WaitOptions,
): Promise<void> {
  enforcePageBudget(render(spec, { mode: 'wait', submitToken: 'budget-check' }), 'wait');
  let handle: ServeHandle | null = null;
  let boundUrl = `http://localhost:${opts.port}/`;
  let boundPort = opts.port;
  // The Orca tab this run opened, closed again on every exit path.
  let tab: { pageId: string, selector: string } | null = null;

  const releaseTab = async (): Promise<void> => {
    if (!tab) {
      return;
    }
    const current = tab;
    tab = null;
    const closed = await closeOrcaTab({ cmd: opts.orcaCmd, ...current });
    console.error(closed
      ? `[mkd] closed the Orca tab ${current.pageId}.`
      : `[mkd] could not close the Orca tab ${current.pageId}: it now points to a dead server. Close it by hand, or rerun mkd on this spec (same port, so the saved answers come back).`);
  };

  // The portless route this run registered, removed again on every exit path.
  let route: { name: string, bin: string } | null = null;
  const releaseRoute = async (): Promise<void> => {
    if (!route) {
      return;
    }
    const current = route;
    route = null;
    if (!await releaseDeckRoute(current)) {
      console.error(`[mkd] could not remove the portless route ${current.name}; remove it with \`portless alias --remove ${current.name}\`.`);
    }
  };
  const releaseAll = async (): Promise<void> => {
    await Promise.all([releaseTab(), releaseRoute()]);
  };

  const onSignal = (signal: NodeJS.Signals, code: number): void => {
    console.error(`\n[mkd] interrupted (${signal}). Stopping server.`);
    handle?.stop();
    void releaseAll().finally(() => process.exit(code));
  };
  const onSigint = (): void => onSignal('SIGINT', 130);
  const onSigterm = (): void => onSignal('SIGTERM', 143);
  process.on('SIGINT', onSigint);
  process.on('SIGTERM', onSigterm);

  handle = serve(spec, {
    port: opts.port,
    timeoutMs: opts.timeoutMinutes * 60000,
    render: (normalized, submitToken) =>
      render(normalized, { mode: 'wait', submitToken }),
    onListening: (info) => {
      boundUrl = info.url;
      boundPort = info.port;
    },
  });

  const loopbackUrl = boundUrl;
  if (opts.routeName !== null) {
    const bin = findPortless();
    const named = await registerDeckRoute({ deckName: opts.routeName, port: boundPort, bin });
    if (named.ok && bin) {
      route = { name: named.name, bin };
      boundUrl = named.url;
      console.error(`[mkd] named URL ${named.url} (portless route ${named.name} -> 127.0.0.1:${boundPort}).`);
    }
    else if (!named.ok) {
      console.error(`[mkd] warning: no named URL, ${named.reason}. Serving on plain loopback (${loopbackUrl}). Pass --no-portless to skip this check.`);
    }
  }

  if (boundPort !== opts.port && !route) {
    console.error(`[mkd] port ${opts.port} (this deck's stable port) was busy; bound ${boundPort} instead. Answers saved under ${opts.port} will not show on this origin.`);
  }

  if (opts.opener === 'orca') {
    const selector = await worktreeSelector(process.cwd());
    const opened = await openOrcaTab({ cmd: opts.orcaCmd, url: boundUrl, selector });
    if (opened.ok) {
      tab = { pageId: opened.pageId, selector };
      await noteOriginChange(name, `orca@${boundUrl}`);
      console.error(`[mkd] deck opened in an Orca tab (${selector}, page ${opened.pageId}).`);
    }
    else {
      console.error(`[mkd] could not open the deck in an Orca tab: ${opened.reason}. Opening the system browser instead.`);
      await noteOriginChange(name, `system@${boundUrl}`);
      openBrowser(boundUrl);
    }
  }
  else if (opts.opener === 'system') {
    await noteOriginChange(name, `system@${boundUrl}`);
    openBrowser(boundUrl);
  }
  console.error(`[mkd] open this URL to respond: ${boundUrl}`);
  if (route) {
    console.error(`[mkd] if the name does not resolve (Safari, some CLIs), use ${loopbackUrl}`);
  }

  let result;
  try {
    result = await handle.result;
  }
  catch (error) {
    if (error instanceof TimeoutError) {
      console.error(`[mkd] ${error.message}`);
      await releaseAll();
      process.exit(1);
    }
    await releaseAll();
    throw error;
  }
  finally {
    process.off('SIGINT', onSigint);
    process.off('SIGTERM', onSigterm);
  }

  // Decode any user-pasted images (data URLs in transit) to `~/.mkd/` files
  // and rewrite each entry in-place to the file path BEFORE either write, so
  // both the backup and the authoritative stdout copy reference paths the AI
  // can Read - never inline base64. Mutates `result`.
  await persistImages(result, name);

  const outPath = resultPath(name);
  try {
    await Bun.write(outPath, `${JSON.stringify(result, null, 2)}\n`);
    console.error(`[mkd] result written to ${outPath}`);
  }
  catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    console.error(`[mkd] warning: could not write ${outPath}: ${message}`);
  }

  // THE single stdout write. Nothing else ever touches stdout.
  process.stdout.write(JSON.stringify(result));
  if (tab) {
    await Bun.sleep(DONE_SCREEN_MS);
  }
  await releaseAll();
  process.exit(0);
}

// ============================================================================
// IMAGE PERSISTENCE (--wait mode)
// ============================================================================

/** `data:image/png;base64,...` -> capture the mime in group 1. */
const DATA_URL_RE = /^data:(image\/[a-z0-9.+-]+);base64,(.*)$/is;

/** Map an image mime to a file extension. Unknown image mimes -> `bin`. */
function extForMime(mime: string): string {
  switch (mime.toLowerCase()) {
    case 'image/png':
      return 'png';
    case 'image/jpeg':
    case 'image/jpg':
      return 'jpg';
    case 'image/gif':
      return 'gif';
    case 'image/webp':
      return 'webp';
    case 'image/svg+xml':
      return 'svg';
    default:
      return 'bin';
  }
}

/** Replace anything outside [A-Za-z0-9._-] with `_`. */
function sanitizeForFilename(value: string): string {
  return value.replace(/[^\w.-]/g, '_');
}

/**
 * Walk every item + every table item's rows[]; for each `images` array,
 * decode any `data:` URL entry to bytes, write it to
 * `~/.mkd/<name>-img-<itemId>[-<rowId>]-<n>.<ext>`, and replace the entry
 * with that absolute path. Entries that are already plain paths pass through
 * untouched. A failed decode/write logs a stderr warning and drops the entry
 * (never throws - must not break the handshake). Mutates `result` in place.
 */
export async function persistImages(result: Result, name: string): Promise<void> {
  const safeName = sanitizeForFilename(name);

  for (const item of result.items) {
    if ('images' in item && Array.isArray(item.images)) {
      item.images = await persistImageList(item.images, safeName, item.id, null);
    }
    if (item.type === 'table' && Array.isArray(item.rows)) {
      for (const row of item.rows) {
        if (Array.isArray(row.images)) {
          row.images = await persistImageList(row.images, safeName, item.id, row.id);
        }
      }
    }
  }
}

/**
 * Persist one `images` array, returning a new array where every decoded data
 * URL is replaced by its written `~/.mkd/` path. Non-data-URL entries pass
 * through; entries that fail to decode/write are dropped with a stderr
 * warning.
 */
async function persistImageList(
  images: string[],
  safeName: string,
  itemId: string,
  rowId: string | null,
): Promise<string[]> {
  const out: string[] = [];
  let n = 0;
  for (const entry of images) {
    const match = DATA_URL_RE.exec(entry);
    if (!match) {
      // Already a plain path (or non-data string) - pass through unchanged.
      out.push(entry);
      continue;
    }
    n += 1;
    const mime = match[1];
    const b64 = match[2];
    const ext = extForMime(mime);
    const safeItem = sanitizeForFilename(itemId);
    const rowPart = rowId !== null ? `-${sanitizeForFilename(rowId)}` : '';
    const path = join(MKD_HOME, `${safeName}-img-${safeItem}${rowPart}-${n}.${ext}`);
    try {
      const bytes = Buffer.from(b64, 'base64');
      await Bun.write(path, bytes);
      out.push(path);
      console.error(`[mkd] image written to ${path}`);
    }
    catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      console.error(`[mkd] warning: could not write image ${path}: ${message} (dropped)`);
    }
  }
  return out;
}

// ============================================================================
// HELPERS
// ============================================================================

function parsePort(raw: string | undefined): number | undefined {
  if (raw === undefined) {
    return undefined;
  }
  const value = Number.parseInt(raw, 10);
  if (!Number.isFinite(value) || value <= 0 || value > 65535) {
    console.error(`[mkd] error: invalid --port "${raw}".`);
    process.exit(2);
  }
  return value;
}

function parseTimeout(raw: string | undefined): number {
  if (raw === undefined) {
    return DEFAULT_TIMEOUT_MINUTES;
  }
  const value = Number.parseFloat(raw);
  if (!Number.isFinite(value) || value <= 0) {
    console.error(`[mkd] error: invalid --timeout "${raw}" (minutes, fractional allowed).`);
    process.exit(2);
  }
  return value;
}

/**
 * Derive the deck/result name. A spec named `spec-NAME.json` yields `NAME`
 * (so `~/.mkd/spec-audit.json` -> `~/.mkd/deck-audit.html` +
 * `~/.mkd/result-audit.json`). Otherwise null: the caller falls back to the
 * short epoch id.
 */
function specNameFromPath(specPath: string): string | null {
  const base = specPath.split(/[/\\]/).pop() ?? specPath;
  const match = /^spec-(.+)\.json$/.exec(base);
  return match ? match[1] : null;
}

function resultPath(name: string): string {
  return join(MKD_HOME, `result-${sanitizeForFilename(name)}.json`);
}

function backupExists(name: string): boolean {
  return existsSync(resultPath(name));
}

/**
 * Browser storage is per origin AND per engine: the same deck opened in the
 * system browser and in an Orca tab (or as file:// and over loopback) keeps
 * two sets of answers that never merge. Remember where each deck was last
 * opened (`~/.mkd/opened-<name>.json`) and say so when this run opens it
 * somewhere else.
 */
async function noteOriginChange(name: string, where: string): Promise<void> {
  const markerPath = join(MKD_HOME, `opened-${sanitizeForFilename(name)}.json`);
  try {
    const marker = Bun.file(markerPath);
    if (await marker.exists()) {
      const previous = (await marker.json() as { where?: unknown }).where;
      if (typeof previous === 'string' && previous !== where) {
        console.error(`[mkd] note: this deck was last opened at ${previous}; answers saved there do not carry over to ${where}. Keep ONE copy open and close the other.`);
      }
    }
    await Bun.write(markerPath, `${JSON.stringify({ where, at: new Date().toISOString() })}\n`);
  }
  catch {
    // Advisory only - never block the deck on the marker.
  }
}

/** Open a URL or a local file path in the default browser, cross-platform. */
function openBrowser(target: string): void {
  let cmd: string[];
  switch (process.platform) {
    case 'darwin':
      cmd = ['open', target];
      break;
    case 'win32':
      cmd = ['cmd', '/c', 'start', '', target];
      break;
    default:
      cmd = ['xdg-open', target];
      break;
  }
  try {
    Bun.spawn(cmd, { stdout: 'ignore', stderr: 'ignore' });
  }
  catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    console.error(`[mkd] could not auto-open browser (${message}). Open ${target} manually.`);
  }
}

// ============================================================================
// RUN
// ============================================================================

// Only auto-run when invoked directly as the CLI entry point. Importing this
// module (e.g. to unit-test persistImages) must NOT kick off the server.
if (import.meta.main) {
  main().catch((error: unknown) => {
    if (error instanceof Error) {
      console.error(`[mkd] ${error.message}`);
      if (process.env.DEBUG) {
        console.error(error.stack);
      }
    }
    else {
      console.error(`[mkd] ${String(error)}`);
    }
    process.exit(1);
  });
}
