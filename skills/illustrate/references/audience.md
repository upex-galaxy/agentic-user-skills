# Audience: ask one question before writing

Ask: **who reads this page?** Three answers. Skip the question when the brief or the user's message already names the reader. In an isolated run nobody can be asked, so the brief must carry it; with no answer, take **Someone else** (the safest: plain words, no jargon).

| Reader | Start from | Checks | Look | Also |
|---|---|---|---|---|
| **Myself, to understand** | The mission question: what must I be able to explain after this? ([teaching-guide.md](teaching-guide.md)) | One per two screens | `mentor` | End with a one-screen summary to revisit; add a primary source in `source` |
| **A team** | The conclusion first, then up to four reasons | One at the end | `executive`, or `developer` for flows and architecture | A source line in `more` for every number |
| **Someone else** (client, non-technical) | The "con manzanas" metaphor on screen 1 ([teaching-guide.md](teaching-guide.md)) | One, light | `mentor` | Plain words on screens: technical names go in `more`; a gentle `bot` voice |

`bun <skill>/cli/index.ts new <slug> --form <form> --audience me|team|other` sets the look from this table when `--look` is absent.
