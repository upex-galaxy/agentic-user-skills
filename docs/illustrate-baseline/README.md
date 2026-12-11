# illustrate baseline (phase 0)

Three reference topics built with the skill as it stands at `17b3995`, before the upgrade. Phase 5 rebuilds the same topics with the kit and compares against these numbers and screenshots.

| File | Topic | Preset | Look |
|---|---|---|---|
| `flow.page.js` | A checkout request crossing gateway, orders, queue and store | `system` | `developer` |
| `procedure.page.js` | Rolling back a bad release | `procedure` | `executive` |
| `comparison.page.js` | REST, GraphQL or gRPC | `pitch` | `mentor` |

The pages are frozen: do not edit them to improve the baseline. Every fact in them is invented.

## Numbers

Produced by `bun scripts/illustrate-baseline.ts measure`.

| Topic | Screens | page.js bytes | page.js tokens (est.) | index.html bytes | Warnings |
|---|---|---|---|---|---|
| comparison | 4 | 4956 | 1239 | 65579 | 1 |
| flow | 4 | 6889 | 1723 | 67838 | 2 |
| procedure | 4 | 4839 | 1210 | 65402 | 2 |

Instructions an agent reads first (SKILL.md, references/teaching-guide.md, references/page-js.md, references/presets.md, examples/concept.page.js): 34348 bytes, about 8587 tokens.


How to read them:

- Tokens are bytes divided by 4. They are an estimate from file sizes, not a metered count.
- These pages are smaller than past real runs (the plan measured `page.js` files of 10 to 31 KB), because each has 4 or 5 screens and a single drawing per screen. Treat them as a floor: the comparison in phase 5 is like for like, same topic and same screens.
- The "instructions" line is the part of the loop that is fixed per run, before the page is written. Phase 4 targets a slim `SKILL.md`.
- Not counted: the browser check loop (often 10k to 30k tokens in past runs), which `finalize` replaces in phase 5.

## Screenshots

Chrome is not run on the owner's machine. The CI job `illustrate-shots` builds these pages and uploads one PNG per screen (1280 wide, 400 narrow, and dark) as the artifact `illustrate-baseline-shots`. To refresh them for a comparison, open the latest run of that job on the branch.
