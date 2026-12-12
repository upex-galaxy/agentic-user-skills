# Isolated run: the page is built away from your main session

Use it when the main session should stay light: a long source, several pages, or work that waits on a person. The main session writes a brief and launches one executor that loads only `illustrate`, builds the page, runs `finalize`, and returns three lines. The main session never opens the page, its screenshots or the receipt: a failure comes back in the three lines.

## Pick the executor

| Page | Executor |
|---|---|
| Up to 6 screens, source under about 15 KB | A subagent of your harness, started with its own subagent tool |
| More screens or more source, or the work will take long | A worker session (Orca: the `agent-orchestration` skill) with the same brief |

## Brief template

The executor has no other context and nobody to ask: the brief carries every field.

```text
Build one illustrate page. Load only the illustrate skill.
topic:        <one sentence: what the reader must understand or decide>
audience:     me | team | other   (who reads it; default other)
mission:      <what they can do or explain afterwards>
language:     <en | es | ...>
look:         <executive | developer | mentor | playful | editorial | folio | hologram | all (gallery), or "your choice">
sources:      <paths or links to read; every number must come from them or be marked invented>
must include: <facts, names or numbers that cannot be missing>
form:         <optional: a form from references/forms.md; else run guide>
deadline:     <optional>
Steps: guide, new --form, write page.js, finalize. Repair from the receipt (two passes at most), then stop.
Return exactly three lines: (1) the absolute path of index.html; (2) the form chosen and why, in one sentence; (3) what was not verified or is still a finding.
```

## The executor

1. Read the brief. A missing field takes its default (audience `other`, look `your choice`); say so on line 3 of the answer.
2. Follow the loop in `SKILL.md`: `guide`, `new --form`, write `page.js`.
3. Run `finalize`. Done when its receipt has `ok: true`. Fix every error finding by its `fix` text; two repair passes at most, then report what remains.
4. Answer with the three lines and nothing else.

## With nobody at the keyboard

A question the brief does not answer is not asked: take the safest default, name it on line 3, continue. Never wait for a person.
