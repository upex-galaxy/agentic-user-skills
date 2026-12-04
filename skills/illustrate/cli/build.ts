// Joins the engine and one page.js into a self-contained index.html (works from file://, no requests).
import type { Page, Report } from './page.ts';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { basename, dirname, join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import strings from '../engine/strings.json';
import { checkPage, LOOKS } from './page.ts';
import { datedDir, isInside, outputRoot, SKILL_DIR, slugify } from './paths.ts';

const ENGINE = join(SKILL_DIR, 'engine');

export class PageError extends Error {
  constructor(readonly report: Report) {
    super(`the page does not pass:\n${report.errors.map(e => `  - ${e}`).join('\n')}`);
  }
}

const escape = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

export function renderHtml(page: Page, bundle: string): string {
  const t = strings[page.lang];
  const css = readFileSync(join(ENGINE, 'looks', `${page.look ?? LOOKS[0]}.css`), 'utf8') + readFileSync(join(ENGINE, 'shell.css'), 'utf8') + (page.css ?? '');
  const symbols = readFileSync(join(ENGINE, 'symbols.svg'), 'utf8') + (page.symbols ?? '');
  const screens = page.screens.map((s, i) => `<section class="screen" id="s-${s.id}" aria-labelledby="h-${s.id}" hidden>
<div class="words">${s.eyebrow ? `<span class="eyebrow">${escape(s.eyebrow)}</span>` : ''}<h${i ? 2 : 1} id="h-${s.id}" tabindex="-1">${escape(s.title)}</h${i ? 2 : 1}>${s.say ? `<p class="say">${s.say}</p>` : ''}${s.more ? `<button type="button" class="btn" data-more>${t.more}</button>` : ''}</div>
<div class="stage"><div class="art"></div><div class="controls"></div><p class="out" aria-live="polite"></p></div>
</section>`).join('\n');
  // The cover is an h1 and the rest are h2: one style and one selector for both.
  const style = css.replace(/\.screen h2/g, '.screen :is(h1, h2)').replace(/^h2:focus/m, '.screen :is(h1, h2):focus');
  return `<!doctype html>
<html lang="${page.lang}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="generator" content="illustrate">
<link rel="icon" href="data:,">
<title>${escape(page.title)}</title>
<style>
${style}</style>
</head>
<body>
<svg width="0" height="0" style="position:absolute" aria-hidden="true">${symbols}</svg>
<header class="top"><span class="brand">${escape(page.title)}</span><nav class="trail" aria-label="${t.screens}"></nav><button type="button" class="btn" id="open-map" aria-haspopup="dialog">${t.map}</button><button type="button" class="btn" id="theme" aria-label="${t.theme}">◐</button></header>
<main>
${screens}
<button type="button" class="btn below" id="below" hidden>${t.below} ↓</button>
</main>
<footer class="nav"><button type="button" class="btn" id="back">← ${t.back}</button><span class="count" aria-live="polite"></span><span class="dots" aria-hidden="true"></span><button type="button" class="btn pri" id="next">${t.next} →</button></footer>
<dialog class="panel" id="panel" aria-label="${t.more}"><div class="sheet"><button type="button" class="btn shut">${t.close}</button><div class="body sheet-body"></div></div></dialog>
<dialog class="map" id="map" aria-labelledby="map-title"><div class="sheet"><button type="button" class="btn shut">${t.close}</button><h2 id="map-title">${t.mapTitle}</h2><ol class="route"></ol><p class="source">${t.source}: ${escape(page.source)}</p></div></dialog>
<noscript>${t.noscript}</noscript>
<script type="module">${bundle.replace(/<\/script/gi, '<\\/script')}</script>
</body>
</html>
`;
}

export async function loadPage(file: string): Promise<Page> {
  const mod = await import(pathToFileURL(resolve(file)).href) as { default?: Page };
  return mod.default as Page;
}

/** The default output folder: next to a page.js that already lives under the output root, else a dated folder there. */
export function defaultOutDir(file: string): string {
  const abs = resolve(file);
  if (isInside(dirname(abs), outputRoot())) { return dirname(abs); }
  const name = basename(abs).replace(/(?:\.page)?\.js$/, '');
  return datedDir(slugify(name === 'page' ? basename(dirname(abs)) : name) || 'page');
}

export async function build(file: string, out?: string, look?: string): Promise<{ indexHtml: string, report: Report }> {
  const source = resolve(file);
  if (!existsSync(source)) { throw new Error(`page file not found: ${source}`); }
  const outDir = resolve(out ?? defaultOutDir(source));
  if (isInside(outDir, SKILL_DIR)) { throw new Error(`refusing to write inside the skill folder: ${outDir}`); }
  const loaded = await loadPage(source);
  const page = look && loaded ? { ...loaded, look } : loaded;
  const report = checkPage(page);
  if (report.errors.length) { throw new PageError(report); }

  const entry = join(ENGINE, '__entry.js');
  const code = [
    `import page from ${JSON.stringify(source)};`,
    `import { boot } from ${JSON.stringify(join(ENGINE, 'runtime.js'))};`,
    `boot(page, ${JSON.stringify(strings[page.lang])});`,
  ].join('\n');
  const built = await Bun.build({ entrypoints: [entry], files: { [entry]: code }, target: 'browser', format: 'esm' });
  if (!built.success) { throw new Error(`bundle failed:\n${built.logs.map(String).join('\n')}`); }

  mkdirSync(outDir, { recursive: true });
  const indexHtml = join(outDir, 'index.html');
  writeFileSync(indexHtml, renderHtml(page, await built.outputs[0].text()));
  return { indexHtml, report };
}
