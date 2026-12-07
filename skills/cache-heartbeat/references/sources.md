# Sources behind cache-heartbeat (checked 2026-12-04)

## Claude Code cache lifetime

- On a subscription within plan usage, the main conversation requests the one-hour TTL; on usage credits, an API key or a cloud provider it gets five minutes unless `promptCacheTtl` says otherwise. Each request that hits the cache resets the timer. https://code.claude.com/docs/en/prompt-caching#cache-lifetime
- The lifetime is measured from the start of the request; time spent streaming counts against it. Every tool call is a new request, so it renews the cache too. https://platform.claude.com/docs/en/build-with-claude/prompt-caching
- `/usage` shows a `Prompt cache (main)` line: requests, share from cache, misses, warm or cold. https://code.claude.com/docs/en/costs#prompt-cache-statistics
- Idle compaction: on by default for one-hour-TTL conversations above 200k tokens; after about an hour idle it compacts before the cache expires. https://code.claude.com/docs/en/settings-reference (`idleCompaction`)

## Hooks

- `asyncRewake: true` runs a command hook in the background and wakes Claude on exit code 2, even when the session is idle; stderr is shown as a system reminder. Its `timeout` is enforced (default 600 s). https://code.claude.com/docs/en/hooks#run-hooks-in-the-background
- Stop, UserPromptSubmit, SessionStart, SessionEnd and Notification (`idle_prompt`) are the relevant events; all receive `session_id`, `cwd` and `transcript_path`. https://code.claude.com/docs/en/hooks
- Observed with v2.1.337: the rewake turn also fires `UserPromptSubmit` with the hook text in `prompt`, and a half-typed draft survives it.

## Other harnesses

- OpenAI (Codex): GPT-5.6 and later keep a cache at least 30 minutes by default (12 h optional), write 1.25x (2.5x for 12 h), read 0.1x; earlier models default to 24 h retention for organizations without ZDR since May 2026. https://developers.openai.com/api/docs/guides/prompt-caching
- Gemini 4 (Antigravity): implicit caching only, best effort up to 24 h in RAM plus 12 h on SSD, 95% discount, no storage fee; Google states keep-alive requests do not guarantee retention. Explicit caches on Gemini 3 and 2.5 default to a one-hour TTL and bill storage. https://aistudio.google.com/docs/caching
- OpenCode: marks Anthropic `cache_control` without a TTL (five minutes) and has no setting for one hour. https://github.com/klaveren/opencode-cache-ttl

## Keepalive and plan limits

- claude-code-cache-keepalive pings every 4 minutes for the five-minute TTL and warns that on Pro/Max "quota is gated by request count", so it makes things worse there. https://github.com/yujiachen-y/claude-code-cache-keepalive
- Measurements contradict the request-count claim: cache reads weigh about 0.1x of input against the 5-hour window in three datasets (https://github.com/anthropics/claude-code/issues/45756), about zero in another (https://github.com/cwy433-png/claude-quota-meter); one Max user found 20 pings cost the same as one re-cache (https://github.com/anthropics/claude-code/issues/87646). Anthropic does not publish the formula (https://aicost.tools/blog/claude-code-cache-misses-usage-limits/).

## The numbers cache-heartbeat is built on

One hourly ping reads the context at 0.1x and writes a few hundred new tokens; one rewrite writes the whole context at 2x. Measured in the test session (54k context): a ping read 54k and wrote about 275 tokens with 4 output tokens.
