# Feedback

LESSON: The pilot cover title and `.wire span` CSS needed the lesson 1 and 19 rules; I added them in one block before `</style>` (wire nowrap and responsive max-width, `--len` on the h1, phone titlebar rules). Detect: review at 390 and 768; fix: copy the block from this deck.
LESSON: The `pointer` label in `operate()` is hardcoded "Agente"/"Agent". On a slide where a person acts (the recipient answering) it is wrong. I added an optional `actor` field on the slide and read it from `pane.dataset.actor`. Detect: any edit or chat slide where the actor is not the agent.
LESSON: The wake-on base hardcodes a tree connector rule (`.tree div:nth-child(4):after`) that only fits a five-row tree; keep five rows or adjust.
CONFLICT: The production slide 6 gave a machine path for the deck (`~/.agents/skills/to-questionnaire/how-it-works.es.html`). Replaced with "next to SKILL.md of the installed skill" (lesson 16).
CONFLICT: The production slide 5 grouped "Sin nadie al teclado" under "Qué produce". I split it into its own Detail topic in phase 0 (text unchanged), because the side route is shown there.
STANDARD: A skill with no verified caller has nothing to name in the Implicit line; the via line says other skills can load it without naming one (grep of this repo finds none).
STANDARD: The recipient's answers happen outside the agent; I showed them in an `edit` slide with `actor: Marta` and an example label, as a read-only illustration.
DOUBT: I named `/grill-me` as the pointer for "you can answer it yourself" (cover of the last chat slide and the last quiz question). It is not in SKILL.md; the description of `grill-me` supports it. Remove if you prefer not to link them.
DOUBT: The agents/openai.yaml row says "interface card: display name and short description"; I did not name Codex as its reader.
LESSON: A 14-character cargo label ellipsized at 390 on the edit-to-terminal hop. Use a plain word of 12 characters or fewer (`archivo`, `file`) and check every hop with a loop over the hop slides, comparing `scrollWidth` with `clientWidth` of `.wire span`.
