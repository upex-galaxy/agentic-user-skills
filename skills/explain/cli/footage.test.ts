import type { ChromeHandle } from './chrome.ts';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { inflateSync } from 'node:zlib';
import { afterAll, describe, expect, test } from 'bun:test';
import { ciLimit } from '../engine/ci-limit.ts';
import { assetsBlock, buildHash, readClips } from './build.ts';
import { findChrome, isHeadlessShell } from './chrome.ts';
import { exportVideo, sheet, stills } from './export.ts';
import { inspectPage } from './headless.ts';
import { ensureBuilt, footageDir, resolveTarget } from './index.ts';
import { assetFile, startServer } from './session.ts';

const FIXTURE = join(import.meta.dir, '../engine/fixtures/clip-tiny');
const temps: string[] = [];
const temp = (prefix: string) => {
  const d = mkdtempSync(join(tmpdir(), prefix));
  temps.push(d);
  return d;
};
afterAll(() => { for (const d of temps) { rmSync(d, { recursive: true, force: true }); } });

/** An explainer folder with the tiny clip under footage/ and a scene file. */
function explainer(scene?: string): string {
  const dir = temp('explain-footage-');
  cpSync(FIXTURE, join(dir, 'footage', 'clip-tiny'), { recursive: true });
  if (scene) { writeFileSync(join(dir, 'scene.js'), scene); }
  return dir;
}

describe('GET /assets/ path guard', () => {
  test('serves the frames of the footage folder and nothing outside it', () => {
    const dir = explainer();
    const root = join(dir, 'footage');
    writeFileSync(join(dir, 'secret.jpg'), 'secret');
    mkdirSync(join(dir, 'outside'));
    writeFileSync(join(dir, 'outside', 'x.jpg'), 'outside');
    symlinkSync(join(dir, 'outside'), join(root, 'clip-tiny', 'escape'));
    symlinkSync(join(dir, 'secret.jpg'), join(root, 'clip-tiny', 'frames', 'link.jpg'));
    expect(assetFile(root, 'clip-tiny/frames/000001.jpg')).toBe(realpathSync(join(root, 'clip-tiny/frames/000001.jpg')));
    const refused = [
      '../secret.jpg',
      'clip-tiny/../../secret.jpg',
      '%2e%2e/secret.jpg',
      'clip-tiny/frames/..%2f..%2f..%2fsecret.jpg',
      '..%2fsecret.jpg',
      '/etc/passwd.jpg',
      '%2Fetc%2Fpasswd.jpg',
      'C:\\secret.jpg',
      'clip-tiny//frames/000001.jpg',
      'clip-tiny/frames/000001.jpg%00.png',
      'clip-tiny/frames/%E0%A4%A.jpg',
      'clip-tiny/clip.json',
      'clip-tiny/frames/missing.jpg',
      'clip-tiny/frames',
      'clip-tiny/frames/link.jpg',
      'clip-tiny/escape/x.jpg',
      '',
    ];
    for (const rel of refused) { expect(assetFile(root, rel)).toBeNull(); }
  });

  test('the server answers 200 image/jpeg for a frame, 404 for the rest, 403 for a foreign Host, and 404 without a folder', async () => {
    const dir = explainer();
    writeFileSync(join(dir, 'secret.jpg'), 'secret');
    const withDir = startServer({ html: '<p>x</p>', query: {}, limits: {}, onPost: () => false, assetsDir: join(dir, 'footage') });
    const without = startServer({ html: '<p>x</p>', query: {}, limits: {}, onPost: () => false });
    try {
      const u = new URL(withDir.pageUrl);
      const ok = await fetch(new URL('/assets/clip-tiny/frames/000002.jpg', u.origin));
      expect(ok.status).toBe(200);
      expect(ok.headers.get('content-type')).toBe('image/jpeg');
      expect(new Uint8Array(await ok.arrayBuffer())).toEqual(new Uint8Array(readFileSync(join(FIXTURE, 'frames/000002.jpg'))));
      for (const p of ['/assets/..%2f..%2fsecret.jpg', '/assets/../secret.jpg', '/assets/%2e%2e/secret.jpg', `/assets/${encodeURIComponent(join(dir, 'secret.jpg'))}`, '/assets/clip-tiny/clip.json', '/assets/']) {
        expect((await fetch(new URL(p, u.origin))).status).toBe(404);
      }
      expect((await fetch(new URL('/assets/clip-tiny/frames/000002.jpg', u.origin), { headers: { host: 'evil.example' } })).status).toBe(403);
      expect((await fetch(new URL('/assets/clip-tiny/frames/000002.jpg', new URL(without.pageUrl).origin))).status).toBe(404);
      // Read-only: a POST to /assets/ is no endpoint.
      expect((await fetch(new URL('/assets/clip-tiny/frames/000002.jpg', u.origin), { method: 'POST', body: 'x' })).status).toBe(403);
    }
    finally {
      await withDir.stop();
      await without.stop();
    }
  });
});

