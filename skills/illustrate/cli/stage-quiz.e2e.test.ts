// The stage (full screen) and the quiz in a real browser. Opt-in like the other browser tests: ILLUSTRATE_E2E=1 bun test.
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, describe, expect, test } from 'bun:test';
import { build } from './build.ts';
import { findChrome, openSession } from './chrome.ts';
import { SKILL_DIR } from './paths.ts';

const tmp = mkdtempSync(join(tmpdir(), 'illustrate-e2e-'));
afterAll(() => rmSync(tmp, { recursive: true, force: true }));

describe.skipIf(process.env.ILLUSTRATE_E2E !== '1')('stage and quiz in a real browser', () => {
  test('full screen, Shift+arrows between graphics, and the quiz formats', async () => {
    const binary = findChrome();
    if (!binary) { throw new Error('no Chrome found: set ILLUSTRATE_CHROME'); }
    const { indexHtml } = await build(join(SKILL_DIR, 'examples', 'mockup-github.page.js'), join(tmp, 'page'));
    const session = await openSession(binary);
    const { cdp } = session;
    const errors: string[] = [];
    try {
      await cdp.send('Page.enable');
      await cdp.send('Runtime.enable');
      cdp.on('Runtime.exceptionThrown', (p) => { errors.push(JSON.stringify(p.exceptionDetails).slice(0, 300)); });
      await cdp.send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 800, deviceScaleFactor: 1, mobile: false });
      await cdp.send('Page.navigate', { url: `file://${indexHtml}` });
      await Bun.sleep(900);
      const run = async <T>(expression: string): Promise<T> => ((await cdp.send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true })) as { result: { value: T } }).result.value;
      const key = async (k: string, shift = false) => run(`document.dispatchEvent(new KeyboardEvent('keydown', { key: ${JSON.stringify(k)}, shiftKey: ${shift}, bubbles: true, cancelable: true })), 1`);
      const full = async () => run<string[]>('[...document.querySelectorAll(\'.stage.full\')].map(s => s.closest(\'.screen\').id)');

      // Stage: open, cover the viewport, hop across graphics without closing, close.
      await run('document.querySelector(\'#s-blocked [data-stage-open]\').click(), 1');
      expect(await full()).toEqual(['s-blocked']);
      const box = await run<{ w: number, h: number, flag: string }>('(() => { const r = document.querySelector(\'.stage.full\').getBoundingClientRect(); return { w: r.width, h: r.height, flag: document.documentElement.dataset.stage }; })()');
      expect(box).toEqual({ w: 1280, h: 800, flag: 'on' });
      await key('ArrowRight', true);
      expect(await full()).toEqual(['s-merge']);
      expect(await run<string>('document.querySelector(\'.stage.full .stage-pos\').textContent')).toBe('Graphic 2 of 3');
      await key('ArrowRight', true);
      expect(await full()).toEqual(['s-methods']);
      await key('ArrowRight', true);
      expect(await full()).toEqual(['s-methods']);
      await key('ArrowLeft', true);
      expect(await full()).toEqual(['s-merge']);
      await key('Escape');
      expect(await full()).toEqual([]);
      expect(await run<string | undefined>('document.documentElement.dataset.stage')).toBeUndefined();

      // Choice: the right answer must land in every position over many attempts (a real runtime shuffle).
      await run('document.querySelector(\'#s-methods [data-stage-open]\').click(), 1');
      const seen = [0, 0, 0];
      for (let i = 0; i < 90; i++) {
        await key('q');
        const at = await run<number>('[...document.querySelectorAll(\'.quiz [data-q-pick]\')].findIndex(b => b.textContent.includes(\'Squash\'))');
        seen[at]++;
        await key('Escape');
      }
      expect(Math.min(...seen)).toBeGreaterThanOrEqual(12);

      // Choice answered by keyboard: every option explains itself, right and wrong.
      await key('q');
      await key('1');
      expect(await run<number>('document.querySelectorAll(\'.quiz .quiz-why\').length')).toBe(3);
      expect(await run<number>('document.querySelectorAll(\'.quiz .quiz-why[data-ok="true"]\').length')).toBe(1);
      await key('Escape');
      await key('Escape');

      // Point on the mockup, in the first graphic.
      await run('document.querySelector(\'#s-blocked [data-stage-open]\').click(), 1');
      await key('q');
      await run('document.querySelector(\'.stage.full [data-hit="checks"] rect\').dispatchEvent(new MouseEvent(\'click\', { bubbles: true })), 1');
      expect(await run<string>('document.querySelector(\'.quiz-verdict\').dataset.ok')).toBe('true');
      expect(await run<string>('document.querySelector(\'.stage.full [data-hit="checks"]\').dataset.qState')).toBe('ok');
      expect(await run<number>('document.querySelectorAll(\'.quiz-hits li\').length')).toBe(3);
      await key('Escape');
      await key('Escape');

      // Order and fill, in the second graphic (Shift+Right), checked and explained.
      await run('document.querySelector(\'#s-merge [data-stage-open]\').click(), 1');
      await key('q');
      expect(await run<boolean>('(() => { const t = [...document.querySelectorAll(\'.quiz-item span:not(.quiz-move)\')].map(s => s.textContent); return t.length === 4 && t.join(\'|\') !== \'The browser sends a merge request|The server checks the rules|A merge commit lands on main|The page shows Merged\'; })()')).toBe(true);
      await run('document.querySelector(\'.quiz [data-q-check]\').click(), 1');
      expect(await run<number>('document.querySelectorAll(\'.quiz-key li\').length')).toBe(4);
      await run('document.querySelector(\'.quiz [data-q-next]\').click(), 1');
      expect(await run<number>('document.querySelectorAll(\'.quiz-art [data-slot]\').length')).toBe(3);
      for (const label of ['Request to the API', 'Rules check', 'New commit on main']) {
        await run(`[...document.querySelectorAll('.quiz [data-q-chip]')].find(b => b.textContent === ${JSON.stringify(label)}).click(), 1`);
      }
      await run('document.querySelector(\'.quiz [data-q-check]\').click(), 1');
      expect(await run<string>('document.querySelector(\'.quiz-verdict\').dataset.ok')).toBe('true');
      expect(await run<number>('document.querySelectorAll(\'.quiz-hits li\').length')).toBe(5);
      await run('document.querySelector(\'.quiz [data-q-next]\').click(), 1');
      expect(await run<boolean>('Boolean(document.querySelector(\'.quiz-score\'))')).toBe(true);

      expect(errors).toEqual([]);
    }
    finally {
      cdp.close();
      await session.close();
    }
  }, 60_000);
});
