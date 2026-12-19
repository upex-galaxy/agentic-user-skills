import type { PortlessRunner, PortlessRunOutput, Probe } from './portless.ts';
import { describe, expect, it } from 'bun:test';
import { deckRouteName, registerDeckRoute, releaseDeckRoute } from './portless.ts';

/** A scripted runner: matched by the joined command line; every call recorded. */
function fakeRunner(script: Array<[RegExp, PortlessRunOutput]>): PortlessRunner & { calls: string[] } {
  const calls: string[] = [];
  const run: PortlessRunner = async (cmd) => {
    const line = cmd.join(' ');
    calls.push(line);
    const hit = script.find(([pattern]) => pattern.test(line));
    return hit ? hit[1] : { code: null, stdout: '', stderr: '' };
  };
  return Object.assign(run, { calls });
}

/** A probe that answers from a queue, one entry per call. */
function fakeProbe(answers: Array<{ status: number, body: string } | null>): Probe & { urls: string[] } {
  const urls: string[] = [];
  const probe: Probe = async (url) => {
    urls.push(url);
    return answers.shift() ?? null;
  };
  return Object.assign(probe, { urls });
}

const ok = (stdout = ''): PortlessRunOutput => ({ code: 0, stdout, stderr: '' });
const GET_HTTP: [RegExp, PortlessRunOutput] = [/ get mkd-audit --no-worktree$/, ok('http://mkd-audit.localhost:1355\n')];
const PROXY_404 = { status: 404, body: '{"error":"not_found"}' };
const DECK_PAGE = { status: 200, body: '<!DOCTYPE html><html><body>deck</body></html>' };

describe('deckRouteName', () => {
  it('prefixes mkd- and keeps a plain name', () => {
    expect(deckRouteName('audit')).toBe('mkd-audit');
  });

  it('lowercases and turns every other run of characters into one hyphen', () => {
    expect(deckRouteName('Sprint_Plan v2!!')).toBe('mkd-sprint-plan-v2');
  });

  it('stays a valid DNS label (63 chars max) and never ends in a hyphen', () => {
    const name = deckRouteName(`${'a'.repeat(58)}-b${'c'.repeat(40)}`);
    expect(name.length).toBeLessThanOrEqual(63);
    expect(name.endsWith('-')).toBe(false);
  });

  it('falls back to mkd-deck when nothing usable is left', () => {
    expect(deckRouteName('***')).toBe('mkd-deck');
  });
});

describe('registerDeckRoute', () => {
  it('falls back when portless is not installed, spawning nothing', async () => {
    const run = fakeRunner([]);
    const result = await registerDeckRoute({ deckName: 'audit', port: 4800, bin: null, run, probe: fakeProbe([]) });
    expect(result).toEqual({ ok: false, reason: 'portless is not installed' });
    expect(run.calls).toHaveLength(0);
  });

  it('refuses an HTTPS proxy and never registers a route', async () => {
    const run = fakeRunner([[/ get /, ok('https://mkd-audit.localhost\n')]]);
    const result = await registerDeckRoute({ deckName: 'audit', port: 4800, bin: '/bin/portless', run, probe: fakeProbe([PROXY_404]) });
    expect(result.ok).toBe(false);
    expect(run.calls.some(line => line.includes(' alias '))).toBe(false);
  });

  it('never registers (so never auto-starts a proxy) when nothing answers', async () => {
    const run = fakeRunner([GET_HTTP]);
    const result = await registerDeckRoute({ deckName: 'audit', port: 4800, bin: '/bin/portless', run, probe: fakeProbe([null]) });
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.reason).toContain('not running');
    }
    expect(run.calls.some(line => line.includes(' alias '))).toBe(false);
  });

  it('registers the alias and returns the named URL when it serves the deck', async () => {
    const run = fakeRunner([GET_HTTP, [/ alias mkd-audit 4800$/, ok('Alias registered')]]);
    const probe = fakeProbe([PROXY_404, DECK_PAGE]);
    const result = await registerDeckRoute({ deckName: 'audit', port: 4800, bin: '/bin/portless', run, probe });
    expect(result).toEqual({ ok: true, name: 'mkd-audit', url: 'http://mkd-audit.localhost:1355/' });
    expect(probe.urls).toEqual(['http://mkd-audit.localhost:1355/', 'http://mkd-audit.localhost:1355/']);
  });

  it('removes the route again when the name does not serve the deck', async () => {
    const run = fakeRunner([GET_HTTP, [/ alias mkd-audit 4800$/, ok()], [/ alias --remove mkd-audit$/, ok()]]);
    const result = await registerDeckRoute({ deckName: 'audit', port: 4800, bin: '/bin/portless', run, probe: fakeProbe([PROXY_404, { status: 502, body: '{}' }]) });
    expect(result.ok).toBe(false);
    expect(run.calls.at(-1)).toBe('/bin/portless alias --remove mkd-audit');
  });

  it('reports the first stderr line when alias fails', async () => {
    const run = fakeRunner([GET_HTTP, [/ alias /, { code: 1, stdout: '', stderr: 'route owned by a running app\nmore' }]]);
    const result = await registerDeckRoute({ deckName: 'audit', port: 4800, bin: '/bin/portless', run, probe: fakeProbe([PROXY_404]) });
    expect(result).toEqual({ ok: false, reason: '`portless alias mkd-audit 4800` failed: route owned by a running app' });
  });
});

describe('releaseDeckRoute', () => {
  it('runs alias --remove and reports success', async () => {
    const run = fakeRunner([[/ alias --remove mkd-audit$/, ok()]]);
    expect(await releaseDeckRoute({ name: 'mkd-audit', bin: '/bin/portless', run })).toBe(true);
  });

  it('reports failure without throwing', async () => {
    const run = fakeRunner([]);
    expect(await releaseDeckRoute({ name: 'mkd-audit', bin: '/bin/portless', run })).toBe(false);
  });
});
