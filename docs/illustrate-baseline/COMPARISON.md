# Phase 5 comparison: baseline against the rebuild

The three phase 0 topics, rebuilt with the upgraded skill (`kit/*.page.js`: forms, kit components, `finalize`) and measured by `bun scripts/illustrate-baseline.ts compare`. Same topics, same screens, same facts.

| Topic | page.js bytes before | after | page.js tokens before | after | index.html bytes before | after | finalize receipt tokens |
|---|---|---|---|---|---|---|---|
| comparison | 4956 | 3165 | 1239 | 792 | 68740 | 84547 | 235 |
| flow | 6889 | 3188 | 1723 | 797 | 71283 | 88901 | 173 |
| procedure | 4839 | 2844 | 1210 | 711 | 68563 | 80542 | 174 |

Reading before writing: 34348 bytes (about 8587 tokens) at phase 0, 26091 bytes (about 6523 tokens) now (SKILL.md, references/teaching-guide.md, references/forms.md, references/kit.md, references/audience.md, examples/forms/flow.page.js).

| Typical run (tokens, estimated from bytes / 4) | Phase 0 | Now |
|---|---|---|
| Read the instructions | 8587 | 6523 |
| Write the page (mean of the three topics) | 1391 | 767 |
| Verify and fix | 10000 to 30000 (past runs, not re-measured: a manual browser loop) | 194 per `finalize` receipt |


How to read it:

- Tokens are bytes divided by 4: estimates from file sizes, not metered counts. The "verify" row of phase 0 is the plan's range from past runs (a manual Playwright loop), not re-run here.
- `index.html` grew: the page now carries the kit's code and the motion runtime. It still works offline from `file://`.
- Reading dropped less than the plan hoped (about 3k tokens): `teaching-guide.md` (7.6 KB) and `kit.md` stay in the list because the first holds the teaching method and the second the component API. A form's starting page replaces the old preset example.
- Screenshots: the CI job `illustrate-shots` renders both sets (`<topic>-<screen>-<size>.png` for the baseline, `rebuilt-<topic>-...` for the rebuild) as the artifact `illustrate-baseline-shots`.
- Real-browser `finalize` runs for the starting pages and the rebuilds are the CI step "Finalize in a real browser" (artifact `illustrate-finalize`).
