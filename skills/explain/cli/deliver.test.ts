import type { DeliveryState, Receipt } from './deliver.ts';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, utimesSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, describe, expect, spyOn, test } from 'bun:test';
import { ciLimit } from '../engine/ci-limit.ts';
import { CdpClient } from './cdp.ts';
import { findChrome, isHeadlessShell, launchChrome } from './chrome.ts';
import { applyReceipt, ARTIFACT_MAX_BYTES, bitrateFor, budgetBytes, chooseRendition, deliverCommand, deliverDemo, deliveryBlock, deliveryPage, mp4Problems, nextSteps, parseReceipt, receiptCommand, receiptIsCurrent, replaceBlock, toDeliveryState, totalState } from './deliver.ts';

const temps: string[] = [];
const temp = () => {
  const d = mkdtempSync(join(tmpdir(), 'explain-deliver-'));
  temps.push(d);
  return d;
};
afterAll(() => { for (const d of temps) { rmSync(d, { recursive: true, force: true }); } });

const SHA = 'a'.repeat(40);
const state = (over: Partial<DeliveryState> = {}): DeliveryState => ({
  ok: true,
  problems: [],
  title: 'Cursa: acceso y matrícula',
  lang: 'es',
  commit: { repo: 'owner/name', sha: SHA },
  preview: 'https://preview-1.example.app',
  recordedAt: { from: '2026-11-30T10:02:11Z', to: '2026-11-30T10:04:40Z' },
  criteria: [
    { id: 'ac1', text: 'Una persona inicia sesión | con su clave', state: 'Cumple', minute: '00:01', t: 0.5 },
    { id: 'ac2', text: 'La matrícula queda activa', state: 'Cumple', minute: '00:02', t: 2.1 },
  ],
  warnings: ['http 404 /favicon.ico (ac1)'],
  gate: { passed: true, rounds: 2, open: ['minor: polish (3 s)'] },
  ...over,
});
const passed = { passed: true, rounds: 2, open: ['minor: polish'] };

/** A receipt as deliver writes it. */
const receipt = (over: Partial<Receipt> = {}): Receipt => ({
  kind: 'explain-release-demo',
  version: 1,
  lang: 'es',
  title: 'Cursa',
  url: null,
  destination: 'local',
  shared: false,
  visibility: null,
  commit: { repo: 'owner/name', sha: SHA },
  preview: 'https://preview-1.example.app',
  recordedAt: null,
  deliveredAt: null,
  video: { file: 'delivery/video.mp4', bytes: 1000, sha256: 'ab', seconds: 4, height: 1080, compressor: 'ffmpeg' },
  criteria: state().criteria,
  state: 'Cumple',
  gate: passed,
  warnings: [],
  ...over,
});

const thrown = (fn: () => unknown): string => {
  try { fn(); return ''; }
  catch (e) { return `${(e as Error).constructor.name}: ${(e as Error).message}`; }
};