describe('the assets block', () => {
  const SCENE = 'export default ({ scene }) => ({ title: \'x\', scenes: [scene({ name: \'a\', dur: 3, build(s) { s.heading({ text: \'Hola\' }); } })] });\n';

  test('readClips reads each footage/<clip>/clip.json; assetsBlock is inert and empty without clips', () => {
    const dir = explainer(SCENE);
    mkdirSync(join(dir, 'footage', 'not-a-clip'));
    const clips = readClips(join(dir, 'footage'));
    expect(Object.keys(clips)).toEqual(['clip-tiny']);
    expect((clips['clip-tiny'] as { duration: number }).duration).toBe(4);
    expect(readClips(join(dir, 'no-such-folder'))).toEqual({});
    expect(assetsBlock({})).toBe('');
    const html = assetsBlock({ evil: { url: '</script><script>alert(1)</script>' } });
    expect(html.startsWith('<script type="application/json" id="explain-assets">')).toBe(true);
    expect(html.slice(10).includes('</script')).toBe(true); // only the closing tag of the block itself
    expect(html.match(/<\/script/g)?.length).toBe(1);
    expect(JSON.parse(html.replace(/^<script[^>]*>/, '').replace(/<\/script>\n$/, '')).clips.evil.url).toBe('</script><script>alert(1)</script>');
    writeFileSync(join(dir, 'footage', 'not-a-clip', 'clip.json'), '{');
    expect(() => readClips(join(dir, 'footage'))).toThrow('footage/not-a-clip/clip.json is not valid JSON');
  });

  test('a build without a footage folder carries no block; with one it carries the clips, and a changed clip.json changes the hash', async () => {
    const bare = temp('explain-footage-');
    writeFileSync(join(bare, 'scene.js'), SCENE);
    const plain = readFileSync((await ensureBuilt(resolveTarget(bare), undefined)).index, 'utf8');
    expect(plain.includes('id="explain-assets"')).toBe(false);
    expect(buildHash(join(bare, 'scene.js'), 'hologram', '', footageDir(resolveTarget(bare)))).toBe(buildHash(join(bare, 'scene.js'), 'hologram'));

    const dir = explainer(SCENE);
    const t = resolveTarget(dir);
    const before = buildHash(t.scene, 'hologram', '', footageDir(t));
    const html = readFileSync((await ensureBuilt(t, undefined)).index, 'utf8');
    expect(html.match(/<script type="application\/json" id="explain-assets">/g)?.length).toBe(1);
    // Nothing else differs: drop the block, the hash and the bundler's path comment and the pages are the same.
    const strip = (h: string) => h.replace(/<script type="application\/json" id="explain-assets">.*?<\/script>\n/s, '').replace(/<meta name="explain-build" content="[0-9a-f]+">/, '').replace(/^\/\/ .*scene\.js$/m, '');
    expect(strip(html)).toBe(strip(plain));
    const clipFile = join(dir, 'footage', 'clip-tiny', 'clip.json');
    writeFileSync(clipFile, readFileSync(clipFile, 'utf8').replace('"duration": 4', '"duration": 5'));
    expect(buildHash(t.scene, 'hologram', '', footageDir(t))).not.toBe(before);
  });
});

// ---- the real page in Chrome ---------------------------------------------------------------------------------------

