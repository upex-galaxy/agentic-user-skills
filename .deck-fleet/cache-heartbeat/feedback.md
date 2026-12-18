# feedback: cache-heartbeat

## LESSON
- LESSON: In `build.py`-style generators, a regex literal pasted into the deck script inside a Python raw string keeps double backslashes if you write `\\b`, `\\t`, `\\$S`. The deck then renders no chip colors and no prompt arrows and throws no error. Detect: look at a terminal window (every command shows `•` instead of `❯`) and grep the output for `\\\\b`. Fix: in a Python raw string write a single backslash (`r"/\b(cold)\b/"`).
- LESSON: A reduced-motion hop writes a long path (`Claude Code → Terminal · turn log`) into the title bar `span`; at 390 it wrapped the app name and `EJEMPLO` letter by letter even though lesson 18 fixes were applied to the cargo label only. The same CSS block as lesson 18 fixes it; check slides that arrive after a hop in reduced motion, not just the live hop.
- LESSON: `review.cjs` runs in 2 s for 24 slides because it uses reduced motion; it does not catch hop wraps. Always run `hop.cjs` and one `mid.cjs` per kind of hop.

## CONFLICT
- None: there was no production deck. The SKILL.md and sources.md text was used as the source. One wording point: SKILL.md says "macOS or Linux"; the deck says that no Windows route is documented rather than claiming WSL works.

## STANDARD
- STANDARD: The standard says the cover shows four agent logos. This skill works through Claude Code hooks only (`asyncRewake`, `Stop`), so the logos only change the typed prompt example. The Detail topic "Dónde corre" says plainly that the heartbeat itself is Claude Code only.
- STANDARD: The `session` frame already carries a tally line; it was reused as a cache clock ("expires in 12 min"). A dedicated cache or token meter frame would be clearer but needs a standard-level decision.

## DOUBT
- DOUBT: `README.md` says decks are "5 to 8 slides"; this deck has 24 (standard phases and checkpoints). The brief says another unit rewrites that wording.
- DOUBT: the SKILL.md `description` mentions Spanish triggers with voseo ("apagá el latido"). The deck's ES cover uses tuteo ("mantén viva la caché"); the description itself is untouched.
- DOUBT: pre-existing `skills/cache-heartbeat/SKILL.md` mentions `~/.agents/skills/cache-heartbeat/scripts/cache-heartbeat.sh` and `/Users/me/...` examples. The deck avoids machine paths, but SKILL.md still has them.
