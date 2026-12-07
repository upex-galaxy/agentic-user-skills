# Rescue brief: the ten sections

Write the brief into `rescue.md` (step 4.3 of the skill). Everything cited is on disk; paths are absolute; every claim is tagged `read` or `predicted`; live state is `PERISHABLE` with its date and re-verify command. If the project has its own `session-handoff` skill, follow its template and capture contract instead: the sections below are the same shape.

| § | Section | Holds |
|---|---|---|
| 0 | First task | One task: the owner's intent, quoted where they stated criteria; what done looks like and what happens right after. |
| 1 | Identity and authority | Owner and what they delegated or reserved; harness, worktree and session label; commit trailers; git and push policy; anything the owner said once and will not repeat, verbatim. |
| 2 | What was built | One paragraph per unit of work: SHAs, PR numbers, deployment ids, paths. Pushed vs local, merged vs open, deployed vs only built. Key tool results live here. |
| 3 | Decisions and why | Table: decision, alternatives rejected, why, decided by (owner or delegated session). |
| 4 | Gotchas | Observations, each tagged `read` or `predicted`, with the version or date it holds for. |
| 5 | Skills, tools, MCPs | Which ones the old session used, and whether the successor should load them. |
| 6 | Files to read, in order | The packet itself, then each file with what it is and which sections matter. |
| 7 | Live state you inherit | `PERISHABLE` items with ids and the exact re-verify command, and what to do with each outcome. |
| 8 | Pending work, in priority order | Split: decided by the owner (with the exact next step) and awaiting an owner decision (options and a recommendation). |
| 9 | Conventions | Standing preferences: language, how decisions are presented, what gets announced, delegation, memory protocol. |
