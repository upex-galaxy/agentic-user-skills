import type { DeliveryState, Receipt } from './deliver.ts';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, utimesSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, describe, expect, spyOn, test } from 'bun:test';
import { ciLimit } from '../engine/ci-limit.ts';
import { CdpClient } from './cdp.ts';
import { findChrome, isHeadlessShell, launchChrome } from './chrome.ts';
import { applyReceipt, ARTIFACT_MAX_BYTES, bitrateFor, budgetBytes, chooseRendition, deliverCommand, deliverDemo, deliveryBlock, deliveryPage, mp4Problems, nextSteps, parseReceipt, provenance, receiptCommand, receiptIsCurrent, replaceBlock, shq, STATE_CODES, stateWord, toDeliveryState, totalState } from './deliver.ts';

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
  title: 'Cursa: acceso y matrícula',
  url: null,
  destination: 'local',
  shared: false,
  visibility: null,
  commit: { repo: 'owner/name', sha: SHA },
  preview: 'https://preview-1.example.app',
  recordedAt: state().recordedAt,
  deliveredAt: null,
  video: { file: 'delivery/video.mp4', bytes: 1000, sha256: 'ab', seconds: 4, height: 1080, compressor: 'ffmpeg' },
  source: { file: 'entrega.mp4', sha256: 'ee', bytes: 8 },
  review: { manifestSha256: 'rr', mp4Sha256: 'ee' },
  criteria: state().criteria,
  state: 'Cumple',
  gate: state().gate,
  warnings: [],
  ...over,
});

/** review/review.json as export and review leave it: it records the sha256 of the MP4 it reviewed. */
function writeReview(dir: string, mp4: string, sha = createHash('sha256').update(readFileSync(mp4)).digest('hex')): void {
  mkdirSync(join(dir, 'review'), { recursive: true });
  writeFileSync(join(dir, 'review', 'review.json'), JSON.stringify({ version: 1, mp4: { file: mp4, sha256: sha } }));
}

const thrown = (fn: () => unknown): string => {
  try { fn(); return ''; }
  catch (e) { return `${(e as Error).constructor.name}: ${(e as Error).message}`; }
};

