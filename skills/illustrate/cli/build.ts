// Joins the engine and one page.js into a self-contained index.html (works from file://, no requests).
import type { BunPlugin } from 'bun';
import type { Page, Report } from './page.ts';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, dirname, join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import strings from '../engine/strings.json';
import { checkPage, LOOKS, resolveLook } from './page.ts';
import { datedDir, isInside, outputRoot, SKILL_DIR, slugify } from './paths.ts';

const ENGINE = join(SKILL_DIR, 'engine');

/** `import { layered } from 'illustrate/kit'` and `'illustrate/kit/dagre'` resolve to the skill's engine (Bun's runtime plugins do not resolve bare names, so the page is bundled first). */
const kitPlugin: BunPlugin = {
  name: 'illustrate-kit',
  setup(b) {
    b.onResolve({ filter: /^illustrate\/kit(?:\/dagre)?$/ }, args => ({ path: join(ENGINE, 'kit', args.path.endsWith('/dagre') ? 'dagre.js' : 'index.js') }));
  },
};

/** Kit icons are written to the page only when the page's code names them (`icon('queue')` or `#i-queue`). */
export function kitSymbols(bundle: string): string {
  return readFileSync(join(ENGINE, 'symbols-kit.svg'), 'utf8').split('\n').filter((line) => {
    const name = /id="i-([a-z-]+)"/.exec(line)?.[1];
    return name && new RegExp(`(["'\`])${name}\\1|\\bi-${name}\\b`).test(bundle);
  }).join('');
}

export class PageError extends Error {
  constructor(readonly report: Report) {
    super(`the page does not pass:\n${report.errors.map(e => `  - ${e}`).join('\n')}`);
  }
}

const escape = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/**
 * light-dark() is newly available (2024). A browser without it would drop every colour token, so the
 * colour pairs are also written as plain values (system preference, then the manual data-theme) and the
 * light-dark() form is applied only where `@supports` proves it works.
 */
