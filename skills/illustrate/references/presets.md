# Presets: visual looks (`--look`) and pedagogical structures (`--preset`)

`illustrate` separates **how the page looks** (`--look` / `--style`) from **how the argument is structured** (`--preset`). Any `page.js` can be rebuilt in any visual look without changing its drawings, because drawings use semantic CSS tokens (`--bg`, `--card`, `--ink`, `--mute`, `--acc`, `--soft`, `--ok`, `--warn`, `--bad`, `--on-acc`).

Run `bun <skill>/cli/index.ts presets` to print the current list. A third choice, the **form** (what the screens draw), sits beside these two: [forms.md](forms.md).

## Visual looks (`--look` / `--style`)

| Look | Palette & type | Surface & motion | Best for |
|---|---|---|---|
| `executive` | Alabaster/obsidian, deep navy + emerald/gold, editorial serif headings + clean sans | Soft elevated cards, calm smooth easing | Proposals, strategy decks, leadership reviews, product pitches |
| `developer` | Crisp slate/carbon, electric cyan + emerald, monospace headings, technical accents | Subtle 20px dot-grid stage, sharp 8px corners, snappy easing | Architecture, APIs, git flows, QA pipelines, engineering docs |
| `mentor` | Warm cream paper / espresso dark, terracotta + sage, Charter/Georgia book serif | Generous 22px rounded cards, warm soft shadows, welcoming cadence | Teaching beginners, onboarding, "con manzanas" tutorials |
| `playful` | Vivid violet + coral + sunshine on clean bright/deep violet surfaces, geometric sans | Crisp 2px ink borders, hard offset shadow, springy overshoot easing | Product launches, storytelling, creative explainers, broad audiences |
| `editorial` | Pure paper & ink, restrained cobalt accent, Tufte-style serif + sans | Flat, zero shadow, maximum contrast and breathing room | Data-focused explainers, essays, crisp technical references |
| `folio` | Warm paper / charcoal, ink blue accent, serif headings over a humanist sans (Newsreader and IBM Plex from Google Fonts, Georgia and system fallbacks offline) | Flat cards, hairline rules, calm motion | Long reads, audits, briefs, reports; pairs with the scroll format |
| `lumen` | Deep space navy and cyan light, amber reticle; pale blueprint in light mode | HUD frames, energy along the wires, guided tour, voice ([lumen.md](lumen.md)) | Wow demos; showing how a system, fleet or flow works |

All seven looks are tested to meet **WCAG 4.5:1 contrast** for every text token on both `bg` and `card`, in both light and dark modes.

*Legacy v1 aliases:* `ink` → `editorial`, `clay` → `mentor`, `signal` → `executive`.

### Switching looks without editing `page.js`

```sh
bun <skill>/cli/index.ts build <dir> --look developer --out <dir>-dev
bun <skill>/cli/index.ts build <dir> --style playful --out <dir>-playful
bun <skill>/cli/index.ts gallery <dir> --out <dir>-all     # every look, plus index.html
```

## Pedagogical structures (`--preset`)

Each preset checks that its required `role` screens appear in order. Extra screens without a `role` can go anywhere.

### `concept` — grasp one idea
`metaphor` → `rule` → `case` → `limit`
- **`metaphor`**: everyday physical analogy before jargon, with a simple control or motion showing the behaviour.
- **`rule`**: the mechanism stripped to its parts, revealed in steps; exact definition in `more`.
- **`case`**: the concept working in the reader's real domain, with deep terms behind `data-open` or `more`.
- **`limit`**: where the idea stops holding or its classic mistake — side-by-side comparison.
- *Recommended extra:* a closing screen with a `check` question or one-line decision rule.

### `system` — understand a system or architecture
`overview` → `parts` → `flow` → `tradeoff`
- **`overview`**: the whole system as one clear visual metaphor (what goes in, what comes out, why it exists).
- **`parts`**: the core components and what each owns (clickable `data-open` panels for specs).
- **`flow`**: one real request/task travelling end-to-end (`data-travel` + `data-draw`).
- **`tradeoff`**: failure mode, bottleneck, or scaling limit — what breaks if a rule is ignored.

### `procedure` — follow a method or workflow
`goal` → `steps` → `verify` → `pitfall`
- **`goal`**: before vs after — why this workflow exists.
- **`steps`**: the sequence animated in order (`data-step` + `data-draw`).
- **`verify`**: how you prove it worked (concrete check or evidence).
- **`pitfall`**: the most common mistake and how to avoid it (`data-anim="shake"`).

### `inverse` — Inverse Explanation: problem, then solution, then cost
`problem` → `solution` → `tradeoff`
- Zero unnecessary jargon: the name of the fix arrives after the pain. When it fits and how to write it: [presets/inverse.md](presets/inverse.md).

### `pitch` — present a proposal or initiative
`problem` → `idea` → `proof` → `decision`
- **`problem`**: what is broken or missing today, grounded in real evidence.
- **`idea`**: the proposed model as a concrete visual world ("con manzanas").
- **`proof`**: how it works in practice (pilot, real constraints, numbers, user view).
- **`decision`**: explicit risks/limits and the concrete choices to make next.

## Browser compatibility (every look)

Colour pairs are written as `light-dark()` in the look file. The build also emits them as plain values (system preference, then `data-theme`) and applies the `light-dark()` form only under `@supports`, so a browser without it still gets a full palette. Every page declares `<meta name="color-scheme" content="light dark">` and applies a saved theme before paint. Guidance source: the `modern-web-guidance` skill (`dark-mode`, `dark-mode-toggle`).