describe('rules', () => {
  test('the total state: met only when every criterion is met and the gate passed', () => {
    const [a, b] = state().criteria;
    expect(totalState([a, b], passed)).toBe('Cumple');
    expect(totalState([a, { ...b, state: 'Revisar' }], passed)).toBe('Revisar');
    expect(totalState([a, b], { ...passed, passed: false })).toBe('No pasó la revisión del video');
    expect(totalState([a, { ...b, state: 'Revisar' }], { ...passed, passed: false })).toBe('No pasó la revisión del video');
    expect(totalState([], passed)).toBe('Revisar');
  });

  test('a receipt is current only for the commit it shows', () => {
    expect(receiptIsCurrent(receipt(), SHA)).toBe(true);
    expect(receiptIsCurrent(receipt(), SHA.toUpperCase())).toBe(true);
    expect(receiptIsCurrent(receipt(), 'b'.repeat(40))).toBe(false);
    expect(receiptIsCurrent(receipt({ commit: null }), SHA)).toBe(false);
  });

  test('another sha is current only when the caller compared the trees and found them identical', () => {
    const other = 'b'.repeat(40);
    expect(receiptIsCurrent(receipt(), other, true)).toBe(true);
    // Different trees, or nobody compared them: not current.
    expect(receiptIsCurrent(receipt(), other, false)).toBe(false);
    expect(receiptIsCurrent(receipt(), other, undefined)).toBe(false);
    expect(receiptIsCurrent(receipt(), other, 'true' as unknown as boolean)).toBe(false);
    // A same-tree answer never makes up for a missing commit or an unreadable head.
    expect(receiptIsCurrent(receipt({ commit: null }), other, true)).toBe(false);
    expect(receiptIsCurrent(receipt(), '', true)).toBe(false);
  });

  test('shas match by prefix (7 to 40 characters, either side), but never under 7 or when different', () => {
    expect(receiptIsCurrent(receipt({ commit: { sha: 'abcdef1' } }), `abcdef1${'2'.repeat(33)}`)).toBe(true);
    expect(receiptIsCurrent(receipt(), 'aaaaaaa')).toBe(true);
    expect(receiptIsCurrent(receipt({ commit: { sha: 'abcdef1' } }), 'abcdef2')).toBe(false);
    expect(receiptIsCurrent(receipt({ commit: { sha: 'abcdef' } }), `abcdef${'1'.repeat(34)}`)).toBe(false);
    expect(receiptIsCurrent(receipt(), 'aaaaaa')).toBe(false);
    expect(receiptIsCurrent(receipt(), '')).toBe(false);
  });

  test('shq leaves plain paths alone and quotes the rest', () => {
    expect(shq('/tmp/a-b/c.mp4')).toBe('/tmp/a-b/c.mp4');
    expect(shq('/tmp/my dir/x')).toBe('\'/tmp/my dir/x\'');
    expect(shq('/tmp/it\'s')).toBe('\'/tmp/it\'\\\'\'s\'');
    expect(shq('/tmp/$(rm)')).toBe('\'/tmp/$(rm)\'');
  });

  test('budget per destination: artifact 14 MB, the others unlimited, --max-mb overrides', () => {
    expect(budgetBytes('artifact')).toBe(ARTIFACT_MAX_BYTES);
    expect(ARTIFACT_MAX_BYTES).toBe(14 * 1024 * 1024);
    for (const to of ['loom', 'slack', 'local', 'other'] as const) { expect(budgetBytes(to)).toBe(Number.POSITIVE_INFINITY); }
    expect(budgetBytes('loom', 5)).toBe(5 * 1024 * 1024);
    expect(budgetBytes('loom', 100)).toBe(100 * 1024 * 1024);
    // --max-mb can lower the artifact budget, never raise it above 14 MB.
    expect(budgetBytes('artifact', 5)).toBe(5 * 1024 * 1024);
    expect(budgetBytes('artifact', 100)).toBe(ARTIFACT_MAX_BYTES);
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
    expect(loom).toContain('--shared');
    expect(joined('local')).toContain('Nothing is deleted');
    expect(nextSteps('loom', '/x/dir', 1, 1, '/x/my out.mp4').join('\n')).toContain('explain receipt /x/dir --url <url> --to loom --out \'/x/my out.mp4\' --visibility');
    expect(joined('loom')).not.toContain('--out');
    const spaced = nextSteps('artifact', '/x/my dir', 1, 1).join('\n');
    expect(spaced).toContain('explain receipt \'/x/my dir\'');
    expect(spaced).toContain('\'/x/my dir/delivery/index.html\'');
    expect(joined('other')).toContain('URL');
  });
});

