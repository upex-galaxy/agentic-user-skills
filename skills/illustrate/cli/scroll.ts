// The scroll template: a single hand-edited HTML page. These checks are static; layout is verified in a browser.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { datedDir, SKILL_DIR } from './paths.ts';

export const SCROLL_TEMPLATE = join(SKILL_DIR, 'templates', 'scroll.html');

/** Copies the template to <root>/<yyyy-mm-dd>-<slug>/index.html and returns its path. */
export function createScroll(slug: string): string {
  const dir = datedDir(slug);
  const file = join(dir, 'index.html');
  if (existsSync(file)) { throw new Error(`already exists: ${file}`); }
  mkdirSync(dir, { recursive: true });
  writeFileSync(file, readFileSync(SCROLL_TEMPLATE, 'utf8'));
  return file;
}

/** Problems found in a scroll page; empty means it passes. */
export function checkScroll(source: string): string[] {
  const html = source.replace(/<!--[\s\S]*?-->/g, '');
  const out: string[] = [];
  const json = /<script type="application\/json" id="i18n">([\s\S]*?)<\/script>/.exec(html)?.[1];
  let dict: { en?: Record<string, string>, es?: Record<string, string>, enOnly?: string[] } = {};
  if (!json) { out.push('missing <script type="application/json" id="i18n">'); }
  else {
    try { dict = JSON.parse(json) as typeof dict; }
    catch (err) { out.push(`the i18n dictionary is not valid JSON: ${(err as Error).message}`); }
  }
  const { en, es } = dict;
  if (json && (!en || !es)) { out.push('the i18n dictionary needs both "en" and "es"'); }
  if (en && es) {
    // Keys listed in "enOnly" are long source text kept in English; the page shows them with lang="en" in Spanish.
    const enOnly = new Set(dict.enOnly ?? []);
    for (const k of Object.keys(en)) { if (!(k in es) && !enOnly.has(k)) { out.push(`key "${k}" is missing in es`); } }
    for (const k of Object.keys(es)) { if (!(k in en)) { out.push(`key "${k}" is missing in en`); } }
    const used = [...html.matchAll(/\sdata-k(?:-[a-z-]+)?="([^"]+)"/g)].map(m => m[1]);
    for (const k of new Set(used)) { if (!(k in en)) { out.push(`data-k="${k}" has no entry in the dictionary`); } }
    for (const m of html.matchAll(/\sdata-nav="([^"]+)"/g)) { if (!(m[1] in en)) { out.push(`data-nav="${m[1]}" has no entry in the dictionary`); } }
    if (Object.values(es).some(v => /[¿¡]|&iquest;|&iexcl;/.test(v))) { out.push('Spanish text closes questions and exclamations only: remove the opening marks'); }
  }
  const markup = html.replace(/<script[\s\S]*?<\/script>/gi, '').replace(/<style[\s\S]*?<\/style>/gi, '');
  // Only Google Fonts may be fetched (the artifact CSP allows nothing else); everything else is inline. Plain <a href> links are navigation, not requests.
  const fonts = /^https:\/\/fonts\.(?:googleapis|gstatic)\.com(?:[/?]|$)/;
  const remote = [...markup.matchAll(/\ssrc="((?:https?:)?\/\/[^"]*)"/gi)].map(m => m[1]);
  const badLink = (markup.match(/<link\s[^>]*>/gi) ?? []).some(l => /rel="(?:stylesheet|preconnect|preload|prefetch)"/i.test(l) && !fonts.test(/href="([^"]*)"/i.exec(l)?.[1] ?? ''));
  if (remote.some(u => !fonts.test(u)) || badLink || /@import|url\(["' ]*(?:https?:)?\/\//i.test(html)) {
    out.push('an external resource: only the Google Fonts stylesheet may be fetched');
  }
  if (/\son[a-z]+=/i.test(markup)) { out.push('an on* handler: attach behaviour in the script'); }
  if (/<script[^>]*\ssrc=/i.test(html)) { out.push('a <script src>: the page is one file'); }
  const svgs = markup.match(/<svg\b[^>]*>/gi) ?? [];
  for (const tag of svgs) {
    if (!/\saria-(?:label|labelledby|hidden)=|\sdata-k-aria-label=/.test(tag)) { out.push('an <svg> without aria-label'); }
  }
  for (const m of html.matchAll(/font-size="(\d+(?:\.\d+)?)"/g)) { if (Number(m[1]) < 11) { out.push(`SVG font-size ${m[1]} is under 11`); } }
  if ((markup.match(/<h1\b/g) ?? []).length !== 1) { out.push('the page needs exactly one <h1>'); }
  if (!/<meta name="color-scheme"/.test(html)) { out.push('missing <meta name="color-scheme" content="light dark">'); }
  if (!/prefers-reduced-motion/.test(html)) { out.push('missing a prefers-reduced-motion rule'); }
  if (!/name="viewport"/.test(html)) { out.push('missing the viewport meta'); }
  return out;
}
