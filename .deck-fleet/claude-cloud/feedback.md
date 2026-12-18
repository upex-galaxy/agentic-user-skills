CONFLICT: production "Este deck" card gave `~/.agents/skills/claude-cloud/how-it-works.<lang>.html`, an owner-machine path (the standard forbids machine paths). Replaced by "sits next to SKILL.md, in the skill folder".
CONFLICT: production counters ("1 de 7", "4 de 7") dropped from topic kickers; the player supplies slide numbers.
STANDARD: the standard has no frame for claude.ai/code. Added a `cloud` frame (settings rows and session rows with status chips) reusing `.rowline.testrow` and `.chip`; no new CSS. Chip regexes extended (STUCK, WAITING, DELIVERED, ✕) and `200` anchored as `\b200\b`.
LESSON: the pilot chip regex `/200/` turns any value containing "200" green (`7200000`). Detect: a green chip on a number. Fix: anchor with `\b200\b`.
LESSON: the pilot reader CSS styles no `ref-cols`, `ref-c2`, `ref-tt`, `ref-grad`, `ref-small`, `ref-dim`; those classes in new topics are inert (cards stack). Use only styled classes (`ref-kicker`, `ref-card`, `ref-chip`, `ref-mono`, `ref-notes`) or tables with thead.
LESSON: `meta` entries shown in frames (e.g. "Environment", "Session") are not translated by the player; localize them in the ES data.
DOUBT: the cover shows four harness logos though the skill drives `claude --cloud`; kept them because the skill installs at user level for any agent.
DOUBT: the Spanish README line about 5 to 8 slides is outdated (another unit updates it).
LESSON: when the kit pilot changes, locate the pilot sections by marker strings (`<body>`, first `<template id="doc`, `<script>`) and make every substitution fail loudly on a miss; line-number slices break silently.
NOTE: final audit applied LESSONS 12-39 by rebuilding from the updated pilot: chat window is a neutral `Chat` (title bar and hop labels), meta localized, edit frames use `branch: main` and real folders, tokens at most 13 characters, non-breaking hyphen in the implicit note, `example.com` instead of a `.test` domain.
