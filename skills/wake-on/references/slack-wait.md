# Waiting for a Slack reply

`scripts/slack-wait.ts` reads one Slack conversation with a Slack **user token** and reports what one person
writes there. It never posts. Polling the conversation through a Slack MCP from the session spends model tokens
on every check. This script runs in the background with no model involved, and the session wakes only when the
person answers.

Two ways to use it:

| Way | When | How it ends |
|---|---|---|
| `slack-reply` preset | the normal case: a watch that survives restarts and wakes the session through `wake` | each message is a `SLACK REPLY` event (an edit is `SLACK EDITED`); stop the watch once you have the answer |
| the script alone, as a background Bash call | a one-off wait with no watch to manage | the process exits, and its exit code says why |

## With the preset

```bash
WO=<skill-dir>/scripts/wake-on.sh
bash $WO start slack-reply ask-ana CHANNEL=D0123ABCD FROM=U0456EFGH            # a DM or a channel
bash $WO start slack-reply ask-ana CHANNEL=C0123ABCD FROM=U0456EFGH THREAD=1796684225.079689   # one thread
bash $WO wake ask-ana      # background call; returns with the reply
bash $WO stop ask-ana      # once the answer is in
```

`FROM` is the person's Slack user id, not `USER`, which would overwrite the login name the token cache uses.
Only messages after the moment of `start` count (`OLDEST` overrides that with a Slack ts). The start point is
saved with the watch, so a restart reports what was written while the watcher was down. `INTERVAL` defaults
to 60 seconds and cannot go under 30.

`start` checks the token before it starts anything: with no token, or one Slack refuses, it fails and prints
the reason.

## The script alone

```bash
bun <skill-dir>/scripts/slack-wait.ts --channel D0123ABCD --user U0456EFGH --interval 60 --max-wait 7000
```

| Flag | Meaning |
|---|---|
| `--channel` | conversation id: `C…` channel, `G…` private channel, `D…` DM. Required |
| `--user` | Slack user id whose message ends the wait. Required |
| `--thread` | the parent message ts: poll that thread's replies instead of the conversation |
| `--oldest` | only messages after this ts. Default: now |
| `--interval` | seconds between polls, 30 or more. Default 60 |
| `--max-wait` | give up after this many seconds. Default 7000 |

| Exit | Meaning | What to do |
|---|---|---|
| 0 | a message arrived; one `ts<TAB>user<TAB>text` line per message | read it and go on |
| 2 | 10 polls failed in a row (network, a Slack error) | check the network, run it again |
| 3 | no token, or Slack refused it or the conversation (`invalid_auth`, `missing_scope`, `channel_not_found`) | the setup below |
| 4 | `--max-wait` passed with no message | run it again with the `--oldest` it printed |
| 64 | bad arguments | read the message |

To find the ids, open the conversation in Slack: the channel id is the last part of its link, and a person's
member id is in their profile, under the "more" menu.

## Setup, once per person

1. **Create the app.** At <https://api.slack.com/apps>, choose *Create New App*, then *From a manifest*, pick the
   workspace and paste:

   ```yaml
   display_information:
     name: History reader
   oauth_config:
     scopes:
       user:
         - channels:history
         - groups:history
         - im:history
         - mpim:history
   settings:
     org_deploy_enabled: false
     socket_mode_enabled: false
     token_rotation_enabled: false
   ```

   Only user scopes, and only reads. The token sees what you can already see in Slack, nothing more.
2. **Install it** from the app's *Install App* page. Any member can install an app unless the workspace
   restricts installs; then the page offers to send a request to an admin.
3. **Store the token.** The install shows a *User OAuth Token* that starts with `xoxp-`. Save it in your secret
   manager right away and do not paste it into a chat, a file or a command line
   (see the `secret-management` skill).

## Where the token comes from

First found wins, and the value is never printed:

1. `SLACK_USER_TOKEN` in the environment. Cloud sessions, CI and Windows use this.
2. A cached copy in the operating system's secret store, under the service name `wake-on-slack-user-token`.
   Reading it never prompts, so an unattended wait is never stuck behind a secret manager's approval dialog.

Fill the cache once per machine, and again after the token is rotated:

```bash
# Any manager: pipe the token in, so it never lands in an argument or the shell history
op read "op://<vault>/<item>/credential" | bun <skill-dir>/scripts/slack-wait.ts --cache-token

# Or name the command once and let the script run it
SLACK_USER_TOKEN_CMD='op read "op://<vault>/<item>/credential"' bun <skill-dir>/scripts/slack-wait.ts --cache-token

bun <skill-dir>/scripts/slack-wait.ts --check        # token found and accepted?
bun <skill-dir>/scripts/slack-wait.ts --clear-token  # drop the cached copy
```

| System | Cache | Notes |
|---|---|---|
| macOS | login Keychain, through `security` | `security` takes the value as an argument, visible to your own user's `ps` for the moment the write runs |
| Linux, WSL with a desktop | Secret Service (GNOME Keyring, KWallet) through `secret-tool` (package `libsecret-tools` or `libsecret`) | needs a running secret service; a headless server usually has none |
| Windows, headless Linux, cloud | none | export `SLACK_USER_TOKEN` from your secret manager for the session, for example `op run --env-file=...` or a cloud environment secret |

`SLACK_WAIT_STORE=off` skips the cache. `SLACK_API_URL` points the script at another API base; the tests use
it for a fake Slack on loopback.

## Limits

- One page per poll: up to 200 messages for an app installed only in its own workspace, which Slack treats as
  an internal app. In a very busy channel, prefer `THREAD` or a DM.
- An app distributed to other workspaces outside the Slack Marketplace gets 1 history call a minute and at most
  15 messages per call (Slack's rate-limit change of 2025-05-29). Keep the app internal, or keep `INTERVAL` at
  60 or more and use `THREAD` or a DM. A 429 makes the script wait the time Slack asks for.
- Reactions are not messages, so an emoji reply does not wake the session.
