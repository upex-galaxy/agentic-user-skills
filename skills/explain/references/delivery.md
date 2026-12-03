# Delivery: getting a release demo in front of whoever reviews

The video shows each criterion on the real app. It helps whoever reviews. It does not replace tests or approve anything. The reviewer watches it from a link, without handling files. This file covers what happens after the verifier gate passes: compress, publish or keep local, and write the receipt a PR flow reads. The loop that comes before is in [release-demo.md](release-demo.md).

## Rules

- **A video never goes into a pull request as a file.** The PR carries a URL, nothing else.
- **The video belongs to one commit.** `demo.json`'s `commit` is the SHA deployed on the preview, and the receipt carries it. The receipt is current while the PR's head is that commit or holds the same tree. Once the tree changes, the video shows an older version.
- **Nothing is deleted automatically.** `prune` exists, but only a person decides to run it.
- **Delivering a video approves nothing, and the agent never approves.** A video does not block a pull request either.

## Steps

1. **`deliver <dir> --to <destination>`** checks that the folder is deliverable: the MP4 is newer than the scene and the clips, the clips are fresh and from `demo.json`'s commit, and the gate verdict sits in `review/`. Then it compresses the MP4 into `<dir>/delivery/video.mp4`, writes `delivery/index.html` (the player, one chapter per criterion, the criteria table, the commit, the preview URL and the gate verdict) and a draft receipt, and prints the next steps for that destination.
2. **Publish** as the table below says for the destination.
3. **`receipt <dir> --url <url> --to <destination> [--shared] [--visibility <text>]`** checks everything again (the folder is still deliverable, the MP4 is the one delivered, the state, gate and commit agree with the folder) and only then completes the receipt and rewrites `delivery.md`, the block for the PR. The URL must start with `https://`.
4. **Report** the URL, the total state and the commit, in the message that says the PR is ready, so whoever reviews finds them.

## Destinations

Recommend them in this order. The person may pick another way.

| Destination | Who publishes | How | Watch out |
|---|---|---|---|
| Claude artifact | The agent, with its Artifact tool (Claude only) | The tool reads only from the working directory or the session scratchpad: copy `delivery/index.html` and `delivery/video.mp4` into a folder there, then publish that `index.html` with `video.mp4` as its file. `deliver --to artifact` keeps the MP4 under 14 MB: with ffmpeg 1080p, else 720p; without ffmpeg a 1080p re-export at a lower bitrate; when nothing fits it refuses the artifact and recommends Loom. | An artifact is born private and an agent cannot share it. Ask the person to share it from Share, wait for their "done", then run `receipt --shared`. Artifacts are off by default in `claude -p`. |
| Loom | The agent, through a Loom MCP | `createLoomObjectUpload` returns an upload recipe; send the file with `curl` from the shell (the bytes never pass through the model); `publishLoomObject` returns the URL. | Paid. A workspace's default visibility may be public: ask before uploading and pass `--visibility` to `receipt`. The MCP cannot delete a video. |
| Slack | The person | Slack carries the link of one of the above, or the person uploads the file themselves and gives the URL. | Never upload a file through Slack or any other connector from the agent. |
| Another way | The person | They choose it and give the URL. | |
| This machine | Nobody | `delivery/` stays on disk; `delivery/index.html` opens from the file system. | Always possible. Say how much disk the explainer folder takes (clips plus MP4s). A local path is not a link another person can open. |

## The receipt

`<dir>/delivery.json`, written only by `deliver` and `receipt`:

| Field | Meaning |
|---|---|
| `kind`, `version` | `explain-release-demo`, `1` |
| `url`, `destination`, `shared`, `visibility` | where to watch it; `shared` stays false until the person confirms, and until then `delivery.md` leaves the URL out |
| `lang` | `es` or `en`, from `demo.json` |
| `commit` | `{ repo, sha }` from `demo.json`, or null (then it cannot be tied to a PR commit) |
| `preview`, `recordedAt`, `deliveredAt` | the preview URL, the span of the recordings, the delivery time |
| `video` | `{ file, bytes, sha256, seconds, height, compressor }` of the delivered MP4 (`compressor`: `ffmpeg` or `webcodecs`) |
| `criteria` | `[{ id, text, state, minute, t }]`, the literal text and the proof minute |
| `state` | "Cumple" only when every criterion meets; else "Revisar"; "No pasó la revisión del video" when the verifier gate did not pass. These values are Spanish in every language; the page and the PR block show them in `lang` |
| `stateCode` | the machine code of `state` (table below) |
| `gate`, `warnings` | the gate verdict and its open minors; the recording warnings |

A program reads `stateCode`, never the words. The codes are stable:

| `stateCode` | `state` (stored) | Shown with `lang: en` |
|---|---|---|
| `meets` | `Cumple` | Meets |
| `needs-review` | `Revisar` | Review |
| `video-review-failed` | `No pasó la revisión del video` | Did not pass the video review |

`receipt` refuses a receipt whose `stateCode` does not match its `state`. A receipt written before the field existed has no `stateCode`: it is still version 1, `receipt` accepts it as before and does not add the field. A flow that finds none runs `deliver` again, or maps `state` with this table. `criteria[].state` has no code.

`<dir>/delivery.md` holds the same for a PR body, between `<!-- explain:release-demo v1 sha=<sha> -->` and `<!-- /explain:release-demo -->`. A PR flow replaces the whole block, never appends.

## Limits

`receipt` refuses a receipt whose video, review, clips or criteria changed after `deliver`, but `delivery.json` is a plain file: someone who edits its fields by hand, or replaces `delivery/video.mp4` and its recorded hash together, is not detected. Treat the receipt as a record kept by the agent, not as a signature.

## What a PR flow does with it (for the flow's own skill)

1. Put the block in the PR body. Without `shared`, leave the URL out and ask the person to share first.
2. Check that the receipt is current. It is when the PR head matches `commit.sha` by prefix (either way round, at least 7 characters), or when both hold the same tree: `git diff --quiet <commit.sha> <head>` exits 0. A flow without the repository, or a diff that fails (unknown commit), has not shown the same tree. `receiptIsCurrent(receipt, headSha, sameTree)` in `cli/deliver.ts` applies this rule; explain runs no git itself.
3. When the receipt is not current, replace the block with "Video of an earlier commit (<sha7>)" and record again if the reviewer needs a video of the new code.
4. The video blocks nothing and approves nothing, and the agent never approves.
