# feedback: agent-cloud

## LESSON
- LESSON: the first command of the unit (`git clone ... /tmp/kit .`) failed because of a trailing "." typed after the URL; detect it by the git usage text and clone again without it.
- LESSON: a router skill with no scripts has no folder to explore. Remove the "Ver archivos" button, its `#files` dialog and the two JS lines (`$('browse')`, `$('dismiss')`) together with the `n === 2` focus guard, or the script throws on load. Check: `review.cjs` reports no `pageerror`.
- LESSON: a tree with only siblings needs `.tree div:last-child { margin-left: 2.65rem }`; the base margin of 5.3rem nests the last row under the previous one.
- LESSON: start a new deck from the sibling deck already rebuilt in the same repo (here `docs/deck-claude-cloud`), not from the pilot: it brings neutral Chat, tuteo and the phone fixes, and only data and a few frames change.

## CONFLICT
- None: there was no production deck for this skill.

## STANDARD
- STANDARD: the table of a router skill is the tool. A new `compare` frame shows one row of the SKILL.md table per Next, with the three options listed and the one the row points to highlighted. It stands in for the Jira/board frames.
- STANDARD: Chat to Chat hops inside one phase (three consecutive chat slides) print `same` in `hop.cjs` and show no token. I kept them as chat because the content is a conversation with the same agent; a cargo is set on each anyway.

## DOUBT
- DOUBT: the terminal outputs of phase 2 (`claude --cloud`, `agy usage`, `agy --remote-agent`) are short illustrative lines built from the SKILL.md table, not captured output; the window says EJEMPLO. Ely may prefer to drop the first two commands if exact output matters.
- DOUBT: `README.md` lists `agent-cloud` without a deck link, and `AGENTS.md` section 7 does not list the skill; I did not touch either (rule: only deck files). One index line may be wanted.
- DOUBT: the skill states a smoke-run date (2026-12-07) in the table; the deck repeats it as "pruebas de humo del 2026-12-07".
