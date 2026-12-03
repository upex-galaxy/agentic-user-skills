# Verifiers: the quality gate of a release demo

No release demo reaches a person before it passes this gate. The gate has two parts: the mechanical checks (`check`, which every export already runs) and three or four verifiers that look at the exported video the way the owner will. Each verifier starts with a clean context and only its own material, so it cannot be persuaded by the story the montage wanted to tell.

## Material

`review <dir>` renders the frames from the built page (`--from-mp4` cuts them from the exported MP4 with ffmpeg instead, encoder artefacts included) and writes `<dir>/review/`:

| File | What it holds |
|---|---|
| `review.json` | the manifest: every file below with its global time and why it was taken |
| `sheet-<scene>.png` | one contact sheet per scene, cut from the MP4 |
| `frames/<scene>@<t>-<why>.png` | a frame before and after every click, every time skip, the middle of every backstage window and every proof |
| `transcript.md` | the narration with the global time of every beat |
| `demo.json`, `clips.json` | the criteria and a summary of every clip's events (steps, waits, proofs, app errors) |

## The verifiers

Run them in parallel, one subagent each. Give each one only the files its row names, and the prompt below.

| Verifier | Gets | Passes when |
|---|---|---|
| `coverage` | `demo.json`, the sheets, the proof frames, `transcript.md` | every criterion has a chapter, its literal text appears in the video, and its proof frame shows the expected result on the real page (a diagram alone is not proof) |
| `craft` | the sheets and every frame | no blocker or major defect: the cursor sits on what it clicks, a zoom never crops its target, a cut never jumps to an unrelated state, no black, blank or frozen frame outside a hold, text readable at phone size, blur only during backstage, the HUD covers nothing being shown, at most 2 transition types, no real-looking personal data on screen |
| `comprehension` | the sheets and `transcript.md` only, never `demo.json` | its own summary of what the release does and what was shown covers every criterion; the conductor compares the two |
| `truth` (only when a criterion has a backstage) | the backstage frames, `transcript.md`, `demo.json` and the source files each backstage names | every claim of a backstage diagram and of its narration matches its source |

## Verdict

Every verifier answers with one JSON object and nothing else:

```json
{ "verifier": "craft", "reviewId": "<the reviewId of review/review.json>", "pass": false, "findings": [
  { "t": 41.2, "scene": "ac2", "severity": "major", "issue": "The cursor clicks 80 px left of Confirmar matrícula.", "fix": "Re-record ac2 or move the follow lead." }
] }
```

`reviewId` is the id `review` wrote in `<review>/review.json`. The conductor reads it there and fills `<reviewId>` in each prompt (the `comprehension` verifier never opens `review.json`, which names the criteria); the verifier copies it verbatim. A verdict without it, or with another one, judged another video and the gate ignores it. `severity` is `blocker` (the video cannot be shown), `major` (the owner would notice and doubt what the video shows) or `minor` (polish). `pass` is false when there is any blocker or major finding.

## Where the verdicts go

Run `review` on the exported MP4 (it records the MP4's hash), then write each verifier's JSON verdict, as it answered, to `<review>/verdicts/<verifier>.json`. A verdict must carry the `reviewId` of the current `review.json`; one without it or with an older id does not count. A review or a verdict older than the MP4, the scene or a clip does not count: re-export, review and run the gate again (`coverage`, `craft`, `comprehension`, and `truth` when a criterion has a backstage). `deliver` reads them: without them a folder is not deliverable, and a failed one makes the receipt say "No pasó la revisión del video" ("Did not pass the video review" on an English page and PR block). When the conductor drops a finding, it says so in `<review>/verdicts.md` and leaves the JSON as the verifier wrote it.

## The loop

1. Export, then `review <dir>`.
2. Run the verifiers in parallel.
3. Any blocker or major: fix the scene (or re-record a clip when the recording itself is wrong), export, review, run the verifiers again.
4. Stop after 3 rounds. A video that still fails goes to the owner with every open finding listed first and the words "did not pass the video review"; it is never presented as passed.
5. A passing video goes to the owner with the minor findings in the delivery message.

## Prompts

Fill the angle-bracket parts and send each prompt to its own subagent.

### coverage

> You check that a release-demo video proves every acceptance criterion. Read `<review>/demo.json` (the criteria), the contact sheets `<review>/sheet-*.png`, the proof frames `<review>/frames/*-proof*.png` and `<review>/transcript.md`. For each criterion decide: does a chapter show it; does its literal text appear on screen; does a proof frame show the expected result on the real page (a diagram alone is not proof); is the narration about it correct. Answer with the verdict JSON (verifier "coverage", and "reviewId": "<reviewId>"). A missing criterion or a proof that does not show the result is a blocker.

### craft

> You review the editing of a product-demo video as a picky video editor. Look at every image in `<review>/` (contact sheets and frames, named with their time and why they were taken; a `before-<step>` frame is 0.3 s before the step, so the cursor may still be travelling, and an `after-<step>` frame is 0.6 s after it, so the page may already have changed). Transitions are the cuts between scenes; camera moves, blur and cards inside a scene are not transitions. Find defects: the cursor not on what it clicks, a zoom that crops its target, a cut that jumps to an unrelated state, black, blank or frozen frames, text too small to read on a phone, blur outside a backstage window, overlays covering what is being shown, more than 2 transition types, real-looking personal data. Answer with the verdict JSON (verifier "craft", and "reviewId": "<reviewId>"); give the time of every finding.

### comprehension

> You are a product owner who has never seen this product. Look at the contact sheets `<review>/sheet-*.png` and read `<review>/transcript.md`. Write, in at most 10 lines, what this release lets a user do and every distinct thing the video demonstrated, then say whether this video alone shows what the release does, and why. Answer with the verdict JSON (verifier "comprehension", and "reviewId": "<reviewId>") and put your summary in a "summary" field; list anything that confused you as findings. Report only what you can see in an image or read in the transcript, and quote it.

The conductor then compares that summary with `demo.json`: a criterion the summary does not cover is a major finding. The conductor also drops findings that the files do not support (a verifier can misread a word) and findings about what the video was asked to be (an illustrative example's disclaimer), and says which ones it dropped in the delivery.

### truth

> You check that the "behind the scenes" parts of a demo video tell the truth. Read `<review>/demo.json` (each criterion's backstage names its source), the source files it names, `<review>/transcript.md` and the backstage frames `<review>/frames/*-backstage*.png`. Every claim in a backstage diagram or its narration must match the source. Answer with the verdict JSON (verifier "truth", and "reviewId": "<reviewId>"); a claim with no source or against it is a major finding.

## Without subagents

Run the same prompts one after the other, starting each from only its own files, and keep the verdicts in `<review>/verdicts/`.

## With nobody at the keyboard

The gate runs the same. After round 3, write the open findings in the run's report and deliver the video marked "did not pass the video review"; never mark it passed.
