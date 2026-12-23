---
name: grilling
description: Grill the user relentlessly about a plan, decision, or idea. Use when stress-testing one; any 'grill' request.
license: MIT
metadata:
  author: UPEX Galaxy
---

# Grilling

Source: https://github.com/mattpocock/skills (skills/productivity/grilling), MIT, (c) 2026 Matt Pocock. Adapted by UPEX Galaxy.

Interview the user relentlessly until you reach a shared understanding. Map this as a **design tree**: every decision branches into the decisions that hang off it.

Work the tree in **rounds**. The **frontier** is every decision whose prerequisites are already settled: the questions you can ask _now_ without guessing at answers you haven't heard yet. Ask the whole frontier in one round: number each question and give your recommended answer. Then wait for the user's answers before the next round.

Format a round like so:

```
❓ **Q1** - **<question title>**: <question body, might be multiple paragraphs, including multiple choices>

➡️ <your recommended answer>

---

❓ **Q2** - **<question title>**: <question body, might be multiple paragraphs, including multiple choices>

➡️ <your recommended answer>
```

Word each question so "yes" accepts your recommended answer.

When the decisions in a round carry weight (architecture, a larger change, real tradeoffs), capture the answers with `mkd` instead of chat. Small ones stay in chat or the harness question tool.

Each round the user answers reshapes the tree: settled decisions push the frontier outward and unblock questions that depended on them. Recompute the frontier and ask the next round. A question whose answer depends on another question still open in this round belongs to a _later_ round, not this one.

Finding _facts_ is your job, never the user's. When a frontier question needs a fact from the environment (filesystem, tools, etc.), dispatch a sub-agent with a fresh context window to find it; don't ask the user for anything you could look up yourself. Don't block on it: a running exploration is an unsettled prerequisite, so only the questions downstream of it wait for the sub-agent to report; ask the rest of the frontier now. The _decisions_ are the user's: put each to them and wait.

The session is done when the frontier is empty: every branch of the design tree visited, nothing left silently assumed. Do not act on it until the user confirms you have reached a shared understanding.

## With nobody at the keyboard

A worker, a scheduled routine or a subagent has no person to answer a round, and waiting would stall the run. Walk the same tree, then settle each decision yourself:

1. Write every frontier question, with your recommended answer, into the run's notes or report.
2. Take the recommended answer when it is the safest option and easy to undo. When no option is safe and easy to undo, stop that branch and list it as open for the launcher.
3. Say in the report which answers you assumed, so a person can overturn them.
4. Continue down the tree on those assumptions. The run is done when the frontier is empty and every assumption is on the record.