/** RGBA pixels of a PNG (8-bit, not interlaced, color type 2 or 6), the way a canvas writes it. */
function decodePng(file: string): { w: number, h: number, at: (x: number, y: number) => [number, number, number] } {
  const buf = readFileSync(file);
  let pos = 8;
  let w = 0;
  let h = 0;
  let type = 0;
  const idat: Buffer[] = [];
  while (pos < buf.length) {
    const len = buf.readUInt32BE(pos);
    const name = buf.toString('latin1', pos + 4, pos + 8);
    const data = buf.subarray(pos + 8, pos + 8 + len);
    if (name === 'IHDR') {
      w = data.readUInt32BE(0);
      h = data.readUInt32BE(4);
      type = data[9];
      if (data[8] !== 8 || data[12] !== 0 || (type !== 2 && type !== 6)) { throw new Error('unsupported PNG'); }
    }
    if (name === 'IDAT') { idat.push(data); }
    pos += 12 + len;
  }
  const bpp = type === 6 ? 4 : 3;
  const raw = inflateSync(Buffer.concat(idat));
  const stride = w * bpp;
  const out = Buffer.alloc(h * stride);
  for (let y = 0; y < h; y++) {
    const f = raw[y * (stride + 1)];
    for (let i = 0; i < stride; i++) {
      const x = raw[y * (stride + 1) + 1 + i];
      const a = i >= bpp ? out[y * stride + i - bpp] : 0;
      const b = y > 0 ? out[(y - 1) * stride + i] : 0;
      const c = i >= bpp && y > 0 ? out[(y - 1) * stride + i - bpp] : 0;
      const p = a + b - c;
      const pa = Math.abs(p - a);
      const pb = Math.abs(p - b);
      const pc = Math.abs(p - c);
      const paeth = pa <= pb && pa <= pc ? a : pb <= pc ? b : c;
      out[y * stride + i] = (x + (f === 0 ? 0 : f === 1 ? a : f === 2 ? b : f === 3 ? (a + b) >> 1 : paeth)) & 255;
    }
  }
  return { w, h, at: (x, y) => [out[y * stride + x * bpp], out[y * stride + x * bpp + 1], out[y * stride + x * bpp + 2]] };
}

// Left: the clip at 1x (red 0-1 s, green 1-2.5, blue 2.5-3, yellow 3-4, then it holds). Right: frame 1 (red) held
// for the whole scene, with a backstage window from 1 s to 5 s.
const LEFT = { x: 100, y: 140, w: 800, h: 500 };
const RIGHT = { x: 1020, y: 140, w: 800, h: 500 };
const DEMO = `export const title = 'Demo';
export default ({ scene }) => ({ title, scenes: [
  scene({ name: 'demo', dur: 6, build(s) {
    s.footage({ id: 'live', clip: 'clip-tiny', rect: ${JSON.stringify(LEFT)} });
    s.footage({ id: 'held', clip: 'clip-tiny', rect: ${JSON.stringify(RIGHT)}, segments: [{ from: 0, to: 0.9, speed: 0.2 }] });
    s.backstage({ footage: 'held', at: 1, until: 5, blur: 14, dim: 0.5, ramp: 0.4 });
  } }),
] });
`;

const maybe = findChrome() ? test : test.skip;
type Rgb = [number, number, number];
const dominant = ([r, g, b]: Rgb) => (r > 150 && g > 150 && b < 100 ? 'yellow' : r > 150 && g < 80 && b < 80 ? 'red' : g > 100 && r < 80 && b < 80 ? 'green' : b > 150 && r < 80 && g < 80 ? 'blue' : `?${r},${g},${b}`);

