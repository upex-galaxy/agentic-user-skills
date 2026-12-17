CONFLICT: production "Este deck vive en ~/.agents/skills/recursive-self-improvement/" (ES and EN) is a machine path; replaced with "next to SKILL.md" (lesson 16).
STANDARD: the pilot tree hardcodes nesting (last row indented, guide lines on rows 2-3). With five sibling children I changed `.tree div:last-child` margin and extended the guide lines to rows 4-5.
LESSON: the pilot `diff` frame hardcodes the route `demo / tests / profile` and the `edit` frame hardcodes the branch `qa` in the status bar; detect by reading the screenshot title bar and status bar, fix by replacing them (route from the skill, branch `main`).
LESSON: the `diff` frame hardcodes the comment label "QA"; replace it with the gate or tool name of the skill.
LESSON: with a long skill name, "NN / 26" and Detalle touch at 390 even with the ellipsis rule; add `header:has(#details:not([hidden])) #sample { margin-right: .9rem }` at max-width 720px.
DOUBT: the deck shows `explain` as the fictional skill under audit; the example skill name is a repo-neutral choice, change it if Ely prefers another.
DOUBT: production "Carga la skill recursive-self-improvement" in the Como se invoca topic was kept as is; it names no host, so it agrees with section 2.1.
