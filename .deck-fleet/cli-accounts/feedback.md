# Feedback: cli-accounts

## LESSON
- LESSON: A `<` inside a `chat` frame or a caption is parsed as HTML (those strings go to `innerHTML` without escaping), so a placeholder like `<work-dir>` vanishes. Detect it by searching chat and caption strings for `<`. Fix it with `&lt;`...`&gt;`, or keep the placeholder in `term` and `edit` frames, which escape their text.
- LESSON: A hyphenated skill name in the cover's `#via` line can break across lines (`wake-` / `sessions`). Detect it in the implicit state at 1440 and 390. Fix it with U+2011 (non-breaking hyphen) in that string only.
- LESSON: A build script that regex-replaces the pilot's data blocks works well for ES and EN together, but `re.sub` with a string replacement that contains `\1` must use a function, or the group is written literally. Keep ES and EN as `(es, en)` pairs in one source so slide counts, routes and answers cannot drift.

## CONFLICT
- CONFLICT: The production "Este deck" line pointed at an install path on the owner's machine (`~/.agents/skills/cli-accounts/how-it-works.<lang>.html`). Replaced in the Detail topic "Cuidado con el proceso" by "how-it-works.<lang>.html, junto a SKILL.md / next to SKILL.md" (lesson 16).
- CONFLICT: SKILL.md says "link a new user skill from `~/.agents/skills/` into ..." (Traps). In the new topic "Trampas" it reads "from the user skills folder" so the deck carries no machine path; the rest of that trap is unchanged.
- CONFLICT: The production deck's Setup slide did not list the default paths of the four keys (`~/Desktop/...`); the new topic "Primera vez" lists key, placeholder and meaning only, and points to `audit.sh --config` for the defaults, for the same reason.

## STANDARD
- STANDARD: The skill has no in-repo callers that invoke it by name; its only verified entry besides the person is the routing table of `wake-sessions` ("which account a folder uses"). The invocation slide names that as "Otra skill / Another skill", and `cli-expertise` and `secret-management` appear only as neighbours that defer, not as callers.
- STANDARD: The terminal frames' prefix regex (`❯` for commands) was widened to `bash`, `direnv`, `gh`, `mkdir`, `echo`, `printenv`, `command` and `GH_`; the failure colour now also matches `FAIL` (the real `audit.sh` prefix). The editor keyword list gained `export`, `source_env`, `source_up`, and its status bar says `main` instead of the pilot's `qa`.
- STANDARD: No new frame was needed. The audit loop (FAIL, `direnv allow`, ok) is three steps in one `term` frame, so the checkpoint-worthy decision (a blocked `.envrc`) stays visible.

## DOUBT
- DOUBT: Ely, the README still says decks are "5 to 8 slides"; this one has 25 like the pilots (the brief says that update runs elsewhere).
- DOUBT: Unused frame code of the pilot (`jira`, `xray`, `board`, `gh`, `diff`, `db`, `form`, `save`, `web`) is still inside `screenFor`. It never renders here; removing it would shrink the file by about 6 KB but diverges from the pilot player. Left as is.
