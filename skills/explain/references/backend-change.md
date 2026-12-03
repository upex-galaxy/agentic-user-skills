# A backend-only change

A video that explains a change with no screen to record: endpoints, tables, queues, workers. It runs the Loop in [SKILL.md](../SKILL.md); this file decides what goes in it. It is not a release demo: it has no recorded proof, no verifier gate and no `deliver` receipt, so never present it as evidence that the change works.

Start from [../examples/backend-change.scene.js](../examples/backend-change.scene.js): seven narrated scenes, an invented shop, no coordinates and no `raw`.

## Read the inputs

| Input | Take from it |
|---|---|
| The diff and its description | which components are new, changed or removed; the new failure and retry paths |
| The migration | tables, columns, keys, foreign keys; what is dropped |
| The API contract (OpenAPI, schema, route and handler) | method, path, status codes, request and response fields, errors |
| Tests in the diff, and a test or CI log you already have | what is covered; real output, if any |

An input you do not have means a scene you leave out or mark illustrative.

## Storyboard

| Scene | Question it answers | Piece | Keep it when |
|---|---|---|---|
| Before and after | what moved in the system | `archDiff` | always |
| One request | who calls whom, what is asynchronous | `sequence` | more than two parts take part |
| Data | what changes in the schema | `erd` | there is a migration |
| Lifecycle | which states a record goes through, retries included | `stateMachine` | a status column or a job exists |
| Contract | what a caller sends and gets back | `http` | an endpoint is new or changed |
| How it was tested | what was run and what it printed, or what should be tested | `terminal` | always |
| Close | three ideas to remember | `s.row` of three `node` | always |

Leave `area` out and let each piece lay itself out. List only the fields, messages and nodes the change touches.

## Density

Each piece has measured limits per preset: read its entry in [pieces.md](pieces.md) (`archDiff`, `erd`, `sequence`, `http`, `stateMachine`, `terminal`) before writing the scene. Over a limit, split the story into two scenes. Run `check` and look at the `sheet` in every preset you will deliver in.

## Real or illustrative

- **Real** is only text you copy from an artifact you actually have in front of you: a log file, a CI run, a response saved by someone. Pass `source: '<that artifact>'` on `http` or `terminal`. The badge then reads "transcribed from ...": it is transcription, not verification. Copy the lines as they are, and mark every cut with a line such as `...`.
- **Illustrative** is everything you write or infer, a response derived from the contract included. `http` shows its badge unless you pass `source`; `terminal` needs `illustrative: true`. End that scene's `sourceFooter` with `(ejemplo ilustrativo)` or `(illustrative example)`.
- With no test output in hand, title the scene as what should be tested, and say in the narration that the output is an example.
- A diagram explains a change and never proves it, also when you drew it from a real trace.

## Secrets

No token, key, cookie, password, connection string, signed URL or personal data goes on screen or into `say`. Drop the header, or replace the value with `***` and say the line was redacted. This applies to transcribed text too.

## Report

Deliver as step 8 of the Loop says, and list which scenes are transcribed (with their source) and which are illustrative.
