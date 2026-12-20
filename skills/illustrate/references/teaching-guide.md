# Teaching guide: how the illustration shapes the content

A good `illustrate` page does not merely decorate existing prose — it **improves the explanation itself**. Use this protocol before writing `page.js`.

*(Pedagogical principles here — mission grounding, working-memory protection, and active retrieval over passive fluency — are adapted from the `teach` skill of [mattpocock/skills](https://github.com/mattpocock/skills), MIT, (c) 2026 Matt Pocock.)*

## 1. Audit and sharpen the source material

Raw notes, specs, and transcripts usually suffer from three flaws:
- **Jargon before intuition:** naming a mechanism before the reader feels the problem it solves.
- **Flat lists instead of cause and effect:** five bullet points when only two forces actually drive the outcome.
- **Abstract claims with no observable consequence:** "improves stability" instead of "2 tasks in progress vs 8 stuck tickets".

Before designing screens, write down (in your scratch thoughts):
1. **The reader's mission:** What should they be able to explain or decide in 3 minutes?
2. **The one misconception to kill:** What wrong mental model do they probably hold right now?
3. **The real-world proof:** What concrete number, example, or before/after proves the point?

## 2. The "con manzanas" analogy test

Pick **one physical, visual world** that even a 10-year-old can picture immediately — and reuse its main character across the page:
- **Idempotency** → an elevator call button (pressing 5 times calls 1 lift).
- **Open software hub (UPEX Station)** → an orbital docking station where each project is a ship that docks so engineers and testers can inspect it without bumping into each other.
- **Caching / TTL** → a sticky note on a kitchen counter that expires when the menu changes.
- **CI / quality gates** → an airport security belt where bags get scanned before boarding.

**Mapping rule:** Every part of the analogy must map 1-to-1 to the real system. Never use a cute metaphor that breaks down on screen 2.

## 3. Visual-drives-copy (never copy-first)

For every screen, decide in this exact order:
1. **What changes on screen?** (A ship docks, a wire draws itself, a counter climbs from 0 to 690, a bar fills up, a wrong action shakes red.)
2. **What is the still end state?** Verify that someone with `prefers-reduced-motion` understands the same lesson from the final frame.
3. **Write the headline as the punchline.** Reading *only* the headlines from top to bottom must tell the entire story.
   - Weak: "Metodología de trabajo"
   - Strong: "Del sprint de 4 semanas al flujo continuo con límite"
4. **Move everything else to `more` or `panels`.** Keep the screen under 25 visible words (hard cap: 45).

## 4. Motion with intent

Every animation must answer **"what does this movement teach?"**:

| Motion primitive | Use it to teach | Example |
|---|---|---|
| `data-draw` | Connection, sequence, dependency, route | A pipeline arrow drawing from commit → test → deploy |
| `data-travel` (+ `data-orient="auto"`) | Something moving through a system | A payment request with key `A-17` travelling to the bank, or a ship docking at the station |
| `data-count` | Scale, impact, contrast between numbers | Counting 0 → 690 abandoned issues vs 0 maintained |
| `data-anim="grow-x"` / `grow-y` | Capacity, progress, load, limits | A WIP meter stopping cleanly at 2 |
| `data-anim="shake"` | Violation, error, limit hit | Trying to edit without an invitation |
| `data-anim="pulse"` / `float` | Active focal point or live system | The central hub waiting for ships to dock |
| `data-step="1..n"` | Cause → effect progression | Step 1: 3 clicks → Step 2: still 1 lift |

Never animate everything at once. Stagger with `data-delay="150"`, `data-delay="350"` so the eye follows one beat at a time.

## 5. Active retrieval (`check`) — fluency vs retention

Scrolling a clear diagram creates **fluency** ("that makes total sense!"). **Storage strength** (remembering it tomorrow) comes from a tiny moment of active thinking with immediate feedback.

Add at least one `check` widget on a key screen (usually `rule`, `case`, `limit`, or `decision`):
- Ask a concrete "what happens if...?" question.
- Give 2–3 short options of **similar length** (never make the right answer obviously longer or formatted differently).
- Write the options in any order: the runtime shuffles them once per page load, so the right answer never sits where an author (or a model) tends to put it. Never write an option that points at another.
- Make every option's `feedback` teach *why*, in one crisp sentence.

### Beyond one question: `quiz`

For a graphic worth more than one question, add `quiz` and `stage: true` ([stage-and-quiz.md](stage-and-quiz.md)): five formats (choice, scenario, order, point on the mockup, fill the flow), every option explained after the answer, random order on every attempt, and always dismissible. Ask about a consequence the graphic just showed.

## 6. Respect the reader's time (zero-click default)

- Scrolling alone must reveal all steps cleanly (the engine auto-choreographs `data-step` when a screen enters view).
- Interactive buttons (`controls`, `data-do`) should let the reader *play* with the rule (e.g. dock another ship, pass a month, compare options) — never force 15 clicks just to read the page.
- Use `data-jump="screen-id"` or `{ do: 'jump', value: 'screen-id' }` when offering a shortcut between views (e.g. Owner view ↔ User view).

## 7. Robot companion voice (`bot`)

Every screen includes a `bot` field (`string` or array of 1–2 short strings) rendered as rectangular chat bubbles beside the robot avatar. The voice is a **teammate sitting next to you explaining the slide in chat** — warm, direct, good-humored without trying to be a comedian, honest when something is still uncertain. It never sounds like a copywriter or a stiff assistant.

### Writing rules
1. **One idea per bubble, 1–2 lines.** Short, direct sentences spoken out loud. If a slide has two beats (what to notice + a quick tip), split them into two bubbles (`['...', '...']`).
2. **Chat cadence, not prose.** Casual rhythm wins over stiff polish: lowercase starts are fine, trailing periods optional, `!`, `…`, an occasional light stretch (`niceee`, `dalee`) or `jaja` when it genuinely fits. Never misspell words. In Spanish, close `?` and `!` only (never `¿` or `¡`).
3. **Spoken connectors, no colons or em-dashes.** Join ideas with everyday words (`porque`, `así que`, `pero`, `igual`, `ah y`; `cause`, `so`, `but`, `also`) — never glue explanations with `:` or `—`, and avoid chaining `y… y…`.
4. **Dosed conversational cues.** Greeting only on the **first screen** (`holaa!`, `hey!`). Use oral cues sparingly (`mira`, `una cosa`, `ojo`, `o sea`, `por cierto`, `btw`, `quick one`) so the robot never feels repetitive across slides.
5. **Active voice and everyday words.** Say who does what (`arregla` instead of `destraba`, `use` instead of `leverage`). In English, lean on natural phrasal verbs (`figure out`, `check out`, `set up`, `sort out`, `wrap up`). Keep articles and verbs (casual is not telegraphic).
6. **Progressive detail and honesty.** Explain the big picture first; leave fine numbers, file paths, IDs, and specs in `more`. Separate facts from assumptions (`parece que…`, `creo que…`, `I think…`) and make sure each bubble makes sense on its own.
7. **Zero AI tells.** No headings, bold label prefixes, `Resumen:`, forced groups of three, metaphors piled onto prose, or wrap-up filler (`En conclusión`, `Espero que ayude`).
8. **Match the reader's register.** Use `tú` or `vos` according to the reader (never force one), or friendly, direct English.

### Examples
- *Avoid:* `"A continuación se detallan las opciones disponibles: cambiar plan o descargar facturas."`
- *Prefer (es):* `["holaa! acá ves las dos opciones, cambiar el plan o bajar tus facturas", "si quieres ver el detalle de alguna toca el botón de abajo"]`
- *Prefer (es):* `"ojo que si sales sin guardar parece que se pierde lo que escribiste, así que guarda primero porfa"`
- *Prefer (en):* `"quick one, this is where you set up your profile so you can skip the photo and sort it out later"`

The robot never blocks the drawing and can be hidden or shown at any time with `B` or the header button.