describe('footage in Chrome', () => {
  let built: { html: string, dir: string } | undefined;
  async function page() {
    if (!built) {
      const dir = explainer(DEMO);
      built = { dir, html: readFileSync((await ensureBuilt(resolveTarget(dir), undefined)).index, 'utf8') };
    }
    return built;
  }
  // Chrome that never gets to see the footage folder: the same page must fail loudly, not draw empty frames.
  const noLaunch = undefined as ((url: string) => ChromeHandle) | undefined;

  maybe('stills show the frame of each time, blur and dim move the backstage footage, and the same time gives the same file', async () => {
    const { html, dir } = await page();
    const outDir = temp('explain-stills-');
    const times = [0.5, 1.5, 2.7, 3.5, 5, 0.2, 3, 3];
    const names = times.map((t, i) => `s${i}-${t}.png`);
    const res = await stills({ html, outDir, times, names, assetsDir: footageDir({ dir, scene: join(dir, 'scene.js') }), launch: noLaunch, timeoutMs: ciLimit(30_000, 3) });
    expect(res.files.length).toBe(times.length);
    const shot = (i: number) => decodePng(join(outDir, names[i]));
    const left = (i: number) => dominant(shot(i).at(500, 390));
    expect([0, 1, 2, 3, 4].map(left)).toEqual(['red', 'green', 'blue', 'yellow', 'yellow']);
    // Right side, same frame at 0.2 s (clear) and 3 s (inside the backstage window).
    const clear = shot(5);
    const behind = shot(6);
    expect(dominant(clear.at(1420, 390))).toBe('red');
    const luma = ([r, g, b]: Rgb) => r * 0.3 + g * 0.6 + b * 0.1;
    const dimmed = luma(behind.at(1420, 390)) / luma(clear.at(1420, 390));
    expect(dimmed).toBeGreaterThan(0.3);
    expect(dimmed).toBeLessThan(0.7);
    // Blur bleeds the edge of the image into the background: just inside the left edge it is darker than the middle only when blurred.
    const edge = (s: ReturnType<typeof decodePng>) => luma(s.at(RIGHT.x + 1, 390)) / luma(s.at(1420, 390));
    expect(edge(clear)).toBeGreaterThan(0.9);
    expect(edge(behind)).toBeLessThan(edge(clear) - 0.15);
    // Deterministic: the same time twice is the same PNG, byte for byte.
    expect(readFileSync(join(outDir, names[6])).equals(readFileSync(join(outDir, names[7])))).toBe(true);
  }, 120_000);

  maybe('the QA gate passes with the determinism probe over footage and backstage', async () => {
    const { html, dir } = await page();
    const info = await inspectPage(html, 90_000, undefined, { assetsDir: footageDir({ dir, scene: join(dir, 'scene.js') }) });
    expect(info.qa.errors).toEqual([]);
    expect(info.qa.ok).toBe(true);
    const det = (info.qa.stats as unknown as { determinism: { checked: number, failures: number[] } }).determinism;
    expect(det.checked).toBeGreaterThanOrEqual(3);
    expect(det.failures).toEqual([]);
    expect(info.scenes.length).toBe(1);
  }, 120_000);

  maybe('a page whose footage folder is missing fails with the frame URL, not with blank frames', async () => {
    const { html } = await page();
    const err = await stills({ html, outDir: temp('explain-stills-'), times: [0.5], timeoutMs: ciLimit(30_000, 3) }).then(() => null, (e: Error) => e);
    expect(err?.message ?? '').toContain('footage: cannot load assets/clip-tiny/frames/000001.jpg (HTTP 404)');
  }, 120_000);

  maybe('a contact sheet awaits the frames of each time', async () => {
    const { html, dir } = await page();
    const out = join(temp('explain-sheet-'), 'sheet.png');
    await sheet({ html, out, times: [0.5, 1.5, 2.7, 3.5], cols: 2, rows: 2, assetsDir: footageDir({ dir, scene: join(dir, 'scene.js') }), timeoutMs: ciLimit(30_000, 3) });
    const png = decodePng(out);
    expect([png.w, png.h]).toEqual([1920, 1080]);
    // The left footage's middle (500, 390) lands at (250, 195) of each 960x540 cell.
    expect([[250, 195], [1210, 195], [250, 735], [1210, 735]].map(([x, y]) => dominant(png.at(x, y)))).toEqual(['red', 'green', 'blue', 'yellow']);
  }, 120_000);

  const canExport = findChrome() && !isHeadlessShell(findChrome()!) ? test : test.skip;
  canExport('the MP4 export awaits every frame: the video shows red, then green', async () => {
    const dir = explainer(`export default ({ scene }) => ({ title: 'Cut', scenes: [scene({ name: 'a', dur: 2, build(s) {
      s.footage({ id: 'live', clip: 'clip-tiny', rect: ${JSON.stringify(LEFT)}, segments: [{ from: 0, to: 2 }] });
    } })] });\n`);
    const html = readFileSync((await ensureBuilt(resolveTarget(dir), undefined)).index, 'utf8');
    const out = join(dir, 'cut.mp4');
    const res = await exportVideo({ html, out, duration: 2, fps: 30, assetsDir: join(dir, 'footage'), timeoutMs: ciLimit(60_000, 3) });
    expect(res.bytes).toBeGreaterThan(1000);
    const ffmpeg = Bun.which('ffmpeg');
    if (ffmpeg) {
      const colors: string[] = [];
      for (const t of [0.5, 1.5]) {
        const png = join(dir, `at-${t}.png`);
        await Bun.spawn([ffmpeg, '-v', 'error', '-y', '-ss', String(t), '-i', out, '-frames:v', '1', png]).exited;
        colors.push(dominant(decodePng(png).at(500, 390)));
      }
      expect(colors).toEqual(['red', 'green']);
    }
  }, 150_000);

  if (!findChrome()) { test.skip('needs a Chrome/Chromium binary (set EXPLAIN_CHROME)', () => {}); }
  test('the fixture is where the tests expect it', () => { expect(existsSync(join(FIXTURE, 'clip.json'))).toBe(true); });
});
