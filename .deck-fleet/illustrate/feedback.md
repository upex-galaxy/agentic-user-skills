# Feedback: illustrate

## LESSON
LESSON: Generating both decks from one Python data file with `re.subn` asserts (n == 1) worked first time: ES/EN parity true and no quoting bugs. Detect: the review tool prints parity. Fix: build from the pilot, never patch output.
LESSON: A new frame kind (`page`, a built page in a browser) is easy to add as a `case` in `screenFor` before `case 'form'`; use `.field`, `.chip` and an inline flex row, escape with `escapeText`, and keep the headline off `.target` when another element carries the pointer. A bare headline plus caption looks empty at 1440: show options or a diagram row.
LESSON: A tree with more than five rows needs the `:after` connector rule widened (`nth-child(n + 2):nth-child(-n + <rows-2>)`), with the last row a real child.

## CONFLICT
CONFLICT: none. There is no production deck for this skill. The real CLI uses `new <slug> --format scroll` and `check <index.html>`, and the Detail topics follow the CLI usage text.

## STANDARD
STANDARD: No verified caller exists for the implicit line (no other skill names illustrate). The note says another session can trigger it by delegating with a brief, which `isolated-run.md` describes.
STANDARD: Unused pilot frames (jira, gh, db...) keep their QA-only strings (`DEMO`, `QA`) as dead code since no slide uses them; used strings (status-bar branch, terminal prompt regex, chip regex) were replaced.

## DOUBT
DOUBT: The ES Detail topics mention the characters ¿ and ¡ only to state the "never use them" rule (copied from the skill). Remove those mentions if the repo check forbids the characters anywhere in the file.
DOUBT: The repo README bullet about deck length (5 to 8 slides) is ignored per the brief; this deck has 21 slides.
