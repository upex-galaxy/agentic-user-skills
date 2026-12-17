# Notes: content-brief deck

Files changed: `skills/content-brief/how-it-works.es.html`, `skills/content-brief/how-it-works.en.html` (rebuilt on the `wake-on` player of this repo, 22 slides, 4 phases, 13 Detail topics each). Evidence: `grid-{es,en}-{1440,768,390}.jpg`.

Coverage: every production topic (cover, when it triggers, what it does not do, problem, six steps, labels, rules, outputs, related, install) sits in a Detail topic; the skill's references (research protocol, subagent brief, template, privacy, checker) were added as topics. `cover.cjs` reports only slide headings and slide counters as missing, plus the machine-path line (see feedback).

Checks: review.cjs parity true, no errors, area 0.55 and min font 16.7 at 1440, 12 px at 768 and 390, no hscroll, only the known `clip station`. hop.cjs: every tool change prints "From cargo To". Functional check at 390: all four logos, Explicit/Implicit and Codex round trip in ES and EN, 13 Detail topics open without errors, no external requests. `bun run lint:check` passes.

Untested: real devices, Safari/Firefox, reduced-motion hop sampling beyond the mid-hop capture, light theme grids (light theme was run through review.cjs only).
