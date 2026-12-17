# Feedback: mkd

## LESSON
- LESSON: A `<token>` inside a frame text (`results/<session>`) goes through `innerHTML` and silently disappears (the screenshot showed `results/ saved`). Detect it by looking for text next to a missing word in the grid; fix it with `&lt;session&gt;`.
- LESSON: The first build copied the pilot before lessons 18 to 25 landed in the kit. Re-pull the kit (`git -C /tmp/kit pull -q`) and rebuild from the new pilot, not only patch the output: the generator reads the pilot, so a rebuild applies every player fix. Replacement anchors (`<h1>` with `--len`, the `term` regex, the `cut` guard) changed; make the generator `assert` each anchor.
- LESSON: A new frame kind needs no CSS if it reuses `.browser`, `.formbody` and `.entry`; a short label column (`A`, `B`, `chosen`) avoids mid-word wraps such as `wasRecommended` in the 32% label cell.

## CONFLICT
(none: no production line contradicted the skill; no machine path in the production text)

## STANDARD
- STANDARD: the standard has no frame for a decision deck. Solved with a `deck` frame (rows `[mode, heading, items, pick, foot]`) styled as a browser window; UI labels stay in English in both languages because the tool's chrome is English (Previous, Skip for now, Next, Shuffle options, Hide recommended, Copy JSON, Send to Agent).
- STANDARD: the production deck has four screenshots. The Detail topics keep their captions as text and drop the pictures to stay light; the decision frame carries the visual.

## DOUBT
- DOUBT: the production slide 4 says the default theme is "azul marino oscuro". AGENTS.md calls the skin verdigris + amber. I kept the production wording in the Detail topic; Ely should confirm which is current.
- DOUBT: production slide 7 says Send to Agent "despierta la sesión" in artifact mode. SKILL.md and flows.md say only a cloud session or an armed watch is woken, and a local `claude-artifacts` session is not. The narrative caption says "avisa a la sesión" and keeps the fallback (any message); the Detail topic keeps the production sentence.
- DOUBT: only `agent-orchestration` was verified as a caller (its conductor sends heavy decisions to an mkd deck). `illustrate` mentions mkd but not as a caller, so it is not named.
- DOUBT: the README line about deck length (5 to 8 slides) is out of date for this 26-slide deck; the brief says another unit handles it.