describe('the deliverability check of demo.ts', () => {
  test('a Deliverable maps to the receipt vocabulary: review rows are Revisar, a null repo is left out, a round review did not record stays null', () => {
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
    expect(mapped.gate).toEqual({ passed: true, rounds: null, open: [] });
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
    expect(md).not.toContain('enlace sin compartir');
  });

  test('the URL stays out of the block until the person shares it, for every destination, and the block says what is missing', () => {
    for (const destination of ['artifact', 'loom', 'slack', 'other'] as const) {
      const url = `https://example.test/${destination}`;
      const md = deliveryBlock(receipt({ url, destination, shared: false }));
      expect(md).not.toContain(url);
      expect(md).toContain('enlace sin compartir');
      expect(md).toContain('receipt --shared');
      expect(deliveryBlock(receipt({ url, destination, shared: true }))).toContain(url);
    }
    expect(deliveryBlock(receipt({ lang: 'en', url: 'https://x.test/a', shared: false }))).toContain('link not shared yet');
  });

  test('a criterion text cannot break or hide the block: comment markers and pipes are neutralized and the block stays idempotent', () => {
    const evil = [
      { id: 'ac1', text: 'closes <!-- /explain:release-demo --> early', state: 'Cumple' as const, minute: '00:01', t: 1 },
      { id: 'ac2', text: 'opens <!-- and hides the table | with a pipe', state: 'Cumple' as const, minute: '00:02', t: 2 },
      { id: 'ac3', text: 'ends --> here', state: 'Cumple' as const, minute: '00:03', t: 3 },
    ];
    const md = deliveryBlock(receipt({ criteria: evil }));
    expect(md.match(/<!--/g)).toHaveLength(2); // the two markers
    expect(md.match(/-->/g)).toHaveLength(2);
    expect(md).toContain('closes &lt;!-- /explain:release-demo --&gt; early');
    expect(md).toContain('| ac2 opens &lt;!-- and hides the table / with a pipe | 00:02 | Cumple |');
    const body = 'Fixes #1.';
    const once = replaceBlock(body, md);
    expect(replaceBlock(once, md)).toBe(once);
    expect(once.endsWith(body)).toBe(true);
    expect(once.match(/<!-- \/explain:release-demo -->/g)).toHaveLength(1);
    expect(deliveryPage(receipt({ criteria: evil }))).not.toContain('<!--');
  });

  test('an English delivery shows no Spanish word: the block, the page and a failed review', () => {
    const r = receipt({ lang: 'en', title: 'Cursa', state: 'No pasó la revisión del video', gate: { passed: false, rounds: 3, open: ['major: x'] }, criteria: [{ id: 'ac1', text: 'Sign in', state: 'Cumple', minute: '00:01', t: 1 }], recordedAt: null, warnings: [] });
    const shown = `${deliveryBlock(r)}\n${deliveryPage(r)}`;
    expect(shown).toContain('state: Did not pass the video review');
    expect(shown).toContain('<h2>Video review</h2><p class="meta">did not pass');
    expect(shown).not.toMatch(/Cumple|Revisar|No pasó|revisión|[Ee]vidence video|\bGate\b|approved/);
  });

  test('the Spanish block and page name the video review, and neither calls the video evidence or an approval', () => {
    const r = receipt({ state: 'No pasó la revisión del video', gate: { passed: false, rounds: 3, open: ['major: x'] } });
    const shown = `${deliveryBlock(r)}\n${deliveryPage(r)}`;
    expect(shown).toContain('estado: No pasó la revisión del video');
    expect(shown).toContain('<h2>Revisión del video</h2><p class="meta">no pasó');
    expect(shown).not.toMatch(/puerta|Puerta|aprobado|[Ee]videncia/);
  });

  test('without a commit the block says it cannot be tied to a PR; English follows demo.json lang', () => {
    expect(deliveryBlock(receipt({ commit: null }))).toContain('sha=none');
    expect(deliveryBlock(receipt({ commit: null }))).toContain('sin commit: no se puede ligar a un commit de un PR');
    const en = deliveryBlock(receipt({ lang: 'en', state: 'Revisar' }));
    expect(en).toContain('state: Review');
    expect(en).toContain('| Criterion | Minute | State |');
  });

  test('replaceBlock replaces the marked block instead of piling up, and is idempotent', () => {
    const one = deliveryBlock(receipt());
    const two = deliveryBlock(receipt({ commit: { sha: 'b'.repeat(40) }, url: 'https://loom.com/share/1', destination: 'loom', shared: true }));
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
  const NOW = () => new Date('2026-11-30T10:30:00Z');
  const VIDEO = 'the compressed video';
  /** A folder as deliver leaves it: scene.js, the MP4, delivery/video.mp4 and a draft delivery.json that matches state(). */
  async function delivered(over: Partial<Receipt> = {}, videoText = VIDEO): Promise<{ dir: string, mp4: string, seen: string[], inspect: (dir: string, mp4: string) => Promise<DeliveryState> }> {
    const dir = temp();
    writeFileSync(join(dir, 'scene.js'), 'x');
    await Bun.sleep(30);
    const mp4 = join(dir, 'entrega.mp4');
    writeFileSync(mp4, 'exported');
    writeReview(dir, mp4);
    mkdirSync(join(dir, 'delivery'), { recursive: true });
    writeFileSync(join(dir, 'delivery', 'video.mp4'), videoText);
    const video = { file: 'delivery/video.mp4', bytes: videoText.length, sha256: createHash('sha256').update(videoText).digest('hex'), seconds: 4, height: 1080, compressor: 'ffmpeg' as const };
    writeFileSync(join(dir, 'delivery.json'), JSON.stringify(receipt({ video, ...provenance(dir, mp4), ...over })));
    const seen: string[] = [];
    return { dir, mp4, seen, inspect: async (_d, m) => { seen.push(m); return state(); } };
  }
  const refused = async (p: Promise<unknown>) => {
    try { await p; return ''; }
    catch (e) { return `${(e as Error).constructor.name}: ${(e as Error).message}`; }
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

  test('stateCode: one stable code per state, and a receipt whose code does not match its state is refused', async () => {
    expect(STATE_CODES).toEqual({ 'Cumple': 'meets', 'Revisar': 'needs-review', 'No pasó la revisión del video': 'video-review-failed' });
    // The reference table carries every code beside its stored and its English word.
    const doc = readFileSync(join(import.meta.dir, '..', 'references', 'delivery.md'), 'utf8');
    for (const [state, code] of Object.entries(STATE_CODES)) { expect(doc).toContain(`| \`${code}\` | \`${state}\` | ${stateWord(state, 'en')} |`); }
    for (const [s, code] of Object.entries(STATE_CODES)) { expect(parseReceipt(JSON.stringify(receipt({ state: s as Receipt['state'], stateCode: code }))).stateCode).toBe(code); }
    const bad = (o: Record<string, unknown>) => thrown(() => parseReceipt(JSON.stringify({ ...receipt(), ...o })));
    for (const stateCode of ['needs-review', 'video-review-failed', 'Meets', '', null]) { expect(bad({ state: 'Cumple', stateCode })).toContain('stateCode'); }
    expect(bad({ state: 'Meets', stateCode: 'meets' })).toContain('stateCode');
    const { dir, mp4, inspect } = await delivered({ stateCode: 'needs-review' });
    const message = await refused(applyReceipt(dir, { to: 'artifact', url: 'https://claude.ai/artifact/x', mp4, inspect }));
    expect(message).toContain('stateCode');
    expect((JSON.parse(readFileSync(join(dir, 'delivery.json'), 'utf8')) as Receipt).url).toBeNull();
  });

  test('stateCode: receipt keeps a matching code, and takes an older receipt without one as before, adding nothing', async () => {
    for (const over of [{ stateCode: 'meets' as const }, {}]) {
      const { dir, mp4, inspect } = await delivered(over);
      await applyReceipt(dir, { to: 'loom', url: 'https://loom.com/share/1', mp4, inspect });
      const json = JSON.parse(readFileSync(join(dir, 'delivery.json'), 'utf8')) as Receipt;
      expect(json.url).toBe('https://loom.com/share/1');
      expect(json.stateCode).toBe(over.stateCode);
      expect('stateCode' in json).toBe('stateCode' in over);
    }
  });

  test('applyReceipt fills url, destination, shared, visibility and the time, and rewrites delivery.md without piling up', async () => {
    const { dir, mp4, inspect } = await delivered();
    const r = await applyReceipt(dir, { to: 'artifact', url: 'https://claude.ai/artifact/x', shared: true, now: NOW, mp4, inspect });
    expect(r).toMatchObject({ url: 'https://claude.ai/artifact/x', destination: 'artifact', shared: true, deliveredAt: '2026-11-30T10:30:00.000Z' });
    const json = JSON.parse(readFileSync(join(dir, 'delivery.json'), 'utf8')) as Receipt;
    expect(json.url).toBe('https://claude.ai/artifact/x');
    const md1 = readFileSync(join(dir, 'delivery.md'), 'utf8');
    expect(md1).toContain('https://claude.ai/artifact/x');
    await applyReceipt(dir, { to: 'artifact', url: 'https://claude.ai/artifact/x', shared: true, now: NOW, mp4, inspect });
    expect(readFileSync(join(dir, 'delivery.md'), 'utf8')).toBe(md1);
    const loom = await applyReceipt(dir, { to: 'loom', url: 'https://loom.com/share/1', visibility: 'only the team', now: NOW, mp4, inspect });
    expect(loom).toMatchObject({ destination: 'loom', shared: false, visibility: 'only the team' });
    const md = readFileSync(join(dir, 'delivery.md'), 'utf8');
    expect(md).not.toContain('claude.ai');
    expect(md).not.toContain('loom.com');
    expect(existsSync(join(dir, 'delivery', 'index.html'))).toBe(true);
  });

  test('a url for a local delivery, no url for the others, a url that is not https or holds < or >, and a missing receipt are refused', async () => {
    const { dir, mp4, inspect } = await delivered();
    const go = async (o: Parameters<typeof applyReceipt>[1]) => refused(applyReceipt(dir, { mp4, inspect, ...o }));
    expect(await go({ to: 'local', url: 'https://x.test/a' })).toContain('DeliverUsageError: a local delivery has no URL');
    expect(await go({ to: 'loom' })).toContain('needs --url for loom');
    expect(await go({ to: 'loom', url: 'javascript:alert(1)' })).toContain('https://');
    expect(await go({ to: 'loom', url: 'http://loom.com/share/1' })).toContain('https://');
    expect(await go({ to: 'loom', url: 'https://x.test/<!--' })).toContain('< or >');
    expect(await go({ to: 'loom', url: 'https://x.test/a-->b' })).toContain('< or >');
    expect(await go({ to: 'ftp' as never, url: 'https://x.test' })).toContain('--to must be one of');
    expect(await refused(applyReceipt(temp(), { to: 'local' }))).toContain('no delivery.json');
    expect((JSON.parse(readFileSync(join(dir, 'delivery.json'), 'utf8')) as Receipt).url).toBeNull();
  });

  test('a receipt that no longer matches the folder gets no URL: a swapped video, an edited gate, state or commit, a clip recorded again, a folder that is not deliverable, an old MP4', async () => {
    const mismatch = async (setup: (d: { dir: string, mp4: string }) => void, inspect?: () => Promise<DeliveryState>, over: Partial<Receipt> = {}) => {
      const f = await delivered(over);
      setup(f);
      const message = await refused(applyReceipt(f.dir, { to: 'artifact', url: 'https://claude.ai/artifact/x', shared: true, mp4: f.mp4, inspect: inspect ?? f.inspect }));
      expect((JSON.parse(readFileSync(join(f.dir, 'delivery.json'), 'utf8')) as Receipt).url).toBeNull();
      expect(existsSync(join(f.dir, 'delivery.md'))).toBe(false);
      return message;
    };
    // The video was replaced by junk after deliver.
    expect(await mismatch(({ dir }) => writeFileSync(join(dir, 'delivery', 'video.mp4'), 'junk'))).toContain('video: delivery/video.mp4 is not the file the receipt describes');
    expect(await mismatch(({ dir }) => rmSync(join(dir, 'delivery', 'video.mp4')))).toContain('is missing');
    // The receipt was edited by hand: it says the gate failed but the state is Cumple; a commit that demo.json does not name.
    expect(await mismatch(() => {}, undefined, { gate: { passed: false, rounds: 2, open: [] } })).toContain('gate:');
    expect(await mismatch(() => {}, undefined, { state: 'Revisar' })).toContain('state: the receipt says Revisar, the clips and the gate say Cumple');
    expect(await mismatch(() => {}, undefined, { commit: { repo: 'owner/name', sha: 'deadbeef' } })).toContain('commit: the receipt says deadbeef');
    // A clip was recorded again after deliver: the criteria no longer say what the receipt says.
    const rerecorded = async () => state({ criteria: [{ ...state().criteria[0], minute: '00:09', t: 9 }, state().criteria[1]] });
    expect(await mismatch(() => {}, rerecorded)).toContain('criteria:');
    const nowReview = async () => state({ criteria: state().criteria.map(c => ({ ...c, state: 'Revisar' as const })) });
    expect(await mismatch(() => {}, nowReview)).toContain('state: the receipt says Cumple, the clips and the gate say Revisar');
    // In an English delivery the message names the states in English.
    const english = await mismatch(() => {}, async () => state({ lang: 'en', gate: { passed: false, rounds: 2, open: [] } }), { lang: 'en' });
    expect(english).toContain('state: the receipt says Meets, the clips and the gate say Did not pass the video review');
    expect(english).not.toMatch(/Cumple|Revisar|No pasó/);
    // The folder is not deliverable any more (a stale clip, a gate older than the video...).
    expect(await mismatch(() => {}, async () => state({ ok: false, problems: ['ac1: the clip is stale; run: explain record <dir> --clip ac1'] }))).toContain('not deliverable any more');
    // The exported MP4 is older than a clip.
    expect(await mismatch(({ dir, mp4 }) => {
      const later = new Date(statSync(mp4).mtimeMs + 5000);
      mkdirSync(join(dir, 'footage', 'ac1'), { recursive: true });
      writeFileSync(join(dir, 'footage', 'ac1', 'clip.json'), '{}');
      utimesSync(join(dir, 'footage', 'ac1', 'clip.json'), later, later);
    })).toContain('the MP4 is older than footage/ac1/clip.json');
  });

  test('a swapped video of the same size is caught by the sha256, not only by the size', async () => {
    const { dir, mp4, inspect } = await delivered();
    writeFileSync(join(dir, 'delivery', 'video.mp4'), 'x'.repeat(VIDEO.length));
    const message = await refused(applyReceipt(dir, { to: 'artifact', url: 'https://claude.ai/artifact/x', shared: true, mp4, inspect }));
    expect(message).toContain('is not the file the receipt describes');
    expect((JSON.parse(readFileSync(join(dir, 'delivery.json'), 'utf8')) as Receipt).url).toBeNull();
  });

  test('deliver and receipt hand the MP4 that is delivered, --out included, to the deliverability check', async () => {
    const other = join(temp(), 'other.mp4');
    const seenByDeliver: string[] = [];
    const message = await refused(deliverDemo(temp(), { mp4: other, inspect: async (_d, m) => { seenByDeliver.push(m); return state({ ok: false, problems: ['x'] }); } }));
    expect(message).toContain('not deliverable');
    expect(seenByDeliver).toEqual([other]);
    const { dir, mp4, seen, inspect } = await delivered();
    await applyReceipt(dir, { to: 'artifact', url: 'https://claude.ai/artifact/x', shared: true, mp4, inspect });
    expect(seen).toEqual([mp4]);
  });

  test('a receipt refuses when the exported MP4 is not the one that was delivered', async () => {
    const { dir, mp4, inspect } = await delivered();
    writeFileSync(mp4, 'exported again');
    const message = await refused(applyReceipt(dir, { to: 'artifact', url: 'https://claude.ai/artifact/x', shared: true, mp4, inspect }));
    expect(message).toContain('source: the exported MP4 is not the one that was delivered');
    expect(message).not.toContain('review:');
    expect((JSON.parse(readFileSync(join(dir, 'delivery.json'), 'utf8')) as Receipt).url).toBeNull();
  });

  test('a receipt refuses when review/ was made again since deliver', async () => {
    const { dir, mp4, inspect } = await delivered();
    writeReview(dir, mp4, 'f'.repeat(64));
    const message = await refused(applyReceipt(dir, { to: 'artifact', url: 'https://claude.ai/artifact/x', shared: true, mp4, inspect }));
    expect(message).toContain('review: review/ was made again since deliver');
    expect(message).not.toContain('source:');
  });

  test('a receipt refuses when the clips were recorded again since deliver', async () => {
    const { dir, mp4 } = await delivered();
    const again = async () => state({ recordedAt: { from: '2026-11-30T12:00:00Z', to: '2026-11-30T12:03:00Z' } });
    const message = await refused(applyReceipt(dir, { to: 'artifact', url: 'https://claude.ai/artifact/x', shared: true, mp4, inspect: again }));
    expect(message).toContain('recordedAt: the clips were recorded again since deliver');
    expect(message).not.toContain('source:');
  });

  test('re-record, demo, export and review without a new deliver: the receipt for the old video is refused for all three reasons', async () => {
    const { dir, mp4 } = await delivered();
    writeFileSync(mp4, 'a new export');
    writeReview(dir, mp4);
    const again = async () => state({ recordedAt: { from: '2026-11-30T12:00:00Z', to: '2026-11-30T12:03:00Z' } });
    const message = await refused(applyReceipt(dir, { to: 'artifact', url: 'https://claude.ai/artifact/x', shared: true, mp4, inspect: again }));
    for (const tag of ['source:', 'review:', 'recordedAt:']) { expect(message).toContain(tag); }
    expect((JSON.parse(readFileSync(join(dir, 'delivery.json'), 'utf8')) as Receipt).url).toBeNull();
  });

  test('a criterion text edited in demo.json after deliver is refused', async () => {
    const { dir, mp4 } = await delivered();
    const edited = async () => state({ criteria: [{ ...state().criteria[0], text: 'another text' }, state().criteria[1]] });
    expect(await refused(applyReceipt(dir, { to: 'artifact', url: 'https://claude.ai/artifact/x', shared: true, mp4, inspect: edited }))).toContain('criteria:');
  });

  test('a video delivered over the artifact budget (for example with --to loom) cannot get an artifact URL; Loom takes it', async () => {
    const big = 'x'.repeat(14 * 1024 * 1024 + 1);
    const { dir, mp4, inspect } = await delivered({}, big);
    const message = await refused(applyReceipt(dir, { to: 'artifact', url: 'https://claude.ai/artifact/x', shared: true, mp4, inspect }));
    expect(message).toContain('14 MB an artifact takes');
    expect(message).toContain('--to artifact again');
    expect((JSON.parse(readFileSync(join(dir, 'delivery.json'), 'utf8')) as Receipt).url).toBeNull();
    expect((await applyReceipt(dir, { to: 'loom', url: 'https://loom.com/share/1', mp4, inspect })).destination).toBe('loom');
  });

  test('receiptCommand: flags, exit codes and the printed path', async () => {
    const { dir, mp4, inspect } = await delivered();
    const out = spyOn(console, 'log').mockImplementation(() => {});
    const err = spyOn(console, 'error').mockImplementation(() => {});
    const deps = { mp4, inspect };
    try {
      expect(await receiptCommand([dir], { to: 'artifact', url: 'https://claude.ai/artifact/x', shared: true, visibility: 'team' }, deps)).toBe(0);
      expect(out).toHaveBeenLastCalledWith(join(dir, 'delivery.json'));
      const json = JSON.parse(readFileSync(join(dir, 'delivery.json'), 'utf8')) as Receipt;
      expect(json).toMatchObject({ shared: true, destination: 'artifact', visibility: 'team' });
      expect(await receiptCommand([dir], { to: 'loom', url: 'https://loom.com/share/1' }, deps)).toBe(0);
      expect((JSON.parse(readFileSync(join(dir, 'delivery.json'), 'utf8')) as Receipt).shared).toBe(false);
      writeFileSync(join(dir, 'delivery', 'video.mp4'), 'swapped');
      expect(await receiptCommand([dir], { to: 'loom', url: 'https://loom.com/share/2' }, deps)).toBe(1);
      expect(err.mock.calls.map(c => String(c[0])).join('\n')).toContain('does not match the folder');
      expect(await receiptCommand([dir], { to: 'local', url: 'https://x.test' }, deps)).toBe(2);
      expect(await receiptCommand([dir], { url: 'https://x.test' }, deps)).toBe(2);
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
  writeReview(dir, mp4);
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
const refusedDeliver = async (p: Promise<unknown>) => {
  try { await p; return ''; }
  catch (e) { return (e as Error).message; }
};
const maybePage = ffmpeg && fullChrome ? test : test.skip;

describe('deliver with ffmpeg', () => {
  maybeFfmpeg('writes video, page, receipt and block; the receipt is a draft (url null, local, not shared)', async () => {
    const { dir, mp4 } = await folder(true);
    const r = await deliverDemo(dir, { mp4, to: 'artifact', out: mp4, inspect: async () => state(), ffmpeg: ffmpeg! });
    expect(r.receipt.source).toEqual({ file: 'entrega.mp4', sha256: createHash('sha256').update(readFileSync(mp4)).digest('hex'), bytes: statSync(mp4).size });
    expect(r.receipt.review).toEqual({ manifestSha256: createHash('sha256').update(readFileSync(join(dir, 'review', 'review.json'))).digest('hex'), mp4Sha256: r.receipt.source.sha256 });
    expect(r.steps.join('\n')).toContain(`--out ${shq(mp4)}`);
    expect(r.dir).toBe(join(dir, 'delivery'));
    expect(r.receipt.stateCode).toBe('meets');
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

  maybeFfmpeg('without gate verdicts the total is not approved; without a commit the receipt warns; a tiny budget on a destination without a hard limit falls to 720p with a Loom warning', async () => {
    const { dir, mp4 } = await folder(true);
    const r = await deliverDemo(dir, { mp4, to: 'loom', maxMb: 0.001, inspect: async () => state({ commit: null, gate: { passed: false, rounds: null, open: ['no verdicts'] } }), ffmpeg: ffmpeg! });
    expect(r.receipt.state).toBe('No pasó la revisión del video');
    expect(r.receipt.gate).toEqual({ passed: false, rounds: null, open: ['no verdicts'] });
    expect(r.receipt.commit).toBeNull();
    expect(r.receipt.video.height).toBe(720);
    const warnings = r.receipt.warnings.join('\n');
    expect(warnings).toContain('Loom');
    expect(warnings).toContain('over the 0.001 MB');
    expect(warnings).not.toContain('over the 0 MB');
    expect(warnings).toContain('no commit');
    expect(warnings).not.toContain('evidence');
    expect(deliveryPage(r.receipt)).not.toContain('rounds');
  }, ciLimit(60_000, 3));

  maybeFfmpeg('deliver prints the state in the video language', async () => {
    const { dir, mp4 } = await folder(true);
    const said: string[] = [];
    const err = spyOn(console, 'error').mockImplementation((m: unknown) => { said.push(String(m)); });
    const log = spyOn(console, 'log').mockImplementation(() => {});
    try {
      expect(await deliverCommand([dir], { to: 'local', out: mp4 }, { inspect: async () => state({ lang: 'en' }) })).toBe(0);
    }
    finally { err.mockRestore(); log.mockRestore(); }
    expect(said.join('\n')).toContain('state Meets');
    expect(said.join('\n')).not.toMatch(/Cumple/);
  }, ciLimit(60_000, 3));

  maybeFfmpeg('the artifact budget is enforced: a video that fits neither at 1080p nor at 720p is refused, recommending Loom, with no receipt and no artifact steps', async () => {
    const { dir, mp4 } = await folder(true);
    const err = spyOn(console, 'error').mockImplementation(() => {});
    try {
      const message = await refusedDeliver(deliverDemo(dir, { mp4, to: 'artifact', maxMb: 0.001, inspect: async () => state(), ffmpeg: ffmpeg! }));
      expect(message).toContain('--to loom');
      expect(message).toContain('Nothing was delivered');
      for (const f of ['delivery.json', 'delivery.md', join('delivery', 'index.html'), join('delivery', 'video.mp4')]) { expect(existsSync(join(dir, f))).toBe(false); }
      expect(await deliverCommand([dir], { 'to': 'artifact', 'max-mb': '0.001' })).toBe(1);
    }
    finally { err.mockRestore(); }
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
      // The exporter writes 1080p only: a budget no bitrate can meet is refused for an artifact too.
      expect(await refusedDeliver(deliverDemo(dir, { mp4, to: 'artifact', maxMb: 0.005, inspect: async () => state() }))).toContain('--to loom');
    }
    finally {
      err.mockRestore();
      if (saved === undefined) { delete process.env.EXPLAIN_NO_FFMPEG; }
      else { process.env.EXPLAIN_NO_FFMPEG = saved; }
    }
  }, ciLimit(120_000, 3));
});
