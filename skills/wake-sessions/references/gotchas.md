# Gotchas

Failures and surprises from real runs. Each carries the date it was seen and whether it was observed
once or reproduced. Orca behaviour changes between versions: check `orca skills get orca-cli` first.

## Resuming

| Seen | What happened | Do |
|---|---|---|
| 2026-12-03 | `orca terminal send` to a tab created seconds before failed with `agent_session_ownership_unknown` | create the tab with the command in it: `terminal create --command` worked |
| 2026-12-04 (once, Orca 1.4.281) | a sleeping tab came back by itself during a survey: another session had mailed it with `orchestration send`, and Orca relaunched `claude --resume` and typed the "you have a message" note. The `orca-cli` guide says a sleeping terminal agent cannot be messaged | treat mail to a sleeping tab as a resume: run the checks first, and survey again before resuming anything |
| 2026-12-04 (once, Orca 1.4.281) | `terminal send` without `--enter` to an asleep tab was accepted, and within seconds Orca opened a new shell and ran `claude --resume <id>` with its own flags. The typed text showed nowhere | type without `--enter`, read the screen, then decide. A send with `--enter` could submit the command to the agent as a prompt |
| 2026-12-04 (once, Orca 1.4.281) | after that wake, `orchestration send` answered "has typed text that is not sent yet; delivery is held" although the input box was empty. Ctrl+U released it and the mail arrived | read the `warnings` of the send; clear only text you typed |
| 2026-12-04 (Claude Code 2.1.336) | the resume line read `CLAUDE_CODE_EXPERIMENTAL_CODE_MODE=1 claude --resume <id>`, and the session said it resumes only with that mode on | copy the prefix with the command |

Not exercised yet: `orca worktree activate` as a way to wake sleeping agents.

## Mapping a tab to a session

| Seen (2026-12-04) | What happened | Do |
|---|---|---|
| Orca's ids | `orcaSessionId` in `orca agent list` is not the id `claude --resume` takes, and a sleeping agent may have none | take the Claude id from the resume line, the status bar, the registry or the transcript |
| Orca's state | `orca agent list` showed `done` for tabs whose process was gone and for tabs at an idle prompt | liveness comes from the process |
| Titles | a tab's title in Orca differed from the title in its transcript | a title alone is doubt |
| Resumed by name | a live process was running `claude --resume <name>`, with no id in its arguments | ownership is checked against the registry `sessions/<pid>.json` of every config dir, and arguments by id and by name |
| Picker | a tab sitting in `claude --resume` has a live process and a placeholder session with no transcript | it is a menu, not a loaded conversation |

## Messaging and aftermath

| Seen | What happened | Do |
|---|---|---|
| 2026-12-03 | the mailbox of a terminal session was lost when its tab was closed | copy replies into the map before closing |
| 2026-12-03 | a resumed session left a shared repository off `main` | read the checkout footer before and after |
| 2026-12-03 | a session sat stopped on a permission prompt and told nobody | silence means survey again |
