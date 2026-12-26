# Preset `inverse`: Inverse Explanation, the problem before the name

Start from `examples/inverse.page.js` (no mockup) or `examples/mockup-github.page.js` (with one). Single beat: three to six screens, one tool or decision. The reader feels the pain, then meets the fix that pain forces, then learns what the fix costs. The name of the thing arrives after the need for it. A compound system takes [chained mode](#chained-mode-micro--macro).

| Role (required, in this order) | The screen | The drawing |
|---|---|---|
| `problem` | what goes wrong today, as a scene the reader recognises, with no term of the field | the failure happening: a red check, a flood, a collision |
| `solution` | the smallest move that removes that pain | the same scene with the move applied; the term appears here, in `more` or one small label |
| `tradeoff` | what the move costs, or when it stops paying off | the two options side by side, or the new failure the fix invites |

Screens without a role go anywhere: one between `problem` and `solution` that shows why the obvious fix fails is the one worth adding.

## Chained mode (micro → macro)

Use it for a compound system (CI/CD, a distributed queue, an auth flow) where each fix creates the next real pain. One beat would jump from one pain to the whole architecture, with names nobody has needed yet. Start at the smallest piece:

`problem₁ → solution₁ (name₁) → problem₂, caused by solution₁ → solution₂ (name₂) → … → macro`

| Link | `role` | The screen |
|---|---|---|
| opening | `problem` | the smallest pain, before any part of the system exists |
| each fix | `solution` | one move and the one name it earns |
| between two fixes | `tradeoff` | the cost of the last fix, told as the next pain: one screen does both |
| payoff, last screen | none | the whole map, built only from names the reader already earned |

- **Causal links.** Each pain comes from the fix before it. A part with no such pain goes in `more`, or on its own page.
- **Three to six fixes.** Past six, group the parts or split the page.
- **One growing drawing.** Keep the earlier nodes in place, add one per fix, and light the newest. The payoff is that same drawing, complete.
- **The price of the whole.** The payoff's headline or `more` says what running all of it costs.

## Does it fit? (the test)

Inverse Explanation fits when all three hold:

1. The topic is a **tool, mechanism or decision** that exists because of a pain.
2. The reader can **picture the pain** without knowing the field.
3. The fix has a **real cost** worth showing.

It does not fit a pure definition ("what is a vector"), a list of equals (a glossary, a map of areas) or a story with no pain. Those want `concept`, `system` or a `map` form.

Clear fit: use it and say so in the delivery. Unsure: ask the user one question ("explain it problem first, then the fix, then the trade-off?"). Nobody to ask: choose by the topic's shape and report the assumption.

## Writing rules

- **Jargon after need.** A term first appears on the screen where the reader already wants it. Before that screen, describe the thing by what it does ("a switch that hides the change").
- **Headlines are the beats.** Read in order, they say: this hurts, this removes it, this is the price. A chain repeats the last two, then shows the whole.
- **The trade-off is real.** Name a cost the fix creates, never a fake flaw ("it is so powerful").
- **Zero unnecessary jargon.** Each field term needs a plain sentence the reader met first; otherwise say the plain sentence.
- Done when a reader who skips the `more` panels can say the problem, the fix and the price in their own words.
