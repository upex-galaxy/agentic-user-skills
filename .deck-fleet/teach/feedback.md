# feedback · teach

LESSON: Caption text is set with `innerHTML`, so a placeholder such as `lessons/0001-<name>.html` loses the `<name>` tag and the caption reads `0001-.html`. Detect it by reading every caption at least once (or search the slide data for `<` that is not meant as markup); fix it by writing `&lt;name&gt;`.
LESSON: In reduced motion the title bar carries the long hop path (`Chat → Navegador · JOIN docs`). At 390 px `Navegador` broke letter by letter and the `200` chip split into `20` / `0` when the address was long. Add `.titlebar strong,.titlebar small{white-space:nowrap}`, `.titlebar span{min-width:0}` and `.workspace .chip{white-space:nowrap}`, and keep addresses short (`/lessons/0001`).
LESSON: The code highlighter paints the word `test` as a keyword, so `docs.example.test` shows a green `test`. Use `example.com` in fictional links.
LESSON: In the Detail panel a `pre` with aligned columns (a file list) wraps at 390 px and breaks the alignment. Give it a class and style `#reading pre.ref-scroll{white-space:pre;overflow-x:auto}`.
LESSON: The editor frame status bar prints the branch `qa` in every repo. Change it to `main` outside the QA boilerplate (one string in `screenFor`).
LESSON: Angle-bracket words typed in a template (`&lt;tema&gt;`) must be escaped in the Detail topics too; check the cards in the panel, not only the slides.

CONFLICT: Production closing slide, card "Este deck / This deck": `~/.agents/skills/teach/how-it-works.es.html` is a path on a machine. Replaced in the Detail topic with "Vive junto a SKILL.md en la carpeta de la skill" / "It lives next to SKILL.md in the skill folder" (lesson 16).
CONFLICT: The old decks loaded three Google Fonts through `@import`; the standard asks for offline files. The rebuilt decks use the pilot font stack and make no network request (checked: zero non-file requests while stepping through every slide).
CONFLICT: Production "Cuándo se usa" said only `/teach`. Added a "Cómo se invoca" card (Codex `$teach`, Pi `/skill:teach`, explicit only, `allow_implicit_invocation: false`) so the note agrees with §2.1. The old card text is kept as is.

STANDARD: No frame shows a local HTML file in a browser. The lesson-open slides reuse the `web` frame (`Navegador`, example address, `200` row). The address bar says `app.example.test/lessons/0001`, which is a fictional host, not a `file:` path; the window is labelled "Ejemplo".
STANDARD: Cover with Implicit disabled: the button gets `disabled`, `aria-disabled` and `aria-describedby="via"`; the reason line (`#via`) is always visible under the typed text, so keyboard and touch users read it without hovering.
STANDARD: The skill has no verified implicit caller (searched the repo: `illustrate`, `explain` and `technical-writing` only use the word). The second route on the invocation slide is therefore "Sin persona / No person", the "nobody at the keyboard" rule, which does not start a series.
STANDARD: The skill has no verification step. The last phase says so ("the evidence is what you demonstrated") instead of showing a verified report; the combinations with other skills are marked manual.

DOUBT: The pairings `/research` (sources) and `/illustrate` or `/explain` (a lesson with motion) are mine; none of those skills mentions `/teach`. Confirm you want them named on the last phase, or drop them.
DOUBT: "agents/openai.yaml … for the agents that read that file" is inferred from the file content; no document in the repo says which host reads it.
DOUBT: The web frame brand is still "Demo" from the pilot (fictional app name). Fine for a fictional example, but a neutral "Lesson" brand would read better in the lesson slides.
