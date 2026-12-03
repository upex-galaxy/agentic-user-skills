# Release demo

A product demo video of the real web, recorded on a preview deploy, with one chapter and one recorded proof per acceptance criterion. The video shows each criterion on the real app. It helps whoever reviews. It does not replace tests or approve anything. It does not block a pull request. Everything a viewer sees on the page really happened on the preview; only what happens out of sight (a payment, a webhook, a database write) is drawn, over a blurred screen, with its source named.

What it looks like: one chapter per criterion, the camera zooms to every click, a cursor shows where the action is, long waits are cut with a "+38 s" marker, and each proof gets a stamp. The closing scene lists every criterion as met. Default preset `studio` (light and sober, no overlay on the screen), 1080p at 10 Mbps.

## Playbook

1. **Gather**: the criteria, the preview URL, the commit it deploys and the test accounts as env var names.
2. **Record**: one flow per criterion, then `record`.
3. **Verify**: `demo`, `export`, `review` and the verifiers.
4. **Deliver**: `deliver`, publish, `receipt`.

The loop below is the same four steps in detail.

## Loop

1. **Gather the inputs.** From the project's own artifacts (the ticket, the PRD, the PR) or from whoever asked for the video: the intent in one sentence, every acceptance criterion copied literally with its source, the preview URL and the commit it deploys (`commit` in `demo.json`), the test accounts as env var NAMES, and for anything out of sight what happens and which file proves it. Create the folder `~/explainers/<yyyy-mm-dd>-<slug>/` and write `demo.json` there ([demo-flow.md](demo-flow.md)). Show the criteria list to the owner when one is at the keyboard.
2. **Write one flow per criterion** in `<dir>/flows/`: `chapter` first, the steps a user takes, `waitFor` on what the user waits for, `backstage` around the out-of-sight part, `proof` on the element that shows the criterion is met. Find locators on the preview with `playwright-cli` first.
3. **Ask where to record and render**: this machine or a cloud session ([render-remote.md](render-remote.md)). In the cloud: `pack <dir>`, hand the pack over and stop here.
4. **`record <dir>`** records every criterion, goes on past a failing one and exits 1 naming the failures; `--clip <id>` re-records one. A failing step names itself: fix the flow (or report the bug in the app) and record again. An app error is news for the owner, never something to edit out.
5. **Write the narration** in each criterion's `say` (and `intro`, `outro`): the voice of a product presenter, following [narration.md](narration.md). Say what the user does and what to look at, name the criterion in plain words, never read the screen. Anchor a beat to what it talks about with `on` (`click:2`, `backstage`, `proof`): the generator starts it there, and freezes the footage when the voice needs more time than the recording gives.
6. **`demo <dir>`** checks that every criterion has a fresh clip (recorded from the current flow and base URL, with no newer `.fail.png`), its chapter and proof, and no app errors (see [demo-flow.md](demo-flow.md), "Clips"), then writes `scene.js` and `explain.json`. `demo`, `review` and `--evidence` refuse a stale clip. `scene.js` remembers the clips it was written from: after any re-record, `check`, `export`, `stills`, `sheet`, `review` and `--evidence` refuse until you run `demo <dir>` again. With a voice, make the clips now (`voice plan`, then `voice kokoro` or the ElevenLabs MCP) and **run `demo <dir>` again**: the second run reads the real length of every line and places the holds exactly. The scene is a normal explainer scene: edit it like any other ([pieces.md](pieces.md), "Demo"); `demo` rewrites it only while it keeps its generated first line.
7. **`build`, `check`, `stills`, `sheet`** as for any explainer, and look at every still: the zoom lands on the clicked element, the stamp sits by the proof, the backstage diagram reads over the blur.
8. **`export <dir>`**, then `review <dir>` and the verifier gate ([verifiers.md](verifiers.md)). Fix and repeat until the gate passes, at most 3 rounds.
9. **`demo <dir> --evidence`** writes `evidence.md`: the minute each criterion is proven, its state, when and against which URL it was recorded, the saved state it started from, and the app's warnings. Paste it in the PR.
10. **Deliver** with [delivery.md](delivery.md): `deliver <dir> --to <destination>` compresses the MP4 and writes the delivery page and the receipt; publish where the person chooses (a Claude artifact first, then Loom, Slack only for the link, or keep it on this machine); `receipt <dir> --url ...` completes the receipt. The PR gets the URL, never the file. Delivering a video approves nothing, and the agent never approves. `preview <dir>` serves the HTML player (it needs a local server: the frames sit beside the page).

## Rules

- **Length**: 20 to 40 s per criterion, plus a short intro and outro; 5 criteria make 2.5 to 3.5 minutes. More than 8 criteria: two videos.
- **Proof is the real page.** A criterion is proven by its `proof` frame on the preview. A backstage diagram explains; it never replaces a proof.
- **Backstage tells the truth.** Every backstage names its source in `demo.json`, and the scene's footer shows it.
- **Saved state is disclosed.** A criterion that starts from a `storage` file shows "Parte de un estado guardado" in its chapter and names the file in `evidence.md`: it proves the screen, not the step that would have produced that state.
- **Test data only.** Record with test accounts and test data; real names, emails or payments on screen are a defect the gate looks for.
- **Disk**: clips are large (about 7 MB per second of motion). Nothing deletes them automatically: `prune` removes exported MP4s when a person runs it, and a clip folder is removed by hand, since it cannot be re-recorded identically.
