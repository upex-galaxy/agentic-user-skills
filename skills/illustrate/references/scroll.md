# Scroll format: a long information page

One HTML file from [templates/scroll.html](../templates/scroll.html). Baseline: the Harness audit page (soft paper palette, serif over humanist sans, low noise, readable day and night). Look tokens match the `folio` look.

## What is built in (do not rebuild)

Light/dark (system first, manual override saved, applied before paint), EN/ES toggle (saved, falls back to the browser language), section nav with scroll spy, reading progress, reveal and count-up (content stays visible if scripting fails), `<details>` read-more, help sheet (`?`), keys (`←` `→` `J` `K` `1`-`9` `T` `L`), skip link, print styles, reduced motion.

## Edit only

1. `<title>` and the `#i18n` dictionaries. Every visible string is a key present in both `en` and `es` (`data-k="key"`; attributes via `data-k-aria-label`). Spanish closes `?` and `!` only.
2. The sections in `<main>`. Each is `<section id data-nav="key">` with `.in-w` inside. Add `.reveal` to blocks that should fade in.
3. Colours only through tokens. Role colours carry meaning: `bad` (problem), `good` (solution), `info`, `alt`, `warn`, `new`. Use `*-t` tints behind role-coloured text.

## Components

`kick` (section label) · `h2.t` with one `<em>` for the point · `lead` · `stat` (counted number) · `callout` (`bad` `good` `info` `warn`, `.pair` for side by side) · `card` + `grid` · `fig` (diagram on a card, scrolls sideways on a phone) · `tbl` table · `chip` · `ol.steps` · `details.more` · `take` (the sentence to keep).

## Diagrams (from `diagram-design`)

- Delete first: every node is one idea, every line carries information. More than 9 nodes means two diagrams.
- One focal colour per diagram; the rest stay neutral (`--rule`, `--muted`).
- Draw with tokens (`var(--good)`), never hex, so both themes work. SVG text 11px or larger, `aria-label` on every `<svg>`, motion only for cause and effect (`.draw` for a path that traces).
- Complex types (sequence, ER, swimlane, Sankey, Gantt): build them with the `diagram-design` skill, then paste the SVG into a `.fig` and swap its colours for tokens.

## Fonts

Stacks are local-first (Newsreader, IBM Plex Sans/Mono, then Georgia/system): nothing is fetched, so the page works offline and in any preview. Machines without those fonts fall back and `font-size-adjust: from-font` keeps the size steady. Embedding woff2 as base64 would make it identical everywhere at about +150 KB; only do it when asked.

## Verify

`bun <skill>/cli/index.ts check <index.html>`, then in a real browser (served over loopback, `file:` can be blocked): both languages, both themes, `390px` wide, `scrollWidth == clientWidth`, no console errors.
