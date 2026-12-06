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
- Vary which position holds `ok: true`.
- Make every option's `feedback` teach *why*, in one crisp sentence.

## 6. Respect the reader's time (zero-click default)

- Scrolling alone must reveal all steps cleanly (the engine auto-choreographs `data-step` when a screen enters view).
- Interactive buttons (`controls`, `data-do`) should let the reader *play* with the rule (e.g. dock another ship, pass a month, compare options) — never force 15 clicks just to read the page.
- Use `data-jump="screen-id"` or `{ do: 'jump', value: 'screen-id' }` when offering a shortcut between views (e.g. Owner view ↔ User view).

## 7. Robot companion voice (`bot`)

Every screen includes a `bot` field (`string` or array of 1–2 short strings) rendered as rectangular chat bubbles next to the robot avatar. Think of a sharp, approachable teammate leaning over to explain the slide in plain chat:

- **Informal and human:** write the way a real person sends a quick message — direct, warm, zero corporate stiff tone, zero robotic announcements ("En esta pantalla veremos...").
- **Short chat bursts:** 1–2 brief bubbles (1–2 sentences each). If you have two distinct beats (the intuition + the "aha" tip), split them into two bubbles (`['...', '...']`).
- **Add angle, never echo:** never repeat the headline word for word. Point at what the reader should notice in the drawing, why it matters in practice, or the trap people usually fall into.
- **No AI clichés:** skip "en resumen", "es fundamental destacar", "clave", and forced enthusiasm. Speak plainly, use everyday phrasing, and in Spanish close `?` and `!` only (never `¿` or `¡`).
- **Respect opt-out:** the robot never blocks the drawing and can be hidden or shown at any time with `B` or the header button.
