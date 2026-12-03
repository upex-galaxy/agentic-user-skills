# Where to render: this machine or a cloud session

A release demo records a real web and renders a long, sharp video: it is heavy. Before `record`, ask once where it runs, with your harness's question tool. Record and render in the same place: the clips weigh hundreds of MB and are never moved.

| Option | Pick it when |
|---|---|
| This machine | a full Chrome is installed (`check` works and `export` does not refuse it), more than 10 GB are free, and the preview URL answers from here |
| Claude Code cloud (`claude --cloud`, skill `claude-cloud`) | the video is long, this machine is short on disk, or several demos run in parallel |
| Codex cloud (`codex cloud exec`) | the project already runs there; check first that its image has a full Chrome |

## The render pack

Everything a cloud session needs travels in `<dir>/render-pack/`, written by `pack <dir>`. It holds no secret.

```
render-pack/
  RENDER.md       the brief: exact commands, the gate, where to deliver
  demo.json       the criteria (secrets only as env var NAMES)
  flows/*.json    one flow per criterion
  scene.js        the montage, when it already exists
  explain.json    preset, sound and voice
  voice/          narration clips generated here, when the voice is ElevenLabs
```

## The cloud environment

Set these once per project, in the environment the session uses:

- **Setup script:** Bun, a full Chrome or Chromium (the Playwright headless shell is refused by `export`), and the skill. The default image already has Bun and Chrome, and an account with the `upex-skills` plugin gets `explain` from it; otherwise add `bunx skills add upex-galaxy/agentic-user-skills --skill explain -g`.
- **Network:** the Trusted list covers package registries and GitHub, not your preview host. Use a Custom list that adds the preview domain (for Vercel previews, the project's `*.vercel.app` host).
- **Variables:** every env var name `demo.json` and the flows use (test accounts, the Vercel protection bypass token). Values live in the environment, never in the pack.
- **Voice:** a session started from the terminal has no claude.ai connectors. With ElevenLabs, generate the clips here before packing (they travel in `voice/`), or wake the session from the web UI as `claude-cloud` explains. Kokoro needs a 2 GB install: avoid it in the cloud.

## Chrome runs without its sandbox there

A cloud session runs as root, and Chrome does not start as root with its sandbox on, so `explain` adds `--no-sandbox` (root with `CLAUDE_CODE_REMOTE=true` only). `record` then opens your preview, and every third-party script it loads, with no browser sandbox: a Chrome flaw in one of them reaches the VM, including the env vars that hold test accounts and the bypass token. Record in the cloud only a preview you trust, with test credentials. Otherwise record on this machine as a normal user.

## What differs in a cloud export

Measured on the default Claude Code cloud image: `export` writes limited-range `yuv420p`, converting each frame in the page (a 19 s video took 21 s). Its Chrome has no AAC encoder, so a video with sound carries Opus, which QuickTime may not play. Fine grid lines and glows come out softer than from macOS at the same bitrate.

## Delivery from the cloud

The MP4 never comes back through git and never goes into a pull request as a file. The session runs `deliver` and publishes from inside the VM as [delivery.md](delivery.md) says (Loom through its MCP when the session has the connector; a Claude artifact from a cloud session is untested), then `receipt`. What comes back is text: the receipt, `evidence.md` and the verdicts.

## With nobody at the keyboard

A worker asks its conductor where to render. With nobody to ask, write the render pack, do not record or render, and say so in the report.
