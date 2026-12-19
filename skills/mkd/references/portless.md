# Named local URLs with portless

## The rule for any local server

Any server an agent starts on this machine gets a name that says what it is, through
[portless](https://portless.sh): `http://<name>.localhost:1355/` instead of `http://localhost:4876/`.
Plain HTTP only. Never start or ask for TLS, never run `portless trust`, never use `sudo`, never
write `/etc/hosts`.

- Name it `<tool>-<what>`, for example `mkd-sprint-plan` or `docs-preview`.
- Register a server that picks its own port with `portless alias <name> <port>`, and remove the
  route with `portless alias --remove <name>` when the server stops. `portless <name> <cmd>` runs a
  dev server under a name and cleans up by itself.
- Attach to a proxy that already runs. If the proxy is down or `portless` is missing, serve on
  plain loopback and say so in one line; do not start the proxy from a tool.
- Print both URLs. Safari and some CLIs do not resolve `*.localhost` without a hosts entry, so the
  loopback URL is the fallback.

## Start the proxy once (the person runs this)

```bash
npm install -g portless          # no postinstall script, no dependencies
PORTLESS_SYNC_HOSTS=0 portless proxy start --unprivileged -p 1355 --no-tls
portless proxy stop              # when you want it gone
```

What each flag does, from the official docs (`commands.mdx`, "Proxy control" and "Unprivileged
mode"; `configuration.mdx`, environment variables):

| Flag | Effect |
| --- | --- |
| `--no-tls` | Plain HTTP. No certificate authority goes into the system trust store, so no Keychain prompt. |
| `-p 1355` | A port above 1024 needs no root. The default ports (443, or 80 with `--no-tls`) make portless "auto-elevate with sudo". |
| `--unprivileged` | "Never asks for `sudo`", "never writes the hosts file", accepts loopback peers only. It is remembered for later starts. |
| `PORTLESS_SYNC_HOSTS=0` | Turns off the `/etc/hosts` sync, which is on by default. |

Measured on macOS with portless 0.19.0: the proxy listened on `*:1355`, logged "unprivileged,
loopback peers only", and refused a request from the LAN address. The docs on `main` describe a
loopback-only bind for ports of 1024 and above; 0.19.0 still binds the wildcard and filters peers.
With the macOS application firewall on, a wildcard bind can show an "allow incoming connections"
prompt for Node; it asks for no password.

The proxy is a single idle Node process and is meant to stay up between runs. State lives in
`~/.portless/` (`routes.json`, `proxy.pid`, `proxy.log`).

## Linux, WSL and Windows

The same commands work: `npm install -g portless` and the `proxy start` line above. Port 1355 needs
no root on any of them. Chrome, Edge and Firefox resolve `*.localhost` to loopback on every system;
on Windows, run the commands in PowerShell with `$env:PORTLESS_SYNC_HOSTS = "0"` first.

## What mkd does with it

In the served modes (Orca flow and `--wait`), after the deck binds its loopback port, the CLI:

1. Runs `portless get mkd-<name> --no-worktree` to compose the URL. It refuses an `https:` URL.
2. Sends one GET to that URL. No answer means the proxy is down: plain loopback, one warning.
3. Runs `portless alias mkd-<name> <port>`, then checks that the name serves the deck page.
4. Opens and prints the named URL, plus the loopback URL as a fallback line.
5. Removes the route on every exit: submit, timeout, Ctrl-C, SIGTERM.

Every spawn has stdin closed and `PORTLESS_SYNC_HOSTS=0`. `--no-portless` skips all of it. A run
killed with `kill -9` leaves its alias behind; the next run of the same deck replaces it, or remove
it with `portless alias --remove mkd-<name>`.
