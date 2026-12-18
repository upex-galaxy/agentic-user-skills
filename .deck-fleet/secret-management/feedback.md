# Feedback: secret-management

## CONFLICT
- CONFLICT: the production "Este deck" item (both languages) shows `~/.agents/skills/secret-management/how-it-works.<lang>.html`, a path under a home folder. Replaced it with "Next to SKILL.md: how-it-works.<lang>.html" (lesson 16). Nothing else in the production text contradicted the skill.

## LESSON
- LESSON: `/tmp/kit/.deck-fleet/tools/sum.py` crashes with `IndexError: list index out of range` when a problem string has a single word (for example `hscroll`). Detect: run it on a deck with a horizontal overflow. Fix: guard the split, for example `(p[2].split(" ")+[""])[:2]`, or print `p[2][:30]`. I read `review.json` with a small script instead.
- LESSON: a long skill name needs the h1 `--len` hint from the updated pilot (`style="--len: N"` with N the character count of `/skill-name`). Without it the 18-character `/secret-management` overflowed at 768 and 390 (`hscroll` and `clip opening` in `review.cjs`). Detect: those two findings at slide 0.
- LESSON: the token label must stay at 11 characters or fewer on the longest-label hop. `cuenta servicio` (15 characters) truncated to `cuenta servi…` at 390 even with lesson 1's guard; `token de CI` fits. Detect: `mid.cjs` capture of that hop at 390.

## STANDARD
- STANDARD: the standard has no frame for a password manager or a settings page. I added `vault` (item with concealed values and an `op://` reference) and `settings` (labelled rows with a status chip) in the pilot's `screenFor`, using only existing classes (`aside`, `document`, `entry`, `rowline`, `testrow`, `chip`). Values are always `••••••••`; no realistic token appears.
- STANDARD: the skill's worked example uses an invented CLI (`mytool`). The terminal title bar says "CLI de ejemplo" / "example CLI" so nobody takes it for a real tool.
- STANDARD: the standard asks for verified callers. In this repo `wake-on` and `cli-accounts` only point to the skill in text; they do not run it. The narrative and the implicit line say "points here" and "reach it this way", never "calls it".
- STANDARD: the edit frame hardcodes the status bar branch `qa`; I changed it to `main` for this repo.

## DOUBT
- DOUBT: the SKILL.md `mediakey` section (macOS keychain library, with a machine-local doc path) is not in the deck, because it depends on the owner's machine and its Linux and Windows paths are untested. Say if it should get a Detail topic.
- DOUBT: the README still says decks have 5 to 8 slides; this one has 23, as the standard now asks. The brief says another unit updates that line.
- DOUBT: the cover's explicit example uses `rotate DB_PASSWORD`, but the skill takes no arguments (it is a rule set, not a command). The word `rotate` is only a hint of the situation, like any other example in the pilots.

## Audit round
- LESSON: the pilot's header counter is now a separate span (lessons 20 and 35). Rebuilding from the new pilot gave 12.6 px between counter and Detalle at 390; I only had to update my build step that rewrote the old `$('sample')` line, and use `branch: 'main'` on the edit slide (lesson 30) instead of replacing the status bar string.
- Also applied: cargo `demo-dev` (12 or fewer, lesson 36), non-breaking hyphen in `/wake‑on` of the `#via` line (lesson 37).
