# Forms: choose the drawing by the shape of the information

A **form** is what the screens draw. A **preset** is the order of the screens (`concept`, `system`, `procedure`, `pitch`, `inverse`). They combine: the form picks the components, the preset picks the roles.

`bun <skill>/cli/index.ts guide "<one sentence about the topic>"` routes a sentence to a form for free (keywords, English and Spanish). Treat its answer as a first guess and confirm it with the table.

## The rubric

Find the dominant question the reader should be able to answer after scrolling. One question, one form.

| The page answers | Form | Built from | Preset | Starting page |
|---|---|---|---|---|
| What moves through which parts? | `flow` | `flow`, `token`, `walk` | `system` | `examples/forms/flow.page.js` |
| What does a person do, in order? | `steps` | `steps`, `evaluate`, `check` | `procedure` | `examples/forms/steps.page.js` |
| What are the parts of one whole? | `map` | `map`, `focus`, drill-down panels | `system` | `examples/forms/map.page.js` |
| Which option is better? | `comparison` | `compare`, then a decision step | `pitch` | `examples/forms/comparison.page.js` |
| What happened, or will happen, when? | `timeline` | `timeline`, `walk` | `concept` | `examples/forms/timeline.page.js` |
| Which components, boundaries and owners? | `architecture` | `layered`, `contain`, `sequence`, `token` | `system` | `examples/forms/architecture.page.js` |
| What is this one abstract idea? | `concept` | metaphor character, `morph`, `check` | `concept` | `examples/concept.page.js` |
| What is the cause and effect of a story? | `motion-walkthrough` | persistent stage: `morph`, `token`, `focus`, `queue`, `evaluate` | `concept` | `examples/kit-motion.page.js` |
| What does the real tool look like, and what runs under it? | `mockup` | `uiWindow`, `uiButton`, `uiApiCall`, `uiCursor`, `stage`, `quiz` | `inverse` | `examples/mockup-github.page.js` |

`bun <skill>/cli/index.ts new <slug> --form <form>` copies the starting page. Components and their options: [kit.md](kit.md).

## Rules

1. **One dominant form per page, at most one secondary screen in another form.** A comparison page may carry one `flow` screen to show the pain; it stays a comparison page.
2. **Nine nodes or fewer per drawing.** More: split into an overview screen and a detail screen.
3. **A table beats a drawing when a plain 3-column table says the same.** Put it in `more`.
4. **Every screen draws something that changes.** If a screen only holds a headline and a box, merge it into its neighbour.
5. **Free SVG is the escape hatch.** When no component fits, write the `draw` by hand (see [page-js.md](page-js.md)); keep the form's roles and the rest of the page.
6. **The form does not replace the look.** Pick the look for the audience ([audience.md](audience.md)).
