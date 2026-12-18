# Feedback: session-rescue

## LESSON
- LESSON: the Detail dialog is a grid with only `grid-template-rows`; its single auto column grows to the max-content of the topic `<select>` row, so at 390 the whole panel overflows to the right (clipped text, `#reading` 466 px wide inside a 390 px dialog) even with `#topic{max-width:100%}`. Detect: open Detalle at 390 with the longest topic label and compare `#reading.getBoundingClientRect().right` with the viewport. Fix: `#reader[open]{grid-template-columns:minmax(0,1fr)}`.
- LESSON: the map slide title and overview (`const title = '...<span>...'`, `const overview = '...'` in `mapView`) are hardcoded wake-on prose ("De una espera a un evento") in the wake-on based deck and appear on every map. Detect: grep the built file for the old skill's words (`espera`, `wait`, `watch`) outside the Detail templates. A regex that replaces `const title = '...'` must not touch the checkpoint's `const title = 'Repaso ' + ...`: anchor on `<span>`.
- LESSON: the terminal frame only marks `❯` for commands starting `bash |gh |WAKE_ON` and the string `$ORCA` needs `\$` in the JS regex; when the Python replacement uses `r'...\\$...'` the regex ends up matching a literal backslash and every command shows `•`. Check one terminal slide visually.

## CONFLICT
(none: new deck, no production text)

## STANDARD
- STANDARD: the standard names `chat`, `term`, `edit` frames but a rescue has two parallel sessions. Solved with the same Chat window for both (`Chat` for the old request and the person's OK, `Sucesor/Successor` as the agent label in the reply of the new session), so the hop term to chat carries `successor`.
- STANDARD: a skill with a person gate in the last phase (OK to close) needs a chat slide before the terminal action; used a two-frame chat (`El OK de la persona`) whose cargo is `OK de cierre` / `close OK`.

## DOUBT
- DOUBT: the first-wave tool `hop.cjs` prints `Chat same` for chat to chat and `Terminal same` for term to term; those are not transfers, which is fine, but the slide after the OK chat (terminal close) is the only place the person's decision becomes an action. Say if you want a transfer token there too.
- DOUBT: output of `$ORCA terminal close ... --json` and of `agent show` is invented in the frames (marked EJEMPLO). Confirm the real shape if the deck should show it literally.
