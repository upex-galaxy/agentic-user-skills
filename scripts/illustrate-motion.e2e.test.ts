/**
 * Browser test of the motion contract: with `prefers-reduced-motion: reduce` a page shows, at once, the same drawing a
 * reader with motion sees after every animation has finished (the final frame). Runs only when ILLUSTRATE_E2E=1 (CI sets it):
 * it starts a real headless Chrome, so it is kept off a laptop's default `bun test`.
 */
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { afterAll, describe, expect, test } from 'bun:test';
import { CdpClient } from '../skills/explain/cli/cdp.ts';
import { findChrome, launchChrome } from '../skills/explain/cli/chrome.ts';
import { build } from '../skills/illustrate/cli/build.ts';

const ON = process.env.ILLUSTRATE_E2E === '1';
const tmp = mkdtempSync(join(tmpdir(), 'illustrate-e2e-'));
afterAll(() => rmSync(tmp, { recursive: true, force: true }));

/** Visits every screen the way a reader scrolls, waits for the motion to end, and returns each drawing's markup. */
async function finalFrames(html: string, reduce: boolean): Promise<string[]> {
  const binary = findChrome();
  if (!binary) { throw new Error('no Chrome or Chromium found'); }
  const port = 9800 + Math.floor(Math.random() * 150);
  const chrome = launchChrome('about:blank', binary, { args: [`--remote-debugging-port=${port}`, '--hide-scrollbars', '--disable-gpu', '--no-sandbox'] });
  try {
    let wsUrl = '';
    for (let i = 0; i < 150 && !wsUrl; i++) {
      try {
        const list = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json() as Array<{ type: string, webSocketDebuggerUrl: string }>;
        wsUrl = list.find(t => t.type === 'page')?.webSocketDebuggerUrl ?? '';
      }
      catch { await Bun.sleep(200); }
    }
    if (!wsUrl) { throw new Error(`Chrome did not open its debugging port: ${chrome.stderrTail()}`); }
    const cdp = await CdpClient.connect(wsUrl);
    await cdp.send('Page.enable');
    await cdp.send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 800, deviceScaleFactor: 1, mobile: false });
    await cdp.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: reduce ? 'reduce' : 'no-preference' }] });
    await cdp.send('Page.navigate', { url: pathToFileURL(html).href });
    await Bun.sleep(1000);
    const evalJs = async (expression: string): Promise<unknown> => {
      const r = await cdp.send('Runtime.evaluate', { expression, returnByValue: true }) as { result: { value: unknown } };
      return r.result.value;
    };
    const ids = await evalJs('[...document.querySelectorAll(".screen")].map(s => s.id.slice(2))') as string[];
    for (const id of ids) {
      await evalJs(`location.hash = '#${id}'`);
      await Bun.sleep(reduce ? 600 : 5000);
    }
    await Bun.sleep(reduce ? 300 : 3000);
    // An emptied style attribute (left by a finished draw-on) is no visual difference.
    const frames = await evalJs('[...document.querySelectorAll(".screen .art")].map(a => a.innerHTML.replaceAll(\' style=""\', \'\'))') as string[];
    cdp.close();
    return frames;
  }
  finally { await chrome.kill(); }
}

describe.skipIf(!ON)('reduced motion shows the final frame', () => {
  for (const name of ['kit-motion', 'kit-flow']) {
    test(`${name}: every screen equals its animated end state`, async () => {
      const { indexHtml } = await build(join(import.meta.dir, '..', 'skills/illustrate/examples', `${name}.page.js`), join(tmp, name));
      const animated = await finalFrames(indexHtml, false);
      const reduced = await finalFrames(indexHtml, true);
      expect(reduced).toHaveLength(animated.length);
      reduced.forEach((frame, i) => {
        if (frame !== animated[i]) {
          const at = [...frame].findIndex((c, k) => c !== animated[i][k]);
          throw new Error(`screen ${i + 1} differs at char ${at}:\n  reduced:  ${frame.slice(Math.max(0, at - 60), at + 120)}\n  animated: ${animated[i].slice(Math.max(0, at - 60), at + 120)}`);
        }
      });
    }, 120_000);
  }
});