describe('rules', () => {
  test('the total state: met only when every criterion is met and the gate passed', () => {
    const [a, b] = state().criteria;
    expect(totalState([a, b], passed)).toBe('Cumple');
    expect(totalState([a, { ...b, state: 'Revisar' }], passed)).toBe('Revisar');
    expect(totalState([a, b], { ...passed, passed: false })).toBe('No aprobado por la puerta');
    expect(totalState([a, { ...b, state: 'Revisar' }], { ...passed, passed: false })).toBe('No aprobado por la puerta');
    expect(totalState([], passed)).toBe('Revisar');
  });

  test('a receipt is current only for the commit it shows', () => {
    expect(receiptIsCurrent(receipt(), SHA)).toBe(true);
    expect(receiptIsCurrent(receipt(), SHA.toUpperCase())).toBe(true);
    expect(receiptIsCurrent(receipt(), 'b'.repeat(40))).toBe(false);
    expect(receiptIsCurrent(receipt({ commit: null }), SHA)).toBe(false);
  });

  test('budget per destination: artifact 14 MB, the others unlimited, --max-mb overrides', () => {
    expect(budgetBytes('artifact')).toBe(ARTIFACT_MAX_BYTES);
    expect(ARTIFACT_MAX_BYTES).toBe(14 * 1024 * 1024);
    for (const to of ['loom', 'slack', 'local', 'other'] as const) { expect(budgetBytes(to)).toBe(Number.POSITIVE_INFINITY); }
    expect(budgetBytes('loom', 5)).toBe(5 * 1024 * 1024);
  });

  test('rendition: 1080p when it fits, else 720p, else 720p with a warning that recommends Loom', async () => {
    const MB = 1024 * 1024;
    const calls: number[] = [];
    const sizes = (s1080: number, s720: number) => async (h: 1080 | 720) => { calls.push(h); return h === 1080 ? s1080 : s720; };
    expect(await chooseRendition(14 * MB, sizes(3 * MB, 1 * MB))).toEqual({ height: 1080, bytes: 3 * MB, warning: null });
    expect(calls).toEqual([1080]);
    calls.length = 0;
    expect(await chooseRendition(14 * MB, sizes(20 * MB, 9 * MB))).toEqual({ height: 720, bytes: 9 * MB, warning: null });
    expect(calls).toEqual([1080, 720]);
    const over = await chooseRendition(14 * MB, sizes(40 * MB, 22 * MB));
    expect(over.height).toBe(720);
    expect(over.warning).toContain('Loom');
    expect(over.warning).toContain('22.0 MB');
  });

  test('the fallback bitrate fits the budget and stays above a floor', () => {
    const budget = 14 * 1024 * 1024;
    const rate = bitrateFor(budget, 60);
    expect((rate + 160e3) * 60 / 8).toBeLessThan(budget);
    expect(rate).toBeGreaterThan(1.5e6);
    expect(bitrateFor(budget, 100_000)).toBe(200e3);
    expect(bitrateFor(Number.POSITIVE_INFINITY, 60)).toBe(5e6);
  });

  test('next steps per destination', () => {
    const joined = (to: Parameters<typeof nextSteps>[0]) => nextSteps(to, '/x/dir', 3_000_000, 50e6).join('\n');
    const artifact = joined('artifact');
    expect(artifact).toContain('/x/dir/delivery/index.html');
    expect(artifact).toContain('video.mp4');
    expect(artifact).toContain('Share');
    expect(artifact).toContain('--shared');
    // The Artifact tool reads only the working directory or the scratchpad (found publishing the first real delivery).
    expect(artifact).toContain('scratchpad');
    const loom = joined('loom');
    expect(loom.indexOf('visibility')).toBeLessThan(loom.indexOf('createLoomObjectUpload'));
    expect(loom).toContain('curl');
    expect(loom).toContain('publishLoomObject');
    const slack = joined('slack');
    expect(slack).toContain('link only');
    expect(slack).not.toContain('createLoomObjectUpload');
    expect(joined('local')).toContain('Nothing is deleted');
    expect(joined('other')).toContain('URL');
  });
});

describe('the deliverability check of demo.ts', () => {
  test('a Deliverable maps to the receipt vocabulary: review rows are Revisar, a null repo is left out, a missing round is 1 when the gate is present', () => {
    const mapped = toDeliveryState({
      ok: true,
      problems: [],
      warnings: ['w'],
      title: 'T',
      lang: 'en',
      commit: { repo: null, sha: SHA },
      preview: 'https://p.test/',
      recordedAt: null,
      handScene: false,
      criteria: [
        { id: 'ac1', text: 'one', state: 'Meets', review: false, minute: '00:05', t: 5.2, storage: null },
        { id: 'ac2', text: 'two', state: 'Review', review: true, minute: null, t: null, storage: 'saved.json' },
      ],
      state: 'Review',
      gate: { present: true, missing: [], passed: true, rounds: null, open: [] },
    } as never);
    expect(mapped.commit).toEqual({ sha: SHA });
    expect(mapped.criteria.map(c => c.state)).toEqual(['Cumple', 'Revisar']);
    expect(mapped.gate).toEqual({ passed: true, rounds: 1, open: [] });
    expect(totalState(mapped.criteria, mapped.gate)).toBe('Revisar');
  });
});

