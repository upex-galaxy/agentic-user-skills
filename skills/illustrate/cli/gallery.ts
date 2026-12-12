// `gallery`: the same page.js built in every look, plus an index that links them.
import { mkdirSync, mkdtempSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import strings from '../engine/strings.json';
import { build, loadPage } from './build.ts';
import { LOOKS } from './page.ts';

const escape = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

export function galleryIndex(title: string, lang: keyof typeof strings): string {
  const t = strings[lang];
  const order = ['hologram', ...LOOKS.filter(l => l !== 'hologram')] as const;
  const cards = order.map(l => `<li><a href="${l}.html"><b>${l}</b><span>${escape(t.looks[l])}</span></a></li>`).join('\n');
  return `<!doctype html>
<html lang="${lang}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="color-scheme" content="dark">
<link rel="icon" href="data:,">
<title>${escape(title)}</title>
<style>
body{margin:0;min-height:100vh;background:radial-gradient(1100px 700px at 50% -10%,#0d2b44,#030811 65%);color:#e4f7ff;font:16px/1.5 "Avenir Next",-apple-system,"Segoe UI",sans-serif}
main{max-width:900px;margin:0 auto;padding:56px 20px}
h1{font-size:clamp(28px,5vw,44px);margin:0 0 8px;font-weight:600;text-shadow:0 0 24px #46e4ff66;text-wrap:balance}
p{color:#94b7cf;margin:0 0 28px}
ul{list-style:none;padding:0;margin:0;display:grid;gap:12px}
a{display:grid;grid-template-columns:150px 1fr;gap:6px 18px;align-items:center;padding:16px 18px;border:1px solid #46e4ff47;background:#081522cc;color:inherit;text-decoration:none}
a:hover,a:focus-visible{border-color:#46e4ff;box-shadow:0 0 22px #46e4ff55;outline:none}
b{color:#46e4ff;font:700 14px ui-monospace,Menlo,Consolas,monospace;letter-spacing:.14em;text-transform:uppercase}
span{color:#c4dcec}
@media (max-width:560px){a{grid-template-columns:1fr}}
</style>
</head>
<body>
<main>
<h1>${escape(title)}</h1>
<p>${escape(t.galleryLead)}</p>
<ul>
${cards}
</ul>
</main>
</body>
</html>
`;
}

export async function gallery(file: string, out: string): Promise<{ indexHtml: string, warnings: string[] }> {
  const dir = resolve(out);
  mkdirSync(dir, { recursive: true });
  const warnings = new Set<string>();
  const tmp = mkdtempSync(join(dir, '.build-'));
  try {
    for (const look of LOOKS) {
      const { indexHtml, report } = await build(file, tmp, look);
      renameSync(indexHtml, join(dir, `${look}.html`));
      report.warnings.forEach(w => warnings.add(w));
    }
  }
  finally { rmSync(tmp, { recursive: true, force: true }); }
  const page = await loadPage(file);
  const indexHtml = join(dir, 'index.html');
  writeFileSync(indexHtml, galleryIndex(page.title, page.lang));
  return { indexHtml, warnings: [...warnings] };
}
