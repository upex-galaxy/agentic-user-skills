import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, describe, expect, test } from 'bun:test';
import { ciLimit } from '../engine/ci-limit.ts';
import { assetsBlock } from './build.ts';
import { findChrome } from './chrome.ts';
import { stills } from './export.ts';
import { inspectPage } from './headless.ts';
import { ensureBuilt, exportBitrate, footageDir, hasFootage, resolveTarget, startPreview } from './index.ts';
import { decodePng } from './test-png.ts';

const FIXTURE = join(import.meta.dir, '../engine/fixtures/clip-flow');
const temps: string[] = [];
const temp = (prefix: string) => {
  const d = mkdtempSync(join(tmpdir(), prefix));
  temps.push(d);
  return d;
};
afterAll(() => { for (const d of temps) { rmSync(d, { recursive: true, force: true }); } });

function explainer(scene: string): string {
  const dir = temp('explain-demo-');
  cpSync(FIXTURE, join(dir, 'footage', 'clip-flow'), { recursive: true });
  writeFileSync(join(dir, 'scene.js'), scene);
  return dir;
}

describe('export bitrate and preview', () => {
  const plain = '<html><body></body></html>';
  const withClips = `<html><body>${assetsBlock({ a: {} })}</body></html>`;

  test('a page with footage exports at 10 Mbps at least; a flag or a page without footage keeps its value', () => {
    expect(hasFootage(plain)).toBe(false);
    expect(hasFootage(withClips)).toBe(true);
    expect(exportBitrate(undefined, 2e6, plain)).toBe(2e6);
    expect(exportBitrate(undefined, 2e6, withClips)).toBe(10e6);
    expect(exportBitrate(undefined, 12e6, withClips)).toBe(12e6);
    expect(exportBitrate(3e6, 2e6, withClips)).toBe(3e6);
  });

  test('preview serves the page and its frames on loopback, opens the URL, and refuses a foreign Host', async () => {
    const dir = explainer('x');
    const opened: string[] = [];
    const srv = startPreview('<p>page</p>', join(dir, 'footage'), url => opened.push(url));
    try {
      expect(opened).toEqual([srv.pageUrl]);
      const u = new URL(srv.pageUrl);
      expect(u.hostname).toBe('127.0.0.1');
      expect(await (await fetch(srv.pageUrl)).text()).toBe('<p>page</p>');
      expect((await fetch(new URL('/', u.origin))).status).toBe(404); // no token
      const frame = await fetch(new URL('/assets/clip-flow/frames/000001.jpg', u.origin));
      expect(frame.status).toBe(200);
      expect(frame.headers.get('content-type')).toBe('image/jpeg');
      expect((await fetch(new URL('/assets/clip-flow/frames/000001.jpg', u.origin), { headers: { host: 'evil.example' } })).status).toBe(403);
      expect((await fetch(new URL('/assets/..%2f..%2fscene.js', u.origin))).status).toBe(404);
    }
    finally { await srv.stop(); }
  });
});

// A browser-framed clip with automatic cuts and the camera following its clicks, in the studio preset.
const DEMO = `export const title = 'Release';
export const preset = 'studio';
export default ({ scene }) => ({ title, lang: 'es', scenes: [
  scene({ name: 'demo', dur: 27, build(s) {
    s.heading({ text: 'Matrícula en un curso' });
    s.footage({ id: 'app', clip: 'clip-flow', frame: 'browser', segments: 'auto', at: 0.5 });
    s.follow({ footage: 'app', lead: 0.3, move: 0.3 });
  } }),
] });
`;

const maybe = findChrome() ? test : test.skip;

describe('demo scene in Chrome (studio preset)', () => {
  let built: { html: string, dir: string } | undefined;
  async function page() {
    if (!built) {
      const dir = explainer(DEMO);
      const b = await ensureBuilt(resolveTarget(dir), undefined);
      expect(b.preset).toBe('studio');
      built = { dir, html: readFileSync(b.index, 'utf8') };
    }
    return built;
  }

  maybe('check passes with 0 errors, over the footage, the markers and the camera moves', async () => {
    const { html, dir } = await page();
    const info = await inspectPage(html, ciLimit(60_000, 3), undefined, { assetsDir: footageDir({ dir, scene: join(dir, 'scene.js') }) });
    expect(info.qa.errors).toEqual([]);
    expect(info.qa.ok).toBe(true);
  }, 120_000);

  maybe('a still at a click time shows the zoom: the footage fills more of the frame than at 1x', async () => {
    const { html, dir } = await page();
    const outDir = temp('explain-demo-stills-');
    // The scene starts the clip at 0.5 s: its click at 1.0 s is at 1.5 s, the camera arrives 0.3 s before it.
    const times = [0.9, 1.5];
    const names = times.map(t => `s-${t}.png`);
    await stills({ html, outDir, times, names, assetsDir: footageDir({ dir, scene: join(dir, 'scene.js') }), timeoutMs: ciLimit(60_000, 3) });
    // The first frame of the clip is solid red: count red pixels.
    const red = (file: string) => {
      const png = decodePng(join(outDir, file));
      let n = 0;
      let all = 0;
      for (let y = 0; y < png.h; y += 4) {
        for (let x = 0; x < png.w; x += 4) {
          const [r, g, b] = png.at(x, y);
          all++;
          if (r > 150 && g < 100 && b < 100) { n++; }
        }
      }
      return n / all;
    };
    const flat = red(names[0]);
    const zoomed = red(names[1]);
    expect(flat).toBeGreaterThan(0.15);
    expect(zoomed).toBeGreaterThan(flat * 1.5);
  }, 120_000);
});
