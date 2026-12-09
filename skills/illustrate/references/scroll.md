# Scroll format: a long information page

One HTML file from [templates/scroll.html](../templates/scroll.html). Baseline: the Harness audit page (soft paper palette, serif over humanist sans, low noise, readable day and night). Look tokens match the `folio` look.

## What is built in (do not rebuild)

Command palette (`Ctrl/Cmd+K` or `/`, plus a visible search button for phones): the section index first, then type any keyword to list the passages that match, with the words marked; `Enter` jumps there, opens any `<details>` around it and highlights the hit (CSS Custom Highlight API, with an outline fallback). Built on a modal `<dialog closedby="any">` with a combobox and listbox, arrows, `Enter`, `Esc`. Light/dark (system first, manual override saved, applied before paint), EN/ES toggle (saved, falls back to the browser language), section nav with scroll spy, reading progress, reveal and count-up (content stays visible if scripting fails), `<details>` read-more, help sheet (`?`), keys (`←` `→` `J` `K` `1`-`9` `T` `L`), skip link, print styles, reduced motion.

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

## Long reference pages

- Filter chips: `<div class="chips" data-filter="#list">` with `<button class="chip" data-f="tag">`; rows carry `data-tags="a b"`; wrap a group in `data-empty-if-hidden` to hide it when all its rows are filtered out.
- Capability rows: `details.row` with a summary (`.id`, `.nm`, `.pl` pills) and a `dl.kv` body. Pills: `.pill.good|warn|bad|info|alt|new|mute`.
- Other components: `.sbar` stacked status bars, `.gantt` day grid (24 columns, bars placed with `grid-column`), `.pipe` + `.stage` stage flow, `.lanes2` + `.bridge` parallel lanes, `.dgrid` + `.dcard` decision cards.
- Past a few dozen blocks, generate the page from a script that registers each string once as an `en`/`es` pair and writes the HTML and the dictionary together, so the languages cannot drift.
- Long source text that is not translated goes in an `"enOnly": [keys]` array in the dictionary: the page shows it with `lang="en"` in Spanish and the check allows it. Say so to the reader; translate headings, labels and summaries.

## Fonts

The template links Newsreader and IBM Plex Sans/Mono from Google Fonts (`display=swap`, the only hosts a published artifact may reach: `fonts.googleapis.com`, `fonts.gstatic.com`). The stacks keep real fallbacks (Georgia, system fonts), so an offline or blocked page still reads well, and `font-size-adjust: from-font` limits the shift when the web font arrives. The `folio` look in the screen engine links the same fonts; the other looks stay fully offline. Keep the `claude:search` meta description (what the page covers and for whom) when a page is published as an artifact.

## Verify

`bun <skill>/cli/index.ts check <index.html>`, then in a real browser (served over loopback, `file:` can be blocked): both languages, both themes, `390px` wide, `scrollWidth == clientWidth`, no console errors.