describe('delivery.md and the page', () => {
  test('the block: markers with the sha, state, commit, a row per criterion, a pipe in the text kept out of the table', () => {
    const md = deliveryBlock(receipt({ url: 'https://claude.ai/artifact/x', destination: 'artifact', shared: true, deliveredAt: '2026-11-30T10:30:00Z' }));
    expect(md.startsWith(`<!-- explain:release-demo v1 sha=${SHA} -->`)).toBe(true);
    expect(md).toContain('<!-- /explain:release-demo -->');
    expect(md).toContain('https://claude.ai/artifact/x');
    expect(md).toContain('estado: Cumple');
    expect(md).toContain('commit aaaaaaa');
    expect(md).toContain('2026-11-30');
    expect(md).toContain('| ac1 Una persona inicia sesión / con su clave | 00:01 | Cumple |');
    expect(md).not.toContain('Aún no está compartido');
    const unshared = deliveryBlock(receipt({ url: 'https://claude.ai/artifact/x', destination: 'artifact', shared: false }));
    expect(unshared).toContain('Aún no está compartido');
  });

  test('without a commit the block says it is no evidence for a PR; English follows demo.json lang', () => {
    expect(deliveryBlock(receipt({ commit: null }))).toContain('sha=none');
    expect(deliveryBlock(receipt({ commit: null }))).toContain('sin commit: no sirve como evidencia de un PR');
    const en = deliveryBlock(receipt({ lang: 'en', state: 'Revisar' }));
    expect(en).toContain('state: Review');
    expect(en).toContain('| Criterion | Minute | State |');
  });

  test('replaceBlock replaces the marked block instead of piling up, and is idempotent', () => {
    const one = deliveryBlock(receipt());
    const two = deliveryBlock(receipt({ commit: { sha: 'b'.repeat(40) }, url: 'https://loom.com/share/1', destination: 'loom' }));
    const body = 'Fixes #12.\n\nSome text.';
    const first = replaceBlock(body, one);
    expect(first.startsWith('<!-- explain:release-demo v1 sha=a')).toBe(true);
    expect(first.endsWith(body)).toBe(true);
    expect(replaceBlock(first, one)).toBe(first);
    const second = replaceBlock(first, two);
    expect(second.match(/<!-- explain:release-demo v1/g)).toHaveLength(1);
    expect(second).toContain('loom.com/share/1');
    expect(second).not.toContain('sha=aaaa');
    expect(second.endsWith(body)).toBe(true);
    expect(replaceBlock(second, two)).toBe(second);
  });

  test('the page is self-contained: a video beside it, one chapter link per proven criterion, the literal text and the state', () => {
    const html = deliveryPage(receipt({ criteria: [...state().criteria, { id: 'ac3', text: 'Cortado <b>', state: 'Revisar', minute: null, t: null }], state: 'Revisar' }));
    expect(html).toContain('<video id="v" controls preload="metadata" src="video.mp4">');
    expect(html).toContain('data-t="0.5"');
    expect(html).toContain('data-t="2.1"');
    expect(html.match(/data-t=/g)).toHaveLength(2);
    expect(html).toContain('Cortado &lt;b&gt;');
    expect(html).toContain('<main lang="es">');
    // An artifact page is a fragment: the host adds the document skeleton. Colors follow the viewer's theme.
    expect(html).not.toMatch(/<!doctype|<html|<head>|<body/i);
    expect(html).toContain(':root[data-theme="dark"]');
    expect(html).toContain('max(16px,env(safe-area-inset-left,0px))');
    expect(html).toContain('<meta name="claude:viewport-fit-sides" content="cover">');
    expect(html).not.toMatch(/<link |src="http|<script src/);
    expect(deliveryPage(receipt({ lang: 'en' }))).toContain('<h2>Chapters</h2>');
  });
});

describe('receipt', () => {
  const draft = (over: Partial<Receipt> = {}) => {
    const dir = temp();
    writeFileSync(join(dir, 'delivery.json'), JSON.stringify(receipt(over)));
    return dir;
  };

  test('the schema: a receipt parses, and a wrong kind, version, destination or shape is named', () => {
    expect(parseReceipt(JSON.stringify(receipt())).kind).toBe('explain-release-demo');
    const bad = (o: Record<string, unknown>) => thrown(() => parseReceipt(JSON.stringify({ ...receipt(), ...o })));
    expect(bad({ kind: 'x' })).toContain('kind');
    expect(bad({ version: 2 })).toContain('version 2');
    expect(bad({ destination: 'ftp' })).toContain('destination');
    expect(bad({ shared: 'yes' })).toContain('malformed');
    expect(bad({ criteria: null })).toContain('malformed');
  });

  test('applyReceipt fills url, destination, shared, visibility and the time, and rewrites delivery.md without piling up', () => {
    const dir = draft();
    const now = () => new Date('2026-11-30T10:30:00Z');
    const r = applyReceipt(dir, { to: 'artifact', url: 'https://claude.ai/artifact/x', shared: true, now });
    expect(r).toMatchObject({ url: 'https://claude.ai/artifact/x', destination: 'artifact', shared: true, deliveredAt: '2026-11-30T10:30:00.000Z' });
    const json = JSON.parse(readFileSync(join(dir, 'delivery.json'), 'utf8')) as Receipt;
    expect(json.url).toBe('https://claude.ai/artifact/x');
    const md1 = readFileSync(join(dir, 'delivery.md'), 'utf8');
    expect(md1).toContain('https://claude.ai/artifact/x');
    applyReceipt(dir, { to: 'artifact', url: 'https://claude.ai/artifact/x', shared: true, now });
    expect(readFileSync(join(dir, 'delivery.md'), 'utf8')).toBe(md1);
    const loom = applyReceipt(dir, { to: 'loom', url: 'https://loom.com/share/1', visibility: 'only the team', now });
    expect(loom).toMatchObject({ destination: 'loom', shared: false, visibility: 'only the team' });
    expect(readFileSync(join(dir, 'delivery.md'), 'utf8')).not.toContain('claude.ai');
    expect(existsSync(join(dir, 'delivery', 'index.html'))).toBe(true);
  });

  test('a url for a local delivery, no url for the others, a bad url and a missing receipt are refused', () => {
    const dir = draft();
    expect(thrown(() => applyReceipt(dir, { to: 'local', url: 'https://x.test/a' }))).toContain('DeliverUsageError: a local delivery has no URL');
    expect(thrown(() => applyReceipt(dir, { to: 'loom' }))).toContain('needs --url for loom');
    expect(thrown(() => applyReceipt(dir, { to: 'loom', url: 'javascript:alert(1)' }))).toContain('http(s)');
    expect(thrown(() => applyReceipt(dir, { to: 'ftp' as never, url: 'https://x.test' }))).toContain('--to must be one of');
    expect(thrown(() => applyReceipt(temp(), { to: 'local' }))).toContain('no delivery.json');
    expect((JSON.parse(readFileSync(join(dir, 'delivery.json'), 'utf8')) as Receipt).url).toBeNull();
  });

  test('receiptCommand: flags, exit codes and the printed path', async () => {
    const dir = draft();
    const out = spyOn(console, 'log').mockImplementation(() => {});
    const err = spyOn(console, 'error').mockImplementation(() => {});
    try {
      expect(await receiptCommand([dir], { to: 'artifact', url: 'https://claude.ai/artifact/x', shared: true, visibility: 'team' })).toBe(0);
      expect(out).toHaveBeenLastCalledWith(join(dir, 'delivery.json'));
      const json = JSON.parse(readFileSync(join(dir, 'delivery.json'), 'utf8')) as Receipt;
      expect(json).toMatchObject({ shared: true, destination: 'artifact', visibility: 'team' });
      expect(await receiptCommand([dir], { to: 'loom', url: 'https://loom.com/share/1' })).toBe(0);
      expect((JSON.parse(readFileSync(join(dir, 'delivery.json'), 'utf8')) as Receipt).shared).toBe(false);
      expect(await receiptCommand([dir], { to: 'local', url: 'https://x.test' })).toBe(2);
      expect(await receiptCommand([dir], { url: 'https://x.test' })).toBe(2);
      expect(await receiptCommand([], { to: 'local' })).toBe(2);
      expect(await receiptCommand([temp()], { to: 'local' })).toBe(1);
    }
    finally { out.mockRestore(); err.mockRestore(); }
  });
});

// A tiny explainer folder: a one-scene scene.js and an exported-looking MP4 newer than it.
const ffmpeg = Bun.which('ffmpeg');
const chrome = findChrome();
const fullChrome = chrome !== null && !isHeadlessShell(chrome);
const SCENE = 'export default ({ scene }) => ({ title: \'Entrega\', lang: \'es\', scenes: [scene({ name: \'a\', dur: 3, build(s) { s.heading({ text: \'Hola\' }); } })] });\n';

async function folder(real: boolean): Promise<{ dir: string, mp4: string }> {
  const dir = temp();
  writeFileSync(join(dir, 'scene.js'), SCENE);
  await Bun.sleep(30);
  const mp4 = join(dir, 'entrega.mp4');
  if (real && ffmpeg) {
    const p = Bun.spawn([ffmpeg, '-v', 'error', '-y', '-f', 'lavfi', '-i', 'testsrc=size=1920x1080:rate=30:duration=4', '-f', 'lavfi', '-i', 'sine=frequency=440:duration=4', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-shortest', mp4], { stdout: 'ignore', stderr: 'pipe' });
    expect(await p.exited).toBe(0);
  }
  else { writeFileSync(mp4, 'not a real video'); }
  return { dir, mp4 };
}

describe('deliver checks', () => {
  test('a folder that is not deliverable stops before any file is written, naming what to run', async () => {
    const { dir, mp4 } = await folder(false);
    let message = '';
    try { await deliverDemo(dir, { mp4, inspect: async () => state({ ok: false, problems: ['ac2: the clip is stale; run: explain record <dir> --clip ac2'] }) }); }
    catch (e) { message = (e as Error).message; }
    expect(message).toContain('not deliverable');
    expect(message).toContain('run: explain record');
    expect(existsSync(join(dir, 'delivery'))).toBe(false);
  });

  test('the MP4 must exist and be newer than scene.js and every clip', async () => {
    const { dir, mp4 } = await folder(false);
    expect(mp4Problems(dir, mp4)).toEqual([]);
    expect(mp4Problems(dir, join(dir, 'nope.mp4'))[0]).toContain('run: explain export');
    mkdirSync(join(dir, 'footage', 'ac1'), { recursive: true });
    const clip = join(dir, 'footage', 'ac1', 'clip.json');
    writeFileSync(clip, '{}');
    const later = new Date(statSync(mp4).mtimeMs + 5000);
    utimesSync(clip, later, later);
    expect(mp4Problems(dir, mp4)[0]).toContain('footage/ac1/clip.json');
    utimesSync(join(dir, 'scene.js'), later, later);
    expect(mp4Problems(dir, mp4)[0]).toContain('scene.js');
    let message = '';
    try { await deliverDemo(dir, { mp4, inspect: async () => state() }); }
    catch (e) { message = (e as Error).message; }
    expect(message).toContain('older than');
    expect(existsSync(join(dir, 'delivery', 'video.mp4'))).toBe(false);
  });

  test('the command: exit 2 for a bad destination, no folder or a bad --max-mb', async () => {
    const { dir } = await folder(false);
    const err = spyOn(console, 'error').mockImplementation(() => {});
    try {
      expect(await deliverCommand([dir], { to: 'ftp' })).toBe(2);
      expect(await deliverCommand([], {})).toBe(2);
      expect(await deliverCommand([dir], { 'max-mb': '-3' })).toBe(2);
    }
    finally { err.mockRestore(); }
  });
});

const maybeFfmpeg = ffmpeg ? test : test.skip;
const maybePage = ffmpeg && fullChrome ? test : test.skip;

describe('deliver with ffmpeg', () => {
  maybeFfmpeg('writes video, page, receipt and block; the receipt is a draft (url null, local, not shared)', async () => {
    const { dir, mp4 } = await folder(true);
    const r = await deliverDemo(dir, { mp4, to: 'artifact', inspect: async () => state(), ffmpeg: ffmpeg! });
    expect(r.dir).toBe(join(dir, 'delivery'));
    for (const f of ['video.mp4', 'index.html']) { expect(existsSync(join(dir, 'delivery', f))).toBe(true); }
    const json = JSON.parse(readFileSync(join(dir, 'delivery.json'), 'utf8')) as Receipt;
    expect(json).toMatchObject({ kind: 'explain-release-demo', version: 1, url: null, destination: 'local', shared: false, deliveredAt: null, state: 'Cumple' });
    expect(json.video).toMatchObject({ file: 'delivery/video.mp4', height: 1080, compressor: 'ffmpeg' });
    expect(json.video.bytes).toBe(statSync(join(dir, 'delivery', 'video.mp4')).size);
    expect(json.video.sha256).toMatch(/^[0-9a-f]{64}$/);
    expect(json.video.seconds).toBeGreaterThan(3.5);
    expect(json.gate).toEqual({ passed: true, rounds: 2, open: ['minor: polish (3 s)'] });
    expect(json.warnings).toContain('http 404 /favicon.ico (ac1)');
    expect(readFileSync(join(dir, 'delivery.md'), 'utf8')).toContain(`sha=${SHA}`);
    expect(r.steps.join('\n')).toContain('Share');
  }, ciLimit(60_000, 3));

  maybeFfmpeg('without gate verdicts the total is not approved; without a commit the receipt warns; a tiny budget falls to 720p with a Loom warning', async () => {
    const { dir, mp4 } = await folder(true);
    const r = await deliverDemo(dir, { mp4, to: 'artifact', maxMb: 0.001, inspect: async () => state({ commit: null, gate: { passed: false, rounds: 0, open: ['no verdicts'] } }), ffmpeg: ffmpeg! });
    expect(r.receipt.state).toBe('No aprobado por la puerta');
    expect(r.receipt.gate.passed).toBe(false);
    expect(r.receipt.commit).toBeNull();
    expect(r.receipt.video.height).toBe(720);
    expect(r.receipt.warnings.join('\n')).toContain('Loom');
    expect(r.receipt.warnings.join('\n')).toContain('no commit');
  }, ciLimit(60_000, 3));

  maybePage('the delivery page loads in Chrome: the video has a duration and a chapter link sets currentTime', async () => {
    const { dir, mp4 } = await folder(true);
    const criteria = [{ id: 'ac1', text: 'Primero', state: 'Cumple' as const, minute: '00:00', t: 0.5 }, { id: 'ac2', text: 'Segundo', state: 'Cumple' as const, minute: '00:02', t: 2.5 }];
    await deliverDemo(dir, { mp4, to: 'local', inspect: async () => state({ criteria }), ffmpeg: ffmpeg! });
    const handle = launchChrome('about:blank', undefined, { args: ['--remote-debugging-port=0', '--mute-audio', '--autoplay-policy=no-user-gesture-required'] });
    let cdp: CdpClient | undefined;
    try {
      const portFile = join(handle.profile!, 'DevToolsActivePort');
      for (let i = 0; i < 200 && !existsSync(portFile); i++) { await Bun.sleep(50); }
      const port = Number(readFileSync(portFile, 'utf8').split('\n')[0]);
      let ws = '';
      for (let i = 0; i < 100 && !ws; i++) {
        try { ws = ((await (await fetch(`http://127.0.0.1:${port}/json/list`)).json()) as Array<{ type: string, webSocketDebuggerUrl?: string }>).find(t => t.type === 'page')?.webSocketDebuggerUrl ?? ''; }
        catch {}
        if (!ws) { await Bun.sleep(50); }
      }
      cdp = await CdpClient.connect(ws);
      const evalPage = async (expression: string) => (await cdp!.send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true })).result?.value as unknown;
      await cdp.send('Page.navigate', { url: `file://${join(dir, 'delivery', 'index.html')}` });
      let duration = 0;
      for (let i = 0; i < 100 && !(duration > 0); i++) {
        await Bun.sleep(100);
        duration = Number(await evalPage('document.getElementById("v") && document.getElementById("v").duration')) || 0;
      }
      expect(duration).toBeGreaterThan(3.5);
      expect(await evalPage('document.getElementById("v").currentTime')).toBe(0);
      await evalPage('document.querySelectorAll("a[data-t]")[1].click(); 1');
      await Bun.sleep(300);
      const at = Number(await evalPage('document.getElementById("v").currentTime'));
      expect(at).toBeGreaterThanOrEqual(2.5);
      expect(at).toBeLessThan(3.9);
      expect(await evalPage('document.querySelectorAll("a[data-t]").length')).toBe(2);
    }
    finally {
      cdp?.close();
      await handle.kill();
    }
  }, ciLimit(60_000, 3));
});

describe('deliver without ffmpeg (WebCodecs re-export)', () => {
  const maybe = fullChrome ? test : test.skip;
  maybe('EXPLAIN_NO_FFMPEG=1 re-renders the page at the budget bitrate; the receipt says webcodecs', async () => {
    const { dir, mp4 } = await folder(false);
    const saved = process.env.EXPLAIN_NO_FFMPEG;
    process.env.EXPLAIN_NO_FFMPEG = '1';
    const err = spyOn(console, 'error').mockImplementation(() => {});
    try {
      const r = await deliverDemo(dir, { mp4, to: 'artifact', maxMb: 1, inspect: async () => state() });
      expect(r.receipt.video.compressor).toBe('webcodecs');
      expect(r.receipt.video.height).toBe(1080);
      expect(r.receipt.video.bytes).toBeGreaterThan(1000);
      expect(r.receipt.video.bytes).toBeLessThanOrEqual(1024 * 1024);
      expect(r.receipt.video.seconds).toBeGreaterThan(2.5);
      expect(statSync(join(dir, 'delivery', 'video.mp4')).size).toBe(r.receipt.video.bytes);
      expect(r.receipt.warnings.join('\n')).not.toContain('over the');
    }
    finally {
      err.mockRestore();
      if (saved === undefined) { delete process.env.EXPLAIN_NO_FFMPEG; }
      else { process.env.EXPLAIN_NO_FFMPEG = saved; }
    }
  }, ciLimit(120_000, 3));
});
