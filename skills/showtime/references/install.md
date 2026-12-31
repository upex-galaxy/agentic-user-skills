# Install and update

The preflight script sits beside this file, in `../scripts/ensure-showtime.mjs`.
It needs Node 18 or later, or Bun (`bun <skill-dir>/scripts/ensure-showtime.mjs`).

## What it does

| Command | Effect |
| --- | --- |
| `node <skill-dir>/scripts/ensure-showtime.mjs` | Changes nothing. Looks in `PATH` and `~/.local/bin`, runs `doctor --json` |
| `... --install` | Downloads the pinned release binary, checks the SHA-256 written in the script, runs `doctor`, installs to `~/.local/bin` |

It prints one JSON object. Exit code 0 means `path` is usable.

| `status` | Meaning |
| --- | --- |
| `ready` | Use `path` |
| `installed` | Use `path`. `previous` names the backup of the replaced binary |
| `missing`, `outdated` | Ask the learner, then run `--install` |
| `unsupported` | No release binary for this platform. Build from source |
| `error` | Report `error`. HTTP 404 means the release is not published yet |

No `sudo`, and no shell profile is edited. If `onPath` is false, say so in one
line and keep using the absolute `path`.

## Without Node or Bun

Download your binary, the installer and `SHA256SUMS` from
<https://github.com/upex-galaxy/showtime/releases/tag/v0.5.0>. Ask the learner
for the same "yes" first: the binaries are unsigned. Then pass the installer the
file and its digest:

```sh
sh install.sh showtime-x86_64-unknown-linux-musl SHA256
```

```powershell
.\install.ps1 showtime-x86_64-pc-windows-msvc.exe SHA256
```

| System | Asset |
| --- | --- |
| macOS, Apple silicon / Intel | `showtime-aarch64-apple-darwin` / `showtime-x86_64-apple-darwin` |
| Linux and WSL, x64 / arm64 | `showtime-x86_64-unknown-linux-musl` / `showtime-aarch64-unknown-linux-musl` |
| Windows, x64 / arm64 | `showtime-x86_64-pc-windows-msvc.exe` / `showtime-aarch64-pc-windows-msvc.exe` |

## Other cases

- **Build from source** (Rust stable and a C toolchain, MSVC build tools on
  Windows): `cargo install --locked --git https://github.com/upex-galaxy/showtime --tag v0.5.0`.
- **Cloud or remote session**: the server listens on that machine only, so the
  learner's local browser cannot reach it. Teach from a specialist on the
  learner's machine. Never tunnel the board.
- **WSL** needs a browser that can reach its loopback.
- **Never** install a same-name package from a registry.