export function withSchemeFallback(css: string): string {
  const pair = /^(\s*--[\w-]+):\s*light-dark\((#\w{6}), (#\w{6})\);[ \t]*$/gm;
  const pairs = [...css.matchAll(pair)];
  if (!pairs.length) { return css; }
  const decl = (i: 2 | 3) => pairs.map(m => `${m[1].trim()}: ${m[i]};`).join(' ');
  const modern = pairs.map(m => m[0].trim()).join('\n    ');
  const rest = css.replace(pair, '').replace(/:root \{\s*\}/, '');
  return `${rest}
:root { ${decl(2)} }
@media (prefers-color-scheme: dark) { :root:not([data-theme="light"]) { ${decl(3)} } }
:root[data-theme="dark"] { ${decl(3)} }
@supports (color: light-dark(#000, #fff)) {
  :root, :root[data-theme] {
    ${modern}
  }
}
`;
}

/** Fonts the folio look names. Other looks stay offline; a browser without the network keeps the local stacks. */
export const FOLIO_FONTS = 'https://fonts.googleapis.com/css2?family=Newsreader:ital,opsz,wght@0,6..72,400;0,6..72,600;1,6..72,400&family=IBM+Plex+Sans:wght@400;500;600&family=IBM+Plex+Mono:wght@400;500&display=swap';

export function renderHtml(page: Page, bundle: string): string {
  const t = strings[page.lang];
  const lookName = resolveLook(page.look) ?? LOOKS[0];
  const css = withSchemeFallback(readFileSync(join(ENGINE, 'looks', `${lookName}.css`), 'utf8'))
    + readFileSync(join(ENGINE, 'shell.css'), 'utf8')
    + (lookName === 'lumen' ? readFileSync(join(ENGINE, 'hud.css'), 'utf8') : '')
    + (page.css ?? '');
  const symbols = readFileSync(join(ENGINE, 'symbols.svg'), 'utf8') + kitSymbols(bundle) + (page.symbols ?? '');

  const hasBot = page.screens.some(s => Boolean(s.bot));
  const renderBot = (bot?: string | string[]) => {
    const lines = typeof bot === 'string' ? [bot] : Array.isArray(bot) ? bot : [];
    if (!lines.length) { return ''; }
    return `<aside class="bot-wrap" aria-label="${t.botLabel}"><button type="button" class="bot-avatar" data-bot-toggle title="${t.botToggle}" aria-label="${t.botToggle}"><svg viewBox="0 0 64 64" width="44" height="44" aria-hidden="true"><use href="#i-guide-bot"/></svg></button><div class="bot-bubbles">${lines.map(b => `<p class="bot-bubble">${b}</p>`).join('')}</div></aside>`;
  };

  const screens = page.screens.map((s, i) => `<section class="screen" id="s-${s.id}" data-index="${i}" aria-labelledby="h-${s.id}">
<div class="words"><span class="eyebrow"><span class="num">${String(i + 1).padStart(2, '0')}</span>${s.eyebrow ? ` ${escape(s.eyebrow)}` : ''}</span><h${i ? 2 : 1} id="h-${s.id}" tabindex="-1">${escape(s.title)}</h${i ? 2 : 1}>${s.say ? `<p class="say">${s.say}</p>` : ''}${renderBot(s.bot)}${s.more ? `<div class="word-actions"><button type="button" class="btn" data-more>${t.more} <kbd>Enter</kbd></button></div>` : ''}</div>
<div class="stage">${s.stage ? `<div class="stage-bar" hidden><span class="stage-title">${escape(s.title)}</span><span class="stage-pos" aria-live="polite"></span><span class="stage-nav"><button type="button" class="btn sm" data-stage-prev aria-label="${t.stagePrev}" title="${t.stagePrev}">⇧ ←</button><button type="button" class="btn sm" data-stage-next aria-label="${t.stageNext}" title="${t.stageNext}">⇧ →</button></span><button type="button" class="btn sm" data-stage-close>${t.stageClose} <kbd>Esc</kbd></button></div>` : ''}<div class="art"></div><div class="controls"></div><p class="out" aria-live="polite"></p>${s.check ? '<div class="check"></div>' : ''}${s.stage || s.quiz ? `<div class="stage-tools">${s.stage ? `<button type="button" class="btn sm ghost" data-stage-open aria-haspopup="dialog">⛶ ${t.stageOpen} <kbd>F</kbd></button>` : ''}${s.quiz ? `<button type="button" class="btn sm ghost" data-quiz-open aria-expanded="false">${t.quizOpen} <kbd>Q</kbd></button>` : ''}</div>` : ''}${s.quiz ? '<div class="quiz" hidden role="group" aria-labelledby="quiz-q"></div>' : ''}</div>
</section>`).join('\n');

  const keyDefs: Array<[string[], string]> = [
    [['↓', '↑', 'J', 'K'], t.keyNav],
    [['→', '←', 'Space'], t.keyStep],
    [['Enter', 'D'], t.keyMore],
    ...(hasBot ? [[['B'], t.keyBot] as [string[], string]] : []),
    ...(page.screens.some(s => s.stage) ? [[['F'], t.keyStageOpen] as [string[], string], [['⇧ →', '⇧ ←'], t.keyStageNav] as [string[], string]] : []),
    ...(page.screens.some(s => s.quiz) ? [[['Q'], t.keyQuiz] as [string[], string]] : []),
    [['M'], t.keyMap],
    [['1–9'], t.keyJump],
    [['R'], t.keyReplay],
    [['T'], t.keyTheme],
    [['?'], t.keyHelp],
    [['Esc'], t.keyClose],
  ];
  const keyRows = keyDefs.map(([keys, desc]) => `<div class="key-row"><span>${desc}</span><span class="key-combo">${keys.map(k => `<kbd>${k}</kbd>`).join('')}</span></div>`).join('');

  return `<!doctype html>
<html lang="${page.lang}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="generator" content="illustrate">
<meta name="color-scheme" content="light dark">
<script>${lookName === 'lumen' ? 'document.documentElement.dataset.theme=\'dark\';' : ''}try{var v=localStorage.getItem('illustrate-theme');if(v==='light'||v==='dark')document.documentElement.dataset.theme=v}catch(e){}</script>
${lookName === 'folio' ? `<link rel="preconnect" href="https://fonts.googleapis.com">\n<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>\n<link rel="stylesheet" href="${FOLIO_FONTS}">\n` : ''}<link rel="icon" href="data:,">
<title>${escape(page.title)}</title>
<style>
${css}</style>
</head>
<body>
<svg width="0" height="0" style="position:absolute" aria-hidden="true">${symbols}</svg>
<header class="top"><span class="brand">${escape(page.title)}</span><nav class="trail" aria-label="${t.screens}"></nav><span class="count" aria-live="polite"></span>${hasBot ? `<button type="button" class="btn sm ghost" id="toggle-bot" aria-pressed="true" aria-label="${t.botToggle}">${t.bot} <kbd>B</kbd></button>` : ''}<button type="button" class="btn sm" id="open-map" aria-haspopup="dialog">${t.map} <kbd>M</kbd></button><button type="button" class="btn sm ghost" id="open-keys" aria-haspopup="dialog" aria-label="${t.keys}">?</button><button type="button" class="btn sm ghost" id="theme" aria-label="${t.theme}">◐</button></header>
<main id="flow">
${screens}
</main>
<footer class="dock"><button type="button" class="btn sm" id="back">← ${t.back}</button><span class="dots" aria-hidden="true"></span><span class="dock-hint">${t.scrollHint}</span><button type="button" class="btn sm pri" id="next">${t.next} →</button></footer>
<dialog class="panel" id="panel" aria-label="${t.more}"><div class="sheet"><div class="sheet-head"><span></span><button type="button" class="btn sm shut">${t.close} <kbd>Esc</kbd></button></div><div class="body sheet-body"></div></div></dialog>
<dialog class="map" id="map" aria-labelledby="map-title"><div class="sheet"><div class="sheet-head"><h2 id="map-title">${t.mapTitle}</h2><button type="button" class="btn sm shut">${t.close} <kbd>Esc</kbd></button></div><div class="map-bar"><div class="map-meta"></div><div class="map-track"><div class="map-fill"></div></div></div><ol class="route"></ol><p class="source">${t.source}: ${escape(page.source)}</p></div></dialog>
<dialog class="keys" id="keys" aria-labelledby="keys-title"><div class="sheet"><div class="sheet-head"><h2 id="keys-title">${t.keysTitle}</h2><button type="button" class="btn sm shut">${t.close} <kbd>Esc</kbd></button></div><div class="key-list">${keyRows}</div></div></dialog>
<noscript>${t.noscript}</noscript>
<script type="module">${bundle.replace(/<\/script/gi, '<\\/script')}</script>
</body>
</html>
`;
}

export async function loadPage(file: string): Promise<Page> {
  const source = resolve(file);
  // Bundle first so `illustrate/kit` resolves; the copy lives in the OS temp folder and is removed after the import.
  const built = await Bun.build({ entrypoints: [source], target: 'bun', format: 'esm', plugins: [kitPlugin] });
  if (!built.success) { throw new Error(`page.js does not bundle:\n${built.logs.map(String).join('\n')}`); }
  const tmp = mkdtempSync(join(tmpdir(), 'illustrate-page-'));
  try {
    const copy = join(tmp, 'page.mjs');
    writeFileSync(copy, await built.outputs[0].text());
    const mod = await import(`${pathToFileURL(copy).href}?t=${Date.now()}`) as { default?: Page };
    return mod.default as Page;
  }
  finally { rmSync(tmp, { recursive: true, force: true }); }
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
  const lumen = resolveLook(page.look) === 'lumen';
  const code = [
    `import page from ${JSON.stringify(source)};`,
    `import { boot } from ${JSON.stringify(join(ENGINE, 'runtime.js'))};`,
    `boot(page, ${JSON.stringify(strings[page.lang])});`,
    ...(lumen
      ? [`import { hud } from ${JSON.stringify(join(ENGINE, 'hud.js'))};`, `hud(${JSON.stringify(strings[page.lang])}, ${JSON.stringify(page.lang)});`]
      : []),
  ].join('\n');
  const built = await Bun.build({ entrypoints: [entry], files: { [entry]: code }, target: 'browser', format: 'esm', plugins: [kitPlugin] });
  if (!built.success) { throw new Error(`bundle failed:\n${built.logs.map(String).join('\n')}`); }

  mkdirSync(outDir, { recursive: true });
  const indexHtml = join(outDir, 'index.html');
  writeFileSync(indexHtml, renderHtml(page, await built.outputs[0].text()));
  return { indexHtml, report };
}
