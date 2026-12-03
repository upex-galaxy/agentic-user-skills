/* eslint-disable ts/no-unsafe-assignment, ts/no-unsafe-member-access, ts/no-unsafe-argument, ts/no-unsafe-call */
// CDP events and results are free-form JSON read by field name, so those values are untyped on purpose.
import type { CdpParams } from './cdp.ts';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { basename, dirname, isAbsolute, join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { CdpClient } from './cdp.ts';
import { launchChrome } from './chrome.ts';

// ---------------------------------------------------------------------------
// Flow format (pure, tested)
// ---------------------------------------------------------------------------

export class FlowError extends Error {}
export class RecordUsageError extends Error {}

export interface Target {
  testid?: string
  role?: string
  name?: string
  text?: string
  exact?: boolean
  label?: string
  placeholder?: string
  css?: string
  nth?: number
  /** Set by the recorder for proofs: the whole trimmed text, case-sensitive. */
  strict?: boolean
}

export const STEP_KINDS = ['goto', 'click', 'hover', 'fill', 'type', 'press', 'select', 'scroll', 'waitFor', 'chapter', 'proof', 'backstage', 'backstage-end', 'pause'] as const;
export type StepKind = typeof STEP_KINDS[number];

export interface Step {
  do: StepKind
  target?: Target
  url?: string
  value?: string
  valueEnv?: string
  text?: string
  textEnv?: string
  key?: string
  y?: number
  ms?: number
  idle?: boolean
  timeout?: number
  keep?: boolean
  /** Allow valueEnv/textEnv into a field that is not type=password (the value is then visible in the frames). */
  visibleSecret?: boolean
  id?: string
  label?: string
  what?: string
}

export interface Flow {
  steps: Step[]
  /** Extra HTTP headers: { "header-name": "ENV_NAME" }. The value is read from the environment, never stored. */
  headersEnv?: Record<string, string>
  /** A Playwright storageState file (cookies and localStorage), relative to the flow file. */
  storage?: string
}

const LOCATORS = ['testid', 'role', 'text', 'label', 'placeholder', 'css'] as const;
const NEEDS_TARGET = new Set<StepKind>(['click', 'hover', 'fill', 'select', 'proof']);
const ENV_NAME = /^[A-Z_]\w*$/i;

const KEYS: Record<string, { code: string, vk: number, text?: string }> = {
  Enter: { code: 'Enter', vk: 13, text: '\r' },
  Tab: { code: 'Tab', vk: 9 },
  Escape: { code: 'Escape', vk: 27 },
  Backspace: { code: 'Backspace', vk: 8 },
  Delete: { code: 'Delete', vk: 46 },
  ArrowUp: { code: 'ArrowUp', vk: 38 },
  ArrowDown: { code: 'ArrowDown', vk: 40 },
  ArrowLeft: { code: 'ArrowLeft', vk: 37 },
  ArrowRight: { code: 'ArrowRight', vk: 39 },
};

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const isText = (v: unknown): v is string => typeof v === 'string' && v.length > 0;

/** A readable form of a target for messages: testid=login-email, role=button name="Entrar", text="Hola". */
export function describeTarget(t: Target | undefined): string {
  if (!t) { return ''; }
  const nth = t.nth ? ` #${t.nth}` : '';
  if (t.testid !== undefined) { return `testid=${t.testid}${nth}`; }
  if (t.role !== undefined) { return `role=${t.role}${t.name !== undefined ? ` name="${t.name}"` : ''}${nth}`; }
  if (t.text !== undefined) { return `text="${t.text}"${nth}`; }
  if (t.label !== undefined) { return `label="${t.label}"${nth}`; }
  if (t.placeholder !== undefined) { return `placeholder="${t.placeholder}"${nth}`; }
  return `css=${t.css}${nth}`;
}

function parseTarget(raw: unknown, where: string): Target {
  if (!isObject(raw)) { throw new FlowError(`${where}: "target" must be an object such as { "testid": "login-email" }`); }
  const used = LOCATORS.filter(k => raw[k] !== undefined);
  if (used.length !== 1) {
    throw new FlowError(`${where}: "target" needs exactly one of ${LOCATORS.join(', ')} (found ${used.length ? used.join(' + ') : 'none'})`);
  }
  if (!isText(raw[used[0]])) { throw new FlowError(`${where}: target.${used[0]} must be a non-empty string`); }
  if (raw.name !== undefined && used[0] !== 'role') { throw new FlowError(`${where}: target.name goes with target.role`); }
  if (raw.nth !== undefined && (!Number.isInteger(raw.nth) || (raw.nth as number) < 0)) { throw new FlowError(`${where}: target.nth must be a whole number from 0`); }
  const t: Target = {};
  for (const k of ['testid', 'role', 'name', 'text', 'label', 'placeholder', 'css'] as const) {
    if (raw[k] !== undefined) { t[k] = String(raw[k]); }
  }
  if (raw.exact !== undefined) { t.exact = raw.exact === true; }
  if (raw.nth !== undefined) { t.nth = raw.nth as number; }
  return t;
}

const TEXT_FIELDS = ['url', 'value', 'valueEnv', 'text', 'textEnv', 'key', 'id', 'label', 'what'] as const;

function parseStep(raw: unknown, index: number): Step {
  if (!isObject(raw)) { throw new FlowError(`step ${index}: must be an object`); }
  const kind = raw.do;
  if (!STEP_KINDS.includes(kind as StepKind)) {
    throw new FlowError(`step ${index}: unknown "do": ${JSON.stringify(kind)} (known: ${STEP_KINDS.join(', ')})`);
  }
  const k = kind as StepKind;
  const where = `step ${index} (${k})`;
  const step: Step = { do: k };
  if (NEEDS_TARGET.has(k) && raw.target === undefined) { throw new FlowError(`${where}: missing "target"`); }
  if (raw.target !== undefined) { step.target = parseTarget(raw.target, where); }
  for (const key of TEXT_FIELDS) {
    if (raw[key] === undefined) { continue; }
    if (typeof raw[key] !== 'string') { throw new FlowError(`${where}: "${key}" must be a string`); }
    step[key] = raw[key];
  }
  for (const key of ['valueEnv', 'textEnv'] as const) {
    if (step[key] !== undefined && !ENV_NAME.test(step[key])) { throw new FlowError(`${where}: "${key}" must be an environment variable name`); }
  }
  for (const key of ['y', 'ms', 'timeout'] as const) {
    if (raw[key] === undefined) { continue; }
    if (typeof raw[key] !== 'number' || !Number.isFinite(raw[key]) || (key !== 'y' && raw[key] < 0)) {
      throw new FlowError(`${where}: "${key}" must be a number${key === 'y' ? '' : ' of at least 0'}`);
    }
    step[key] = raw[key];
  }
  if (raw.idle !== undefined) { step.idle = raw.idle === true; }
  if (raw.keep !== undefined) { step.keep = raw.keep === true; }
  if (raw.visibleSecret !== undefined) { step.visibleSecret = raw.visibleSecret === true; }

  switch (k) {
    case 'goto':
      if (!isText(step.url)) { throw new FlowError(`${where}: missing "url"`); }
      break;
    case 'fill':
      if (step.value !== undefined && step.valueEnv !== undefined) { throw new FlowError(`${where}: "value" and "valueEnv" together; use one`); }
      if (step.value === undefined && step.valueEnv === undefined) { throw new FlowError(`${where}: needs "value" or "valueEnv"`); }
      break;
    case 'type':
      if (step.text !== undefined && step.textEnv !== undefined) { throw new FlowError(`${where}: "text" and "textEnv" together; use one`); }
      if (step.text === undefined && step.textEnv === undefined) { throw new FlowError(`${where}: needs "text" or "textEnv"`); }
      break;
    case 'press':
      if (!isText(step.key) || (!(step.key in KEYS) && Array.from(step.key).length !== 1)) {
        throw new FlowError(`${where}: "key" must be one character or one of ${Object.keys(KEYS).join(', ')}`);
      }
      break;
    case 'select':
      if (step.value === undefined) { throw new FlowError(`${where}: missing "value"`); }
      break;
    case 'scroll':
      if ((step.y === undefined) === (step.target === undefined)) { throw new FlowError(`${where}: needs exactly one of "y" or "target"`); }
      break;
    case 'waitFor': {
      const given = [step.target !== undefined, step.text !== undefined, step.url !== undefined, step.idle === true, step.ms !== undefined].filter(Boolean).length;
      if (given !== 1) { throw new FlowError(`${where}: needs exactly one of target, text, url, idle, ms (found ${given})`); }
      break;
    }
    case 'chapter':
      if (!isText(step.id) || !isText(step.label)) { throw new FlowError(`${where}: needs "id" and "label"`); }
      break;
    case 'proof':
      if (!isText(step.label)) { throw new FlowError(`${where}: needs "label"`); }
      break;
    case 'backstage':
      if (!isText(step.id) || !isText(step.what)) { throw new FlowError(`${where}: needs "id" and "what"`); }
      break;
    case 'pause':
      if (step.ms === undefined) { throw new FlowError(`${where}: missing "ms"`); }
      break;
    default:
      break;
  }
  return step;
}

/** Validate a flow (an object or its JSON text). Errors name the step number (from 1) and what is wrong. */
export function parseFlow(input: unknown): Flow {
  let raw = input;
  if (typeof input === 'string') {
    try { raw = JSON.parse(input); }
    catch (e) { throw new FlowError(`flow is not valid JSON: ${e instanceof Error ? e.message : String(e)}`); }
  }
  if (!isObject(raw) || !Array.isArray(raw.steps) || raw.steps.length === 0) { throw new FlowError('flow needs a non-empty "steps" array'); }
  const steps = raw.steps.map((s, i) => parseStep(s, i + 1));
  let open: number | undefined;
  steps.forEach((s, i) => {
    if (s.do === 'backstage') {
      if (open !== undefined) { throw new FlowError(`step ${i + 1} (backstage): step ${open} is still open; close it with backstage-end first`); }
      open = i + 1;
    }
    else if (s.do === 'backstage-end') {
      if (open === undefined) { throw new FlowError(`step ${i + 1} (backstage-end): no open backstage`); }
      open = undefined;
    }
  });
  if (open !== undefined) { throw new FlowError(`step ${open} (backstage): never closed; add a backstage-end`); }
  const flow: Flow = { steps };
  if (raw.headersEnv !== undefined) {
    if (!isObject(raw.headersEnv)) { throw new FlowError('"headersEnv" must be an object { "header": "ENV_NAME" }'); }
    flow.headersEnv = {};
    for (const [h, name] of Object.entries(raw.headersEnv)) {
      if (!/^[\w-]+$/.test(h) || typeof name !== 'string' || !ENV_NAME.test(name)) { throw new FlowError(`"headersEnv": ${JSON.stringify(h)} must map a header name to an environment variable name`); }
      flow.headersEnv[h] = name;
    }
  }
  if (raw.storage !== undefined) {
    if (!isText(raw.storage)) { throw new FlowError('"storage" must be a file path'); }
    flow.storage = raw.storage;
  }
  return flow;
}

export function loadFlow(path: string): Flow {
  if (!existsSync(path)) { throw new RecordUsageError(`flow file not found: ${path}`); }
  return parseFlow(readFileSync(path, 'utf8'));
}

// ---------------------------------------------------------------------------
// Small helpers (tested)
// ---------------------------------------------------------------------------

/** Pixel size from a JPEG's SOF marker, or null when it is not a JPEG. */
export function jpegSize(buf: Uint8Array): { w: number, h: number } | null {
  if (buf.length < 4 || buf[0] !== 0xFF || buf[1] !== 0xD8) { return null; }
  let i = 2;
  while (i + 9 < buf.length) {
    if (buf[i] !== 0xFF) { i++; continue; }
    const marker = buf[i + 1];
    if (marker === 0xFF) { i++; continue; }
    if (marker >= 0xC0 && marker <= 0xCF && marker !== 0xC4 && marker !== 0xC8 && marker !== 0xCC) {
      return { h: (buf[i + 5] << 8) | buf[i + 6], w: (buf[i + 7] << 8) | buf[i + 8] };
    }
    i += 2 + ((buf[i + 2] << 8) | buf[i + 3]);
  }
  return null;
}

const SECRET_MASK = '••••••';
const MIN_FRAME_GAP = 1 / 30;
const MOVE_PAUSE_MS = 120;
const TYPE_PAUSE_MS = 35;
const SETTLE_MS = 250;
/** How long a recording waits, after the last step, for the app to answer what is still open. */
const ANSWER_CAP_MS = 10_000;
const ANSWER_QUIET_MS = 500;
const INPUT_STEPS = new Set(['click', 'fill', 'type', 'press', 'select']);
const PENDING_TEXT = { en: `no answer when the recording ended (waited ${ANSWER_CAP_MS / 1000} s)`, es: `sin respuesta al terminar la grabación (se esperó ${ANSWER_CAP_MS / 1000} s)` };

/** Same host, or two names under the same last two labels (app.x.test and api.x.test). IP addresses must match whole. */
function sameSite(a: string, b: string): boolean {
  const site = (h: string) => /^[\d.]+$/.test(h) ? h : h.split('.').slice(-2).join('.');
  return a === b || site(a) === site(b);
}
const DEFAULT_TIMEOUT_MS = 10_000;

const round = (n: number, places: number) => Math.round(n * 10 ** places) / 10 ** places;
const hasScheme = (s: string) => /^[a-z][a-z0-9+.-]*:/i.test(s);

/** Resolve a URL against the base. */
export function resolveUrl(url: string, base: string | undefined): string {
  if (hasScheme(url)) { return url; }
  if (!base) { throw new FlowError(`"${url}" is relative and there is no base URL (pass --url)`); }
  return new URL(url, base).href;
}

/** A base given as a local path becomes a file:// URL (a folder gets its trailing slash). */
export function normalizeBase(base: string | undefined): string | undefined {
  if (!base) { return undefined; }
  if (/^[a-z][a-z0-9+.-]*:\/\//i.test(base)) { return base; }
  const abs = resolve(base);
  const href = pathToFileURL(abs).href;
  return existsSync(abs) && statSync(abs).isDirectory() && !href.endsWith('/') ? `${href}/` : href;
}

/**
 * Origin and path only: a query string or a fragment can carry a token. A file: URL keeps only its last two path parts
 * (file:///app/login.html), so a clip never records the folder layout of the machine it was made on.
 */
export function publicUrl(url: string): string {
  try {
    const u = new URL(url);
    if (u.protocol === 'file:') { return `file:///${u.pathname.split('/').filter(Boolean).slice(-2).join('/')}`; }
    if (u.protocol === 'http:' || u.protocol === 'https:') { return `${u.origin}${u.pathname}`; }
    return u.protocol === 'about:' ? url : `${u.protocol}…`;
  }
  catch { return url; }
}

// ---------------------------------------------------------------------------
// Recording
// ---------------------------------------------------------------------------

export interface RecordOptions {
  /** The video language: the app errors the recorder words itself follow it. Default en. */
  lang?: 'es' | 'en'
  /** The explainer folder; the clip lands in <dir>/footage/<clip>/. */
  dir: string
  clip: string
  flow: Flow
  /** The commit (SHA) of the code the app was deployed from: stored in clip.json as "commit" (null when absent). */
  commit?: string
  /** The repository ("owner/name"): stored in clip.json as "repo" (null when absent). */
  repo?: string
  /** Folder of the flow file: a relative "storage" path resolves against it. */
  flowDir?: string
  /** Base URL (or local folder) that relative goto URLs resolve against. */
  url?: string
  width?: number
  height?: number
  dpr?: number
  chrome?: string
  /** Where valueEnv, textEnv and headersEnv are read from (default process.env). */
  env?: Record<string, string | undefined>
}

export interface RecordResult {
  clip: string
  path: string
  duration: number
  frames: number
  size: { w: number, h: number }
  events: number
  bytes: number
}

interface Rect { x: number, y: number, w: number, h: number }
interface Found { ok: boolean, rect: Rect, hit: boolean, name: string, secret: boolean, total: number, visible: number }

interface StorageState {
  cookies?: CdpParams[]
  origins?: { origin: string, localStorage?: { name: string, value: string }[] }[]
}

const sleep = async (ms: number) => Bun.sleep(ms);
const rectOut = (r: Rect): Rect => ({ x: round(r.x, 1), y: round(r.y, 1), w: round(r.w, 1), h: round(r.h, 1) });
const centre = (r: Rect) => ({ x: round(r.x + r.w / 2, 1), y: round(r.y + r.h / 2, 1) });

const cookieParams = (c: CdpParams): CdpParams => ({
  name: c.name,
  value: c.value,
  domain: c.domain,
  path: c.path ?? '/',
  secure: c.secure === true,
  httpOnly: c.httpOnly === true,
  ...(typeof c.expires === 'number' && c.expires > 0 ? { expires: c.expires } : {}),
  ...(['Strict', 'Lax', 'None'].includes(c.sameSite) ? { sameSite: c.sameSite } : {}),
});

/** Runs on every new document: seeds localStorage once per tab (a marker in sessionStorage), before page scripts. */
const storageScript = (origins: NonNullable<StorageState['origins']>) => `(function () {
  try {
    if (sessionStorage.getItem('__explain_seeded')) { return; }
    var origins = ${JSON.stringify(origins)};
    var here = location.protocol === 'file:' ? 'file://' : location.origin;
    origins.forEach(function (o) {
      if (o.origin !== here) { return; }
      (o.localStorage || []).forEach(function (kv) { localStorage.setItem(kv.name, kv.value); });
    });
    sessionStorage.setItem('__explain_seeded', '1');
  } catch (e) {}
})();`;

/** Injected in every document: resolves a flow target to a visible element and its rect. */
const FINDER = String.raw`
(function () {
  if (window.__explainFind) { return; }
  var norm = function (s) { return String(s || '').replace(/\s+/g, ' ').trim(); };
  var visible = function (el) {
    var r = el.getBoundingClientRect();
    if (r.width < 1 || r.height < 1) { return false; }
    if (getComputedStyle(el).visibility === 'hidden') { return false; }
    for (var n = el; n; n = n.parentElement) {
      var cs = getComputedStyle(n);
      if (cs.display === 'none' || Number(cs.opacity) < 0.05) { return false; }
    }
    return true;
  };
  var nameOf = function (el) {
    var al = el.getAttribute('aria-label');
    if (al) { return norm(al); }
    var lb = el.getAttribute('aria-labelledby');
    if (lb) {
      return norm(lb.split(/\s+/).map(function (id) { var e = document.getElementById(id); return e ? e.textContent : ''; }).join(' '));
    }
    if (el.labels && el.labels.length) { return norm(Array.prototype.map.call(el.labels, function (l) { return l.textContent; }).join(' ')); }
    if (el.tagName === 'IMG') { return norm(el.alt); }
    if (el.tagName === 'INPUT' && /^(submit|button|reset)$/.test(el.type)) { return norm(el.value); }
    return norm(el.textContent) || norm(el.getAttribute('title')) || norm(el.getAttribute('placeholder'));
  };
  var shown = function (el) {
    var own = el.getAttribute('aria-label') || (el.labels && el.labels.length ? el.labels[0].textContent : '') || el.alt || (el.tagName === 'INPUT' && /^(submit|button|reset)$/.test(el.type) ? el.value : '') || el.textContent || el.getAttribute('placeholder') || '';
    own = String(own).replace(/\s+/g, ' ').trim();
    return own.length > 40 ? own.slice(0, 39) + '…' : own;
  };
  var roleOf = function (el) {
    var r = el.getAttribute('role');
    if (r) { return r; }
    var t = el.tagName;
    if (t === 'BUTTON') { return 'button'; }
    if (t === 'A') { return el.hasAttribute('href') ? 'link' : ''; }
    if (/^H[1-6]$/.test(t)) { return 'heading'; }
    if (t === 'SELECT') { return 'combobox'; }
    if (t === 'TEXTAREA') { return 'textbox'; }
    if (t === 'IMG') { return 'img'; }
    if (t === 'NAV') { return 'navigation'; }
    if (t === 'DIALOG') { return 'dialog'; }
    if (t === 'LI') { return 'listitem'; }
    if (t === 'INPUT') {
      var ty = el.type;
      if (/^(button|submit|reset)$/.test(ty)) { return 'button'; }
      if (ty === 'checkbox' || ty === 'radio') { return ty; }
      return 'textbox';
    }
    return '';
  };
  // strict (proofs): the whole trimmed text, case-sensitive. Otherwise case-insensitive, whole text (exact) or a part.
  var match = function (have, want, exact, strict) {
    if (strict) { return have === norm(want); }
    have = have.toLowerCase();
    want = norm(want).toLowerCase();
    return exact ? have === want : have.indexOf(want) >= 0;
  };
  var candidates = function (t) {
    var all = Array.prototype.slice.call(document.querySelectorAll('*'));
    if (t.testid !== undefined) { return Array.prototype.slice.call(document.querySelectorAll('[data-testid="' + String(t.testid).replace(/"/g, '\\"') + '"]')); }
    if (t.css !== undefined) { return Array.prototype.slice.call(document.querySelectorAll(t.css)); }
    if (t.role !== undefined) {
      return all.filter(function (el) { return roleOf(el) === t.role && (t.name === undefined || match(nameOf(el), t.name, t.exact, t.strict)); });
    }
    if (t.label !== undefined) {
      return all.filter(function (el) {
        if (!/^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName) && !el.hasAttribute('aria-label')) { return false; }
        return match(nameOf(el), t.label, t.exact, t.strict);
      });
    }
    if (t.placeholder !== undefined) {
      return all.filter(function (el) { return el.hasAttribute('placeholder') && match(norm(el.getAttribute('placeholder')), t.placeholder, t.exact, t.strict); });
    }
    if (t.text !== undefined) {
      var hits = all.filter(function (el) {
        return !/^(SCRIPT|STYLE|HEAD|META|TITLE|HTML|BODY)$/.test(el.tagName) && match(norm(el.textContent), t.text, t.exact, t.strict);
      });
      return hits.filter(function (el) { return !hits.some(function (o) { return o !== el && el.contains(o); }); });
    }
    return [];
  };
  var rectOf = function (el) {
    var r = el.getBoundingClientRect();
    return { x: r.x, y: r.y, w: r.width, h: r.height };
  };
  window.__explainFind = function (t, scroll) {
    var all = candidates(t);
    var vis = all.filter(visible);
    var el = vis[t.nth || 0];
    if (!el) { return { ok: false, total: all.length, visible: vis.length }; }
    var r = el.getBoundingClientRect();
    if (scroll && (r.top < 0 || r.bottom > innerHeight || r.left < 0 || r.right > innerWidth)) {
      el.scrollIntoView({ block: 'center', inline: 'nearest', behavior: 'instant' });
    }
    var rect = rectOf(el);
    var hit = document.elementFromPoint(rect.x + rect.w / 2, rect.y + rect.h / 2);
    return {
      ok: true,
      rect: rect,
      hit: !!hit && (hit === el || el.contains(hit) || hit.contains(el)),
      name: shown(el),
      secret: el.tagName === 'INPUT' && el.type === 'password',
      total: all.length,
      visible: vis.length,
    };
  };
})();
`;

/** Poll until `fn` returns a truthy value; an error inside `fn` (a page that is navigating) counts as "not yet". */
async function poll<T>(fn: () => Promise<T | undefined | false>, timeoutMs: number, what: () => string): Promise<T> {
  const deadline = Date.now() + timeoutMs;
  for (;;) {
    try {
      const v = await fn();
      if (v) { return v; }
    }
    catch {}
    if (Date.now() >= deadline) { throw new Error(`timed out after ${timeoutMs} ms waiting for ${what()}`); }
    await sleep(60);
  }
}

async function evalPage(cdp: CdpClient, expression: string): Promise<unknown> {
  const r = await cdp.send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
  if (r.exceptionDetails) { throw new Error(String(r.exceptionDetails.exception?.description ?? r.exceptionDetails.text)); }
  return r.result?.value;
}

async function connectToPage(profile: string, exited: Promise<number>, stderrTail: () => string): Promise<CdpClient> {
  const portFile = join(profile, 'DevToolsActivePort');
  const deadline = Date.now() + 20_000;
  let dead = false;
  void exited.then(() => { dead = true; });
  let port = 0;
  while (!port) {
    if (dead) { throw new Error(`Chrome exited before it opened a debugging port.\n${stderrTail()}`); }
    if (Date.now() > deadline) { throw new Error(`Chrome did not open a debugging port within 20 s.\n${stderrTail()}`); }
    if (existsSync(portFile)) { port = Number(readFileSync(portFile, 'utf8').split('\n')[0]) || 0; }
    if (!port) { await sleep(50); }
  }
  let wsUrl = '';
  while (!wsUrl) {
    try {
      const list = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json() as { type: string, webSocketDebuggerUrl?: string }[];
      wsUrl = list.find(t => t.type === 'page')?.webSocketDebuggerUrl ?? '';
    }
    catch {}
    if (!wsUrl) {
      if (Date.now() > deadline) { throw new Error('Chrome opened no page to record.'); }
      await sleep(50);
    }
  }
  return CdpClient.connect(wsUrl);
}

/** Every string inside parsed JSON. A string that is JSON itself is searched too (numbers are read from its text). */
export function addJsonLeaves(v: unknown, add: (s: string) => void): void {
  if (typeof v === 'string') {
    add(v);
    if (/^\s*[{[]/.test(v)) { addJsonText(v, add); }
  }
  else if (Array.isArray(v)) { for (const x of v) { addJsonLeaves(x, add); } }
  else if (v && typeof v === 'object') { for (const x of Object.values(v)) { addJsonLeaves(x, add); } }
}

const JSON_NUMBER = /-?\d+(?:\.\d+)?(?:e[+-]?\d+)?/iy;

/**
 * Every scalar of a JSON text: its strings, and its numbers of 3 or more digits taken from the text itself, so an
 * integer above 2^53 keeps its original digits (a parse into a JS number would round them). Not JSON: nothing is added.
 */
export function addJsonText(text: string, add: (s: string) => void): void {
  let parsed: unknown;
  try { parsed = JSON.parse(text); }
  catch { return; }
  addJsonLeaves(parsed, add);
  for (let i = 0; i < text.length;) {
    const ch = text[i];
    if (ch === '"') {
      for (i++; i < text.length && text[i] !== '"'; i += text[i] === '\\' ? 2 : 1) { ; }
      i++;
    }
    else if (ch === '-' || (ch >= '0' && ch <= '9')) {
      JSON_NUMBER.lastIndex = i;
      const m = JSON_NUMBER.exec(text);
      if (!m) { i++; continue; }
      if (/\d{3,}/.test(m[0])) {
        add(m[0]);
        if (m[0].startsWith('-')) { add(m[0].slice(1)); }
      }
      i += m[0].length;
    }
    else { i++; }
  }
}

/**
 * A URL inside free text loses its ?query and #fragment (up to the next whitespace or double quote): a redirect URL
 * can carry a code or a token, and the token may hold ) ' or [. Schemes http(s), ws(s), ftp(s), file and
 * chrome-extension in any case; a relative path with a query (/callback?code=... or page?code=...); a data: URL after
 * its media type; a ;jsessionid= path parameter.
 */
export const stripUrlQueries = (text: string): string => text
  .replace(/;jsessionid=[^\s"?#;]*/gi, '')
  .replace(/\bdata:[^\s"]*/gi, m => /^data:[\w.+-]+\/[\w.+-]+/i.exec(m)?.[0] ?? 'data:')
  .replace(/\b(?:https?|wss?|ftps?|file|chrome-extension):\/\/[^\s"]*/gi, m => m.replace(/[?#][\s\S]*$/, ''))
  .replace(/(^|[\s"'(=[,])(\.{0,2}\/[\w.~%+@-]*(?:\/[\w.~%+@-]*)*)[?#][^\s"]*/g, '$1$2')
  .replace(/(^|[\s"'(=[,])([\w.~%+@-]+(?:\/[\w.~%+@-]+)*)\?[\w.~%+-]+=[^\s"]*/g, '$1$2');

const visibleSecretMessage = (what: string) => `${what} would be typed into a field that is not type=password, so the value would be visible in the video. Type it into a password field, or set "visibleSecret": true on the step to accept that`;

/** A storage value of this many characters (an id, a token) is masked inside URLs too. */
const URL_MASK_MIN = 12;

const CLIP_NAME = /^[a-z0-9][\w-]*$/i;

const sha256 = (bytes: string | Uint8Array): string => createHash('sha256').update(bytes).digest('hex');

const sortKeys = (v: unknown): unknown => Array.isArray(v)
  ? v.map(sortKeys)
  : v && typeof v === 'object'
    ? Object.fromEntries(Object.entries(v).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)).map(([k, x]) => [k, sortKeys(x)]))
    : v;

/**
 * What a clip was recorded from, as 16 hex chars (clip.json "flowHash"): the flow exactly as run (demo auth already
 * merged in), the storage file's bytes (null when there is none) and the viewport. Any change to one of them
 * makes the old clip stale.
 */
export function recordingHash(input: { flow: Flow, storage: string | Uint8Array | null, viewport: { w: number, h: number, dpr: number } }): string {
  // The storage file's bytes are in the hash already; its folder is not, so moving the folder keeps the clip fresh.
  const flow = input.flow.storage ? { ...input.flow, storage: input.flow.storage.split(/[\\/]/).pop() } : input.flow;
  const canonical = JSON.stringify(sortKeys({ flow, storageSha256: input.storage === null ? null : sha256(input.storage), viewport: input.viewport }));
  return sha256(canonical).slice(0, 16);
}

// Cleanups of the recordings in progress. A SIGINT or SIGTERM kills their Chrome, removes their temp folders, then exits.
const liveRecordings = new Set<() => Promise<void>>();
let signalsHooked = false;
function hookSignals() {
  if (signalsHooked) { return; }
  signalsHooked = true;
  for (const [name, code] of [['SIGINT', 130], ['SIGTERM', 143]] as const) {
    process.on(name, () => {
      void Promise.allSettled([...liveRecordings].map(async fn => fn())).then(() => process.exit(code));
    });
  }
}

/**
 * Drive a flow in headless Chrome and store the screencast as <dir>/footage/<clip>/ (clip.json plus frames/*.jpg).
 * The clip is built in a temp folder and moved into place at the end; a failing step throws an error that names it,
 * saves <dir>/footage/<clip>.fail.png and leaves no partial clip.
 */
export async function recordClip(opts: RecordOptions): Promise<RecordResult> {
  const { clip, flow } = opts;
  const width = opts.width ?? 1440;
  const height = opts.height ?? 900;
  const dpr = opts.dpr ?? 2;
  if (!CLIP_NAME.test(clip)) { throw new RecordUsageError(`clip name "${clip}" must be letters, digits, - or _`); }
  for (const [n, v] of [['width', width], ['height', height], ['dpr', dpr]] as const) {
    if (!Number.isFinite(v) || v <= 0) { throw new RecordUsageError(`--${n} must be a positive number`); }
  }
  if (!existsSync(opts.dir) || !statSync(opts.dir).isDirectory()) { throw new RecordUsageError(`explainer folder not found: ${opts.dir}`); }
  const base = normalizeBase(opts.url);

  // A new recording of this clip starts here: the old clip and its failure screenshot go now, so a run that fails
  // later never leaves an older recording behind to be mistaken for this one.
  const footage = join(opts.dir, 'footage');
  const finalDir = join(footage, clip);
  const failPng = join(footage, `${clip}.fail.png`);
  if (existsSync(finalDir)) { console.error(`explain: removed the previous clip ${clip}`); }
  rmSync(finalDir, { recursive: true, force: true });
  rmSync(failPng, { force: true });
  const recordedAt = new Date().toISOString();

  // Secrets: read here, never printed or written. A missing variable is reported by name only.
  const env = opts.env ?? process.env;
  const secrets: string[] = [];
  const fromEnvValues = new Set<string>();
  const fromEnv = (name: string): string => {
    const v = env[name];
    if (!v) { throw new FlowError(`environment variable ${name} is not set`); }
    secrets.push(v);
    fromEnvValues.add(v);
    return v;
  };
  const headers: Record<string, string> = {};
  for (const [h, name] of Object.entries(flow.headersEnv ?? {})) { headers[h] = fromEnv(name); }
  const typed = flow.steps.map(s => s.valueEnv ? fromEnv(s.valueEnv) : s.textEnv ? fromEnv(s.textEnv) : s.value ?? s.text);
  // Only values that come from the environment or the storage file are masked (never a word the page happens to show).
  // Values under 3 characters are skipped: they would mask half of any text.
  const weak = new Set<string>();
  // A storage value is also masked in its URL-encoded and JSON-escaped forms.
  const addSecret = (v: unknown) => {
    if (typeof v !== 'string') { return; }
    for (const form of new Set([v, encodeURIComponent(v), JSON.stringify(v).slice(1, -1)])) {
      if (form.length < 3) { continue; }
      secrets.push(form);
      // A short storage value (a name, an id like "1234") would mask path segments of any URL, so only long ones count there.
      if (form.length < URL_MASK_MIN && !fromEnvValues.has(form)) { weak.add(form); }
    }
  };
  // The longest values first, so a value that contains another is masked whole. In a URL field, weak values stay.
  const scrub = (s: string, inUrl = false) => [...secrets].sort((a, b) => b.length - a.length).reduce((acc, v) => (v.length >= 3 && !(inUrl && weak.has(v)) ? acc.split(v).join(SECRET_MASK) : acc), stripUrlQueries(s));

  let storage: StorageState | undefined;
  let storageName: string | null = null;
  let storageBytes: Buffer | null = null;
  if (flow.storage) {
    const path = isAbsolute(flow.storage) ? flow.storage : join(opts.flowDir ?? process.cwd(), flow.storage);
    if (!existsSync(path)) { throw new FlowError(`storage file not found: ${path}`); }
    storageBytes = readFileSync(path);
    try { storage = JSON.parse(storageBytes.toString('utf8')) as StorageState; }
    catch { throw new FlowError(`storage file is not valid JSON: ${path}`); }
    storageName = basename(path);
    for (const ck of storage.cookies ?? []) {
      addSecret(ck.value);
      // A page often shows the decoded form of a cookie value.
      try { addSecret(decodeURIComponent(String(ck.value))); }
      catch {}
      // A cookie often holds JSON (raw or URL-encoded): walk it like a localStorage value.
      addJsonText(String(ck.value), addSecret);
      try { addJsonText(decodeURIComponent(String(ck.value)), addSecret); }
      catch {}
    }
    for (const o of storage.origins ?? []) {
      for (const kv of o.localStorage ?? []) {
        addSecret(kv.value);
        // A page often logs one field of a stored JSON object, not the whole value.
        addJsonText(String(kv.value), addSecret);
      }
    }
  }
  const firstGoto = flow.steps.find(s => s.do === 'goto');
  const startUrl = publicUrl(firstGoto ? resolveUrl(firstGoto.url!, base) : base ?? 'about:blank');

  const tmp = join(footage, `.${clip}.tmp-${process.pid}`);
  mkdirSync(footage, { recursive: true });
  rmSync(tmp, { recursive: true, force: true });
  mkdirSync(join(tmp, 'frames'), { recursive: true });

  const chrome = launchChrome('about:blank', opts.chrome, {
    args: [`--force-device-scale-factor=${dpr}`, `--window-size=${width},${height}`, '--hide-scrollbars', '--remote-debugging-port=0', '--mute-audio', '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows'],
  });
  let cdp: CdpClient | undefined;
  let stepLabel = '';
  const cleanup = async () => {
    cdp?.close();
    await chrome.kill();
    rmSync(tmp, { recursive: true, force: true });
  };
  liveRecordings.add(cleanup);
  hookSignals();
  try {
    if (!chrome.profile) { throw new Error('Chrome handle has no profile folder.'); }
    cdp = await connectToPage(chrome.profile, chrome.exited, chrome.stderrTail);
    const c = cdp;
    const events: CdpParams[] = [];
    const frames: { t: number, f: string }[] = [];
    let bytes = 0;
    const want = { w: Math.round(width * dpr), h: Math.round(height * dpr) };
    const size = want;
    let wrongSize = 0;
    const sizesSeen = new Map<string, number>();
    const seen = () => [...sizesSeen].map(([s, n]) => `${s} x${n}`).join(', ') || 'none';
    let t0: number | undefined;
    let lastT = -1;
    let pending: { rel: number, buf: Buffer } | undefined;
    let flushTimer: ReturnType<typeof setTimeout> | undefined;
    let gotFirst!: () => void;
    const firstFrame = new Promise<void>((r) => { gotFirst = r; });
    const T = () => (t0 === undefined ? 0 : Math.max(0, Date.now() / 1000 - t0));

    const commit = (rel: number, buf: Buffer) => {
      const t = round(Math.max(rel, lastT < 0 ? 0 : lastT + MIN_FRAME_GAP), 4);
      const f = `${String(frames.length + 1).padStart(6, '0')}.jpg`;
      writeFileSync(join(tmp, 'frames', f), buf);
      frames.push({ t, f });
      bytes += buf.length;
      lastT = t;
    };
    const flushPending = () => {
      if (flushTimer) { clearTimeout(flushTimer); flushTimer = undefined; }
      if (pending) { commit(pending.rel, pending.buf); pending = undefined; }
    };
    c.on('Page.screencastFrame', (p) => {
      void c.send('Page.screencastFrameAck', { sessionId: p.sessionId }).catch(() => {});
      const ts = Number(p.metadata?.timestamp);
      const buf = Buffer.from(p.data as string, 'base64');
      // A frame from an unpinned viewport (another size) would break the clip's geometry: drop it.
      const got = jpegSize(buf);
      const key = got ? `${got.w}x${got.h}` : 'not-jpeg';
      sizesSeen.set(key, (sizesSeen.get(key) ?? 0) + 1);
      if (!got || got.w !== want.w || got.h !== want.h) { wrongSize++; return; }
      if (t0 === undefined) {
        t0 = ts;
        gotFirst();
      }
      const rel = ts - t0;
      if (lastT < 0 || rel - lastT >= MIN_FRAME_GAP - 1e-9) {
        pending = undefined;
        if (flushTimer) { clearTimeout(flushTimer); flushTimer = undefined; }
        commit(rel, buf);
      }
      else {
        // Closer than 1/30 s to the last kept frame: hold it, so the final state of the page is never lost.
        pending = { rel, buf };
        flushTimer ??= setTimeout(flushPending, Math.max(0, (lastT + MIN_FRAME_GAP - T()) * 1000));
      }
    });

    const push = (e: CdpParams) => events.push(e);
    const fail = (kind: string, text: string, extra: CdpParams = {}) => { if (t0 !== undefined) { push({ type: 'error', t: round(T(), 3), kind, text: scrub(text).slice(0, 300), ...extra }); } };
    c.on('Page.frameNavigated', (p) => {
      if (!p.frame?.parentId && t0 !== undefined) { push({ type: 'nav', t: round(T(), 3), url: publicUrl(String(p.frame.url)) }); }
    });
    c.on('Runtime.consoleAPICalled', (p) => {
      if (p.type === 'error') { fail('console', (p.args ?? []).map((a: CdpParams) => String(a.value ?? a.description ?? '')).join(' ')); }
    });
    c.on('Log.entryAdded', (p) => {
      // "Failed to load resource: the server responded with a status of 404" is network noise: the http event covers it, with its status.
      if (p.entry?.level === 'error' && !/the server responded with a status of \d{3}/.test(String(p.entry.text))) { fail('console', String(p.entry.text)); }
    });
    c.on('Runtime.exceptionThrown', (p) => { fail('exception', String(p.exceptionDetails?.exception?.description ?? p.exceptionDetails?.text)); });
    c.on('Network.responseReceived', (p) => {
      if (p.response?.status >= 400) { fail('http', `${p.response.status} ${publicUrl(String(p.response.url))}`, { status: p.response.status }); }
    });
    let inflight = 0;
    let lastNet = Date.now();
    // The requests whose answer the recording still waits for: fetch, XHR and page loads to the app's own site. Event
    // streams, websockets, beacons, assets and third parties are left out, and so is a call that repeats after the first
    // user input one made before it (a poll). Response headers settle a request: a stream stays open by design.
    const owed = new Map<string, { what: string, caused: boolean }>();
    const loadCalls = new Set<string>();
    let acted = false;
    let lastOwed = 0;
    const settled = (p: CdpParams) => { if (owed.delete(p.requestId)) { lastOwed = Date.now(); } };
    c.on('Network.requestWillBeSent', (p) => {
      inflight++;
      lastNet = Date.now();
      settled(p);
      const url = URL.parse(String(p.request?.url));
      const app = URL.parse(startUrl);
      if (!['Fetch', 'XHR', 'Document'].includes(p.type) || !url?.protocol.startsWith('http') || !app || !sameSite(url.hostname, app.hostname)) { return; }
      const what = `${p.request.method} ${url.origin}${url.pathname}`;
      if (!acted) { loadCalls.add(what); }
      else if (loadCalls.has(what)) { return; }
      owed.set(p.requestId, { what, caused: acted });
      lastOwed = Date.now();
    });
    c.on('Network.responseReceived', settled);
    const requestDone = (p: CdpParams) => {
      inflight = Math.max(0, inflight - 1);
      lastNet = Date.now();
      settled(p);
    };
    c.on('Network.loadingFinished', requestDone);
    c.on('Network.loadingFailed', requestDone);

    await Promise.all(['Page', 'Runtime', 'Network', 'Log'].map(async d => c.send(`${d}.enable`)));
    // Workers and cross-site iframes live in their own targets: attach to each, turn its network reporting on before it
    // runs, so a 500 from there becomes an http event too.
    const attach = async (sessionId: string) => {
      try {
        await c.send('Network.enable', {}, 10_000, sessionId);
        // Not awaited: a cross-site iframe's exceptions and console errors count too, and a worker may lack a domain.
        for (const d of ['Runtime', 'Log']) { void c.send(`${d}.enable`, {}, 10_000, sessionId).catch(() => {}); }
        await c.send('Target.setAutoAttach', { autoAttach: true, waitForDebuggerOnStart: true, flatten: true }, 10_000, sessionId);
      }
      catch {}
      finally { await c.send('Runtime.runIfWaitingForDebugger', {}, 10_000, sessionId).catch(() => {}); }
    };
    c.on('Target.attachedToTarget', (p) => { if (typeof p.sessionId === 'string') { void attach(p.sessionId); } });
    await c.send('Target.setAutoAttach', { autoAttach: true, waitForDebuggerOnStart: true, flatten: true });
    await c.send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: dpr, mobile: false });
    if (Object.keys(headers).length) { await c.send('Network.setExtraHTTPHeaders', { headers }); }
    if (storage?.cookies?.length) { await c.send('Network.setCookies', { cookies: storage.cookies.map(cookieParams) }); }
    if (storage?.origins?.length) { await c.send('Page.addScriptToEvaluateOnNewDocument', { source: storageScript(storage.origins) }); }
    await c.send('Page.addScriptToEvaluateOnNewDocument', { source: FINDER });
    await evalPage(c, FINDER);

    // Pin the viewport and prove it before recording: a window-size flag alone can leave a shorter viewport under load.
    const pinDeadline = Date.now() + 10_000;
    let metrics = 'no answer';
    for (let tries = 0; ; tries++) {
      const vv = (await c.send('Page.getLayoutMetrics')).cssVisualViewport;
      metrics = vv ? `${vv.clientWidth}x${vv.clientHeight}` : 'no answer';
      if (vv && Math.round(vv.clientWidth) === width && Math.round(vv.clientHeight) === height) { break; }
      if (Date.now() > pinDeadline) { throw new Error(`viewport is ${metrics}, expected ${width}x${height} after 10 s (Emulation.setDeviceMetricsOverride did not take effect)`); }
      if (tries % 10 === 9) { await c.send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: dpr, mobile: false }); }
      await sleep(100);
    }
    await c.send('Page.startScreencast', { format: 'jpeg', quality: 90, maxWidth: Math.round(width * dpr), maxHeight: Math.round(height * dpr), everyNthFrame: 1 });
    if (!await Promise.race([firstFrame.then(() => true), sleep(1000).then(() => false)])) {
      // A page that never changed sends nothing: nudge it.
      await evalPage(c, 'document.documentElement.style.background = "#fff"');
      if (!await Promise.race([firstFrame.then(() => true), sleep(1000).then(() => false)])) {
        throw new Error(`no frame of ${want.w}x${want.h} within 2 s (frame sizes seen: ${seen()})`);
      }
    }

    // ---- helpers bound to this page ----
    const mouse = async (type: string, p: { x: number, y: number }, extra: CdpParams = {}) => c.send('Input.dispatchMouseEvent', { type, x: p.x, y: p.y, ...extra });
    const find = async (target: Target, scroll: boolean): Promise<Found> => (await evalPage(c, `window.__explainFind(${JSON.stringify(target)}, ${scroll})`)) as Found;
    /** Wait for the target to be visible and still (two polls, same rect) and, for a click, not covered. */
    const locate = async (target: Target, timeout: number, scroll: boolean, needHit: boolean): Promise<Found> => {
      let prev: Rect | undefined;
      let last: Found | undefined;
      try {
        return await poll(async () => {
          const r = await find(target, scroll);
          last = r;
          if (!r.ok || (needHit && !r.hit)) { prev = undefined; return false; }
          const same = prev && prev.x === r.rect.x && prev.y === r.rect.y && prev.w === r.rect.w && prev.h === r.rect.h;
          prev = r.rect;
          return same ? r : false;
        }, timeout, () => describeTarget(target));
      }
      catch (e) {
        const why = !last ? 'the page did not answer' : !last.ok ? `${last.total} in the page, ${last.visible} visible` : 'covered by another element';
        throw new Error(`${e instanceof Error ? e.message : String(e)} (${why})`);
      }
    };
    const moveTo = async (p: { x: number, y: number }) => { await mouse('mouseMoved', p); await sleep(MOVE_PAUSE_MS); };
    const clickAt = async (p: { x: number, y: number }) => {
      await moveTo(p);
      await mouse('mousePressed', p, { button: 'left', buttons: 1, clickCount: 1 });
      await mouse('mouseReleased', p, { button: 'left', buttons: 0, clickCount: 1 });
    };
    const typeText = async (text: string) => {
      for (const ch of Array.from(text)) {
        await c.send('Input.insertText', { text: ch });
        await sleep(TYPE_PAUSE_MS);
      }
    };
    const press = async (name: string) => {
      const k = KEYS[name];
      const keyInfo = k ? { key: name, code: k.code, windowsVirtualKeyCode: k.vk } : { key: name, text: name };
      await c.send('Input.dispatchKeyEvent', { type: 'keyDown', ...keyInfo, ...(k?.text ? { text: k.text } : {}) });
      await c.send('Input.dispatchKeyEvent', { type: 'keyUp', ...keyInfo });
    };
    const wheel = async (dy: number) => {
      const p = { x: width / 2, y: height / 2 };
      const n = Math.max(1, Math.ceil(Math.abs(dy) / 40));
      for (let i = 0; i < n; i++) {
        await mouse('mouseWheel', p, { deltaX: 0, deltaY: dy / n });
        await sleep(16);
      }
    };

    let openBackstage: { t: number, id: string, what: string } | undefined;
    for (let i = 0; i < flow.steps.length; i++) {
      const step = flow.steps[i];
      stepLabel = `step ${i + 1} (${step.do}${step.target ? ` ${describeTarget(step.target)}` : step.url ? ` ${step.url.split(/[?#]/)[0]}` : ''})`;
      const timeout = step.timeout ?? DEFAULT_TIMEOUT_MS;
      const t = round(T(), 3);
      const value = typed[i];
      let settle = true;
      const record = (extra: CdpParams) => push({ type: 'step', do: step.do, t, end: round(T(), 3), ...extra });
      acted ||= INPUT_STEPS.has(step.do);
      switch (step.do) {
        case 'chapter':
          push({ type: 'chapter', t, id: step.id, label: step.label });
          settle = false;
          break;
        case 'goto': {
          const loaded = c.once('Page.loadEventFired', undefined, 30_000);
          loaded.catch(() => {});
          // Chrome answers ERR_ABORTED when the navigation is superseded (the initial about:blank still settling under load): try again.
          let nav = await c.send('Page.navigate', { url: resolveUrl(step.url!, base) });
          for (let attempt = 0; nav.errorText === 'net::ERR_ABORTED' && attempt < 3; attempt++) {
            await sleep(200);
            nav = await c.send('Page.navigate', { url: resolveUrl(step.url!, base) });
          }
          if (nav.errorText) { throw new Error(`navigation failed: ${nav.errorText}`); }
          await loaded;
          record({ label: hasScheme(step.url!) ? publicUrl(step.url!) : step.url!.split(/[?#]/)[0] });
          break;
        }
        case 'click':
        case 'hover': {
          const f = await locate(step.target!, timeout, true, true);
          const p = centre(f.rect);
          if (step.do === 'click') { await clickAt(p); }
          else { await moveTo(p); }
          record({ rect: rectOut(f.rect), point: p, label: f.name || describeTarget(step.target) });
          break;
        }
        case 'fill': {
          const f = await locate(step.target!, timeout, true, true);
          if (step.valueEnv !== undefined && !f.secret && !step.visibleSecret) { throw new Error(visibleSecretMessage(`valueEnv ${step.valueEnv}`)); }
          const p = centre(f.rect);
          await clickAt(p);
          await evalPage(c, '(function () { var e = document.activeElement; if (e && typeof e.select === "function") { e.select(); } })()');
          if (value === '') { await press('Backspace'); }
          else { await typeText(value!); }
          const secret = f.secret || step.valueEnv !== undefined;
          record({ rect: rectOut(f.rect), point: p, label: f.name || describeTarget(step.target), text: secret ? SECRET_MASK : value });
          break;
        }
        case 'type':
          if (step.textEnv !== undefined && !step.visibleSecret && !await evalPage(c, '!!document.activeElement && document.activeElement.type === "password"')) {
            throw new Error(visibleSecretMessage(`textEnv ${step.textEnv}`));
          }
          await typeText(value!);
          record({ text: step.textEnv !== undefined ? SECRET_MASK : value });
          break;
        case 'press':
          await press(step.key!);
          record({ text: step.key });
          break;
        case 'select': {
          const f = await locate(step.target!, timeout, true, true);
          const p = centre(f.rect);
          await moveTo(p);
          const wanted = JSON.stringify(step.value);
          const ok = await evalPage(c, `(function () {
            var s = Array.prototype.slice.call(document.querySelectorAll('select')).filter(function (e) { var r = e.getBoundingClientRect(); return Math.abs(r.x - ${f.rect.x}) < 1 && Math.abs(r.y - ${f.rect.y}) < 1; })[0];
            if (!s) { return false; }
            var opt = Array.prototype.find.call(s.options, function (o) { return o.value === ${wanted} || o.label === ${wanted}; });
            if (!opt) { return false; }
            s.value = opt.value;
            s.dispatchEvent(new Event('input', { bubbles: true }));
            s.dispatchEvent(new Event('change', { bubbles: true }));
            return true;
          })()`);
          if (!ok) { throw new Error(`no <select> option ${wanted} at that target`); }
          record({ rect: rectOut(f.rect), point: p, label: f.name || describeTarget(step.target), text: step.value });
          break;
        }
        case 'scroll':
          if (step.y !== undefined) {
            await wheel(step.y);
            record({ text: String(step.y) });
          }
          else {
            const f = await locate(step.target!, timeout, false, false);
            await wheel(f.rect.y + f.rect.h / 2 - height / 2);
            record({ rect: rectOut((await find(step.target!, false)).rect), label: describeTarget(step.target) });
          }
          break;
        case 'waitFor': {
          if (step.target) { await locate(step.target, timeout, false, false); }
          else if (step.text !== undefined) {
            const needle = JSON.stringify(step.text);
            await poll(async () => evalPage(c, `!!document.body && document.body.innerText.indexOf(${needle}) >= 0`), timeout, () => `text "${step.text}"`);
          }
          else if (step.url !== undefined) {
            const needle = JSON.stringify(step.url);
            await poll(async () => evalPage(c, `location.href.indexOf(${needle}) >= 0`), timeout, () => `a URL containing "${step.url}"`);
          }
          else if (step.idle) { await poll(async () => inflight === 0 && Date.now() - lastNet >= 500, timeout, () => 'the network to be idle'); }
          else { await sleep(step.ms!); }
          // A wait that returned at once is not worth an event, unless the flow asked to keep it.
          const end = round(T(), 3);
          if (step.keep || end - t >= 0.15) { push({ type: 'wait', t, end, keep: step.keep === true }); }
          break;
        }
        case 'proof': {
          // A proof must not pass on a partial match ("Inscrito" inside "No inscrito"): text locators are exact unless the step says exact: false.
          const f = await locate({ ...step.target!, strict: step.target!.exact !== false }, timeout, false, false);
          push({ type: 'proof', t: round(T(), 3), rect: rectOut(f.rect), label: step.label });
          settle = false;
          break;
        }
        case 'backstage':
          openBackstage = { t, id: step.id!, what: step.what! };
          settle = false;
          break;
        case 'backstage-end':
          push({ type: 'backstage', t: openBackstage!.t, end: t, id: openBackstage!.id, what: openBackstage!.what });
          openBackstage = undefined;
          settle = false;
          break;
        case 'pause':
          await sleep(step.ms!);
          settle = false;
          break;
        default:
          break;
      }
      if (settle) { await sleep(SETTLE_MS); }
    }
    stepLabel = '';

    await c.send('Page.stopScreencast');
    // A stray frame or two while the override settles is harmless (it is dropped); many mean the viewport never held.
    if (wrongSize > 3 && wrongSize / (wrongSize + frames.length) > 0.1) {
      throw new Error(`${wrongSize} of ${wrongSize + frames.length} frames were not ${want.w}x${want.h} (frame sizes seen: ${seen()})`);
    }
    await sleep(40);
    flushPending();
    const duration = round(Math.max(T(), lastT), 3);
    // The video ends here, but the app may not have answered yet: an error that arrives now is still this recording's.
    const answerBy = Date.now() + ANSWER_CAP_MS;
    while (Date.now() < answerBy && (owed.size > 0 || Date.now() - lastOwed < ANSWER_QUIET_MS)) { await sleep(50); }
    for (const r of owed.values()) {
      if (r.caused) { fail('pending', `${PENDING_TEXT[opts.lang ?? 'en']}: ${r.what}`); }
    }
    const clipJson = {
      version: 1,
      clip,
      url: startUrl,
      baseUrl: base ? publicUrl(base) : null,
      recordedAt,
      commit: opts.commit ?? null,
      repo: opts.repo ?? null,
      flowHash: recordingHash({ flow, storage: storageBytes, viewport: { w: width, h: height, dpr } }),
      storage: storageName,
      viewport: { w: width, h: height },
      dpr,
      size,
      duration,
      frames,
      events: events.sort((a, b) => a.t - b.t),
    };
    // Mask secret values in the free-text fields only, never in structural ones (a short secret must not touch "true" or a file name).
    for (const e of clipJson.events) { for (const k of ['label', 'text', 'url', 'what']) { if (typeof e[k] === 'string') { e[k] = scrub(e[k], k === 'url'); } } }
    writeFileSync(join(tmp, 'clip.json'), JSON.stringify(clipJson, null, 1));
    renameSync(tmp, finalDir);
    return { clip, path: finalDir, duration, frames: frames.length, size, events: events.length, bytes };
  }
  catch (e) {
    const message = e instanceof Error ? e.message : String(e);
    if (cdp) {
      try {
        const shot = await cdp.send('Page.captureScreenshot', { format: 'png' }, 10_000);
        writeFileSync(failPng, Buffer.from(shot.data as string, 'base64'));
      }
      catch {}
    }
    throw new Error(scrub(stepLabel ? `${stepLabel}: ${message}` : message));
  }
  finally {
    liveRecordings.delete(cleanup);
    await cleanup();
  }
}

// ---------------------------------------------------------------------------
// Command
// ---------------------------------------------------------------------------

/**
 * explain record <dir> --flow <file> --clip <name> [--url <base>] [--width 1440] [--height 900] [--dpr 2]. Returns the exit code.
 * explain record <dir> [--clip <id>] with a demo.json in <dir> and no --flow records the demo's criteria (cli/demo.ts).
 */
export async function recordCommand(positional: string[], flags: Record<string, string | true>): Promise<number> {
  try {
    const text = (name: string) => {
      const v = flags[name];
      if (v === undefined) { return undefined; }
      if (typeof v !== 'string') { throw new RecordUsageError(`--${name} needs a value`); }
      return v;
    };
    const num = (name: string) => {
      const v = text(name);
      if (v === undefined) { return undefined; }
      if (!/^\d+(?:\.\d+)?$/.test(v) || Number(v) <= 0) { throw new RecordUsageError(`--${name} must be a positive number`); }
      return Number(v);
    };
    const dir = positional[0];
    const flowFile = text('flow');
    const clip = text('clip');
    if (!dir) { throw new RecordUsageError('record needs the explainer folder'); }
    // No --flow and a demo.json in the folder: record every criterion's flow (or only --clip <id>), one JSON line per clip.
    if (!flowFile && existsSync(join(dir, 'demo.json'))) {
      if (flags.url !== undefined) { throw new RecordUsageError('--url has no effect in demo mode: set "url" in demo.json instead'); }
      const { loadDemo, recordDemo } = await import('./demo.ts');
      // One line per clip as it lands, so a run where a later criterion fails still reports the ones that recorded.
      await recordDemo(resolve(dir), loadDemo(resolve(dir)), { only: clip, onResult: r => console.log(JSON.stringify(r)) });
      return 0;
    }
    if (!flowFile) { throw new RecordUsageError('record needs --flow <file>'); }
    if (!clip) { throw new RecordUsageError('record needs --clip <name>'); }
    const flowPath = resolve(flowFile);
    const result = await recordClip({
      dir: resolve(dir),
      clip,
      flow: loadFlow(flowPath),
      flowDir: dirname(flowPath),
      url: text('url'),
      width: num('width'),
      height: num('height'),
      dpr: num('dpr'),
    });
    console.log(JSON.stringify(result));
    return 0;
  }
  catch (e) {
    const message = e instanceof Error ? e.message : String(e);
    if (e instanceof RecordUsageError) {
      console.error(`explain: ${message}\nRun with --help for usage.`);
      return 2;
    }
    console.error(`explain: ${message}`);
    return 1;
  }
}
