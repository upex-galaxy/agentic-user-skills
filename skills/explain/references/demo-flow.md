# demo.json, flows and clips

The inputs of a release demo and what `record` writes. The loop that uses them is in [release-demo.md](release-demo.md).

## demo.json

Lives in the explainer folder (`~/explainers/<yyyy-mm-dd>-<slug>/demo.json`). Paths in it are relative to that folder. `demo <dir>` validates it and names the field of every error.

| Field | Content |
|---|---|
| `title` | the release, as the owner names it |
| `lang` | `es` or `en`: on-screen labels and the voice |
| `intent` | one sentence: what the release lets a user do |
| `sources` | where the criteria and facts come from: the ticket, the PRD, the PR. Illustrative content says so |
| `url` | the preview's base URL; a relative path becomes a `file://` URL (the bundled example uses this) |
| `viewport` | optional `{ w, h, dpr }`; default 1440 x 900 at dpr 2, which keeps a 2x zoom sharp |
| `preset` | optional; default `studio` |
| `commit`, `repo` | the SHA deployed on the preview (7 to 40 hex) and `owner/name`. Every clip records them, `demo` refuses a clip of another commit, and the delivery receipt carries them. Without `commit` the video cannot be tied to a pull request commit |
| `auth` | optional `{ headersEnv: { "<header>": "<ENV_NAME>" }, storage: "<file>" }` |
| `intro`, `outro` | optional `{ say }` |
| `criteria` | 1 to 8 criteria, in the order the video shows them. More than 8: two videos |

Each criterion:

| Field | Content |
|---|---|
| `id` | letters, digits, `_` and `-`; also the clip name and the scene name (`intro` and `outro` are taken) |
| `text` | the criterion copied literally from its source. The video shows it and the coverage verifier compares it |
| `title` | 2 to 6 words for the heading |
| `flow` | the flow file that shows it |
| `say` | optional narration: a string or beats, as in [audio.md](audio.md). A beat may carry `on`: `start`, `click[:N]`, `fill[:N]`, `select[:N]`, `backstage` or `proof` (N counts that criterion's events of that kind from 1); it then starts 0.3 s before that event, and the footage holds still when the previous beat is still speaking |
| `backstage` | optional `{ what, source, steps }`: what happens out of sight (a payment, a webhook, an n8n workflow, a database write), the file or doc that proves it, and 2 to 5 short step labels for the diagram |

**Secrets never go in demo.json or a flow.** A field whose key looks like a credential (password, secret, token, apikey) must hold an environment variable NAME, or validation fails without printing the value. Test accounts and the preview's protection bypass token live in the environment or a secret manager (skill `secret-management`).

## Flows

One JSON file per criterion, `{ "steps": [...], "headersEnv"?: {...}, "storage"?: "<file>" }`. `record` runs the steps in a real Chrome and records the page. Start every flow with a `chapter` and end it with a `proof`.

| Step | Fields | Records |
|---|---|---|
| `goto` | `url` (relative to the base URL) | a navigation |
| `click`, `hover` | `target` | the target's rect and the point clicked |
| `fill` | `target`, `value` or `valueEnv` | typed one character at a time, so it reads as typing |
| `type` | `text` or `textEnv` | typed into the focused element |
| `press` | `key` (`Enter`, `Tab`, `Escape`, `Backspace`, `Delete`, arrows) | |
| `select` | `target`, `value` | |
| `scroll` | `y` or `target` | |
| `waitFor` | `target`, `text`, `url`, `idle: true` or `ms`; `timeout`; `keep` | a wait: the montage compresses it unless `keep: true` |
| `chapter` | `id`, `label` | the start of the criterion |
| `proof` | `target`, `label`; `exact: false` to allow a partial text match | the moment and the place that prove the criterion: the montage zooms there and stamps it. A proof's `text`, `label`, `name` and `placeholder` match the whole trimmed text, case-sensitive, so "Inscrito" never passes on "No inscrito" |
| `backstage`, `backstage-end` | `id`, `what` | the window the montage blurs to draw the backstage diagram |
| `pause` | `ms` | a held moment, so the result can be read |

**Every criterion records in a fresh browser.** Nothing carries over from the previous flow: a criterion that needs a signed-in user or earlier data starts from a `storage` file with that state (the example's `ac2` and `ac3` do), or performs the steps itself. The verifiers catch a page that shows "Iniciar sesión" right after a login chapter.

A `target` has exactly one locator: `testid`, `role` (with `name`), `text` (`exact`), `label`, `placeholder` or `css`, plus an optional `nth`. Prefer `testid`, then `role` with `name`. To find them, open the preview with `playwright-cli` (`snapshot`, `generate-locator`) before writing the flow.

A value typed from `valueEnv`/`textEnv` or into a password field is stored as `••••••`, and so is every cookie and localStorage value of the flow's `storage` file. The frames still show what the page shows: `valueEnv`/`textEnv` into a field that is not `type=password` fails the step unless it sets `visibleSecret: true`. A login that needs OAuth, a magic link or 2FA uses a `storage` file (Playwright storageState) saved once by a person with the `playwright-profiles` skill.

## Clips

`record` writes `<dir>/footage/<clip>/clip.json` and `frames/*.jpg`: the screencast as JPEG frames at the viewport times dpr (2880 x 1800 by default), at most 30 per second and only when the page changes, with every step, wait, chapter, proof, backstage window, navigation and app error in `events` (clip seconds, CSS pixels). A clip weighs about 7 MB per second of motion.

`clip.json` also records `flowHash` (a hash of the flow as recorded, merged with `demo.json`'s auth, plus the storage file's bytes and the viewport), `baseUrl`, `recordedAt` and `storage` (the saved-state file it started from). Changing the flow, the auth, the storage file or the viewport makes the clip stale, and so does recording it with `--flow` outside the demo. Starting a recording deletes the clip's old folder and its `.fail.png`, so a failed run never leaves an old clip behind. A file: URL is stored as its last two path parts, never the machine's folders.

A failing step stops the recording, names the step (`step 4 (click testid=enroll-button): timed out ...`), saves `<dir>/footage/<clip>.fail.png` and leaves no partial clip. Console errors, exceptions and every HTTP answer of 400 or more during a recording are `error` events (with `status`). A demo never hides a failing app: exceptions, console errors and 5xx make `demo` fail; `--allow-app-errors` lets it go on and marks that criterion "Revisar" instead of "Cumple"; 4xx answers are listed in `evidence.md` as warnings. Cross-site iframes and workers report their errors too.

After the last step the video ends, and `record` waits up to 10 s for the app to answer the fetch, XHR and page loads it still has open to its own site; errors that arrive then count. A request made after the first `click`, `fill`, `type`, `press` or `select` and still unanswered at the cap is a `pending` error, worded in the video's `lang`, and blocks `demo` like an exception. Not waited for: event streams and websockets (response headers settle a request), beacons, assets, other sites, and a call that repeats after that first input one made before it (same method and path, as a poll does). A long poll first opened after an input is reported as `pending`.

**What a clean clip does not prove**: a 4xx is only a warning; popups and new tabs are not observed; an error that no open request leads to (a timer) is missed once the recording ends; a hung request from page load, from another site or repeating a load call is not reported; and a `proof` that matches no content (a bare container, a result covered by an overlay) passes, so only the verifiers can catch it.
