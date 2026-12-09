---
name: agent-cloud
description: 'Pick which cloud runs a task: Claude Code cloud, Codex Cloud or Antigravity Remote (Neon). Use when a task should run in the cloud and more than one of them is set up, or when asked which cloud to use. Not for: running one of them (use `claude-cloud`, `codex-cloud`, `antigravity-cloud`), a local worker fleet (`agent-orchestration`). Spanish triggers: "qué nube uso", "Claude, Codex o Antigravity en la nube".'
license: MIT
metadata:
  author: UPEX Galaxy
---

# agent-cloud: which cloud for this task

Router only. Pick one row, then load that skill. Figures are from smoke runs on 2026-12-07 (read-only review prompts); re-measure before trusting them for heavy work.

| | Claude Code cloud | Codex Cloud | Antigravity Remote |
|---|---|---|---|
| Skill | `claude-cloud` | `codex-cloud` | `antigravity-cloud` |
| Launch from the CLI | yes (`claude --cloud`), fleets too | **no**: the CLI cannot see the environment, web app only | interactive only (`agy --remote-agent`, no `--print`) |
| Model | Claude (strongest default) | GPT-class Codex | Gemini 4 Neon, close to Opus |
| Cost control | account plan | no meter found, not measured | `agy usage`: Gemini weekly and 5-hour window, limited |
| Internet | per environment (Limited or Full) | off by default, allowlist | global rules only, no per-project switch |
| Variables | field, network secrets, 1Password | field (`BASH_*` rejected), "Secret" type | per-project, one at a time, network secrets |
| Setup | script you write | Codex writes it from an onboarding chat | script you write |
| Typical read-only review | not remeasured here | 43 s to 2m08s | 79 s small repo, 235 to 506 s first run on a real one |

## Pick

1. **Needs automation, a fleet or an unattended launch:** Claude Code cloud. It is the only one with a scriptable CLI launch.
2. **A deep task where model strength matters and Neon quota is available:** Antigravity (run `agy usage` first). Keep Neon for work that needs it.
3. **A second opinion, or a task that must be cheap to start and the person drives it from the web app:** Codex Cloud.
4. **Two clouds agree:** for an audit or review, running the same prompt on two clouds gave consistent, mostly complementary findings (webapp paid-content review). Verify cited lines either way.

## Always, for all three

- Heavy outputs stay in the cloud; only light results come back.
- GitHub authorization on both Codex and Antigravity was account-wide: narrow it before using a production repo.
- The service-account token and any plain variable are readable by the agent in the cloud. Development scope only, never production keys.
- Not verified: Codex usage, mobile use of Codex and Antigravity, Linux and Windows for any clipboard step.
