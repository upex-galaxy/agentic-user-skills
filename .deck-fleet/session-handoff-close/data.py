# -*- coding: utf-8 -*-
# One data file for both languages. T(es, en) -> tuple; pick with L (0 = es, 1 = en).

H = 'term_7f2a'  # fictional predecessor handle
S = 'term_9b3e'  # fictional successor handle
C = 'term_c001'  # fictional coordinator handle

REG = ('{"ts":"2026-12-06T03:00:00Z","lineage":"conductor","predecessor":{"name":"conductor-01","handle":"term_7f2a"},'
       '"successor":{"name":"conductor-02","handle":"term_9b3e"},"handoff_file":"handoffs/handoff-02.md","close_status":"%s"}')


def build(L):
    t = lambda es, en: (es, en)[L]

    # ---------------- slides ----------------
    slides = []
    slides.append({"title": t("La skill", "The skill"), "words": [""], "kind": "open"})
    slides.append({
        "title": t("Invocación", "Invocation"), "kind": "open",
        "words": [
            t("Directa. Una persona pide cerrar la sesión vieja tras un relevo, o un coordinador pide cerrar a un predecesor bloqueado una vez que el sucesor ya vive.",
              "Direct. A person asks to close the old session after a handoff, or a coordinator asks to close a blocked predecessor once the successor is alive."),
            t("Implícita. /wake-sessions, /session-rescue y /session-continuity remiten a ella para cerrar la pestaña vieja, y la skill session-handoff de cada proyecto la lleva embebida con el parche canónico. El archivo de relevo no la activa: es el artefacto previo que trae el handle.",
              "Implicit. /wake-sessions, /session-rescue and /session-continuity point to it for closing the old tab, and each project's session-handoff skill embeds it through the canonical patch. The handoff file does not trigger it: it is the upstream artifact that carries the handle."),
        ]})
    slides.append({
        "title": t("Archivos", "Files"), "kind": "open",
        "words": [
            t("El agente lee primero SKILL.md: la invariante, los pasos del predecesor y del sucesor, el respaldo y la tabla por plataforma.",
              "The agent reads SKILL.md first: the invariant, the predecessor and successor steps, the fallback and the per-platform table."),
            t("LICENSE guarda la licencia MIT de UPEX Galaxy.",
              "LICENSE holds the UPEX Galaxy MIT license."),
            t("references/ guarda lo que no hace falta en cada relevo. El agente lo abre solo cuando integra la skill en un proyecto.",
              "references/ holds what a handoff does not need every time. The agent opens it only when it wires the skill into a project."),
            t("canonical-patch.md es el fragmento que cada skill session-handoff de proyecto incrusta: la cabecera con el handle, el primer prompt del sucesor y el párrafo de después del arranque.",
              "canonical-patch.md is the snippet each project session-handoff skill embeds: the header with the handle, the successor's first prompt and the after-startup paragraph."),
        ]})

    # ---- phase 0: Entregar ----
    slides.append({"title": t("Mapa · Entregar", "Map · Hand over"), "kind": "map", "phase": 0,
                   "words": ["", t("El agente que entrega el relevo escribe su handle en el archivo y en el prompt del sucesor, y se detiene sin cerrarse.",
                                   "The outgoing agent writes its handle in the file and in the successor's prompt, then stops without closing itself.")]})
    slides.append({
        "kind": "term", "title": t("Leer el propio handle", "Read your own handle"),
        "meta": ["workspace"], "phase": 0, "doc": 2, "cargo": H,
        "frames": [
            ["printf '%s\\n' \"$ORCA_TERMINAL_HANDLE\"", H],
            ["orca terminal list --worktree current --json", '[{"handle":"%s","title":"conductor-01"},{"handle":"%s","title":"coordinator"}]' % (H, C)],
        ],
        "words": [
            t("El agente que entrega el relevo lee primero su propia dirección: la variable ORCA_TERMINAL_HANDLE de su terminal. Ese valor viaja al sucesor, y sin él nadie sabe qué pestaña cerrar.",
              "The outgoing agent first reads its own address: the ORCA_TERMINAL_HANDLE variable of its terminal. That value travels to the successor, and without it nobody knows which tab to close."),
            t("Si la variable está vacía, lista las terminales del worktree actual y reconoce su panel. Es el único respaldo: no inventa un handle.",
              "If the variable is empty, it lists the terminals of the current worktree and matches its pane. That is the only fallback: it never makes up a handle."),
        ]})
    slides.append({
        "kind": "edit", "title": t("Escribir la cabecera del relevo", "Write the handoff header"),
        "meta": ["handoffs", "handoffs"], "phase": 0, "doc": 2, "cargo": "handoff-02",
        "frames": [
            ["handoff-02.md", "# Handoff 02 · conductor", "Predecessor terminal: " + H, "Predecessor session: sess_41c9", "Coordinator: " + C, "Next: finish the retry guard", "2"],
            ["handoff-02.md", "# Handoff 02 · conductor", "Predecessor terminal: " + H, "Predecessor session: sess_41c9", "Coordinator: " + C, "Next: finish the retry guard", "3"],
            ["handoff-02.md", "# Handoff 02 · conductor", "Predecessor terminal: " + H, "Predecessor session: sess_41c9", "Coordinator: " + C, "Next: finish the retry guard", "4"],
        ],
        "words": [
            t("El agente escribe en la cabecera del archivo de relevo el handle de su terminal. Es la dirección que el sucesor cerrará.",
              "The agent writes its terminal handle in the handoff file header. It is the address the successor will close."),
            t("Junto al handle va el id de la sesión, para saber a qué conversación pertenece esa terminal.",
              "The session id goes next to the handle, so the file says which conversation that terminal belongs to."),
            t("Si un coordinador o un bot sigue esta sesión, su handle o id de sesión de Orca también va en la cabecera. Sin coordinador, esa línea no hace falta.",
              "If a coordinator or a bot tracks this session, its Orca handle or session id goes in the header too. With no coordinator, that line is not needed."),
        ]})
    slides.append({
        "kind": "chat", "title": t("El primer prompt del sucesor", "The successor's first prompt"),
        "meta": [t("Chat", "Chat"), t("Agente", "Agent")], "phase": 0, "doc": 2, "cargo": H,
        "frames": [
            [t("Prompt del sucesor", "Successor prompt"),
             t("Lee handoffs/handoff-02.md de arriba abajo, verifica tu arranque y registra tu nuevo handle, cierra al predecesor %s con session-handoff-close y continúa donde quedó." % H,
               "Read handoffs/handoff-02.md top to bottom, verify startup and register your new handle, then close predecessor %s per session-handoff-close and continue where it stopped." % H),
             t("El handle va dentro de la instrucción, así que el sucesor lo trata como una orden y no como un dato suelto.",
               "The handle sits inside the instruction, so the successor treats it as an order, not as a loose fact.")],
            [t("Relevo en marcha", "Handoff running"),
             t("El sucesor arrancó y tiene el archivo.", "The successor started and has the file."),
             t("Guardo lo duradero en memoria y me detengo. Mi terminal queda abierta: la cierra el sucesor.",
               "I save what is durable to memory and stop. My terminal stays open: the successor closes it.")],
        ],
        "words": [
            t("El agente pone el handle en el primer prompt del sucesor. Escrito ahí, el sucesor lo recibe como instrucción.",
              "The agent puts the handle in the successor's first prompt. Written there, the successor receives it as an instruction."),
            t("Con el sucesor arrancado y con el archivo, el predecesor guarda lo duradero y se detiene. No cierra su propia terminal: si lo hiciera, no podría avisar de un lanzamiento fallido.",
              "With the successor started and holding the file, the predecessor saves what is durable and stops. It does not close its own terminal: if it did, it could not report a failed launch."),
        ]})
    slides.append(quiz(t, 0, t("Repaso · Entregar", "Quiz · Hand over"), t("Entregar", "Hand over"), [
        (t("Quién cierra la terminal del predecesor?", "Who closes the predecessor's terminal?"),
         [t("El propio predecesor, antes de lanzar al sucesor", "The predecessor itself, before launching the successor"),
          t("El sucesor, ya verificado", "The successor, once verified"),
          t("Siempre el coordinador", "Always the coordinator")], 1,
         t("Una sesión que se cierra a mitad del relevo no puede avisar de que el lanzamiento falló. Solo si el predecesor está bloqueado cierra otro.",
           "A session that closes itself mid-handoff cannot report a failed launch. Someone else closes it only when the predecessor is blocked.")),
        (t("Por dónde viaja el handle del predecesor?", "How does the predecessor's handle travel?"),
         [t("Solo en la memoria del agente", "Only in the agent's memory"),
          t("En la cabecera del archivo de relevo y en el primer prompt del sucesor", "In the handoff file header and in the successor's first prompt"),
          t("En un commit del repositorio", "In a repository commit")], 1,
         t("Va por dos canales: el archivo, que sobrevive, y el prompt, que el sucesor trata como instrucción.",
           "It uses two channels: the file, which survives, and the prompt, which the successor treats as an instruction.")),
        (t("ORCA_TERMINAL_HANDLE está vacía. Qué hace el predecesor?", "ORCA_TERMINAL_HANDLE is empty. What does the predecessor do?"),
         [t("Lista las terminales del worktree actual y reconoce su panel", "Lists the terminals of the current worktree and matches its pane"),
          t("Lanza al sucesor sin handle", "Launches the successor without a handle"),
          t("Cierra todo con --all", "Closes everything with --all")], 0,
         t("Es el respaldo que da la skill. Sin handle verificado, el sucesor no tendría a quién cerrar.",
           "It is the fallback the skill gives. Without a verified handle, the successor would have nothing to close.")),
    ], t("El agente que entrega el relevo escribe su handle en el archivo y en el prompt del sucesor, y se detiene sin cerrarse.",
         "The outgoing agent writes its handle in the file and in the successor's prompt, then stops without closing itself.")))

    # ---- phase 1: Verificar ----
    slides.append({"title": t("Mapa · Verificar", "Map · Verify"), "kind": "map", "phase": 1,
                   "words": [t("El sucesor comprueba su propia dirección y registra el relevo antes de tocar la pestaña vieja.",
                               "The successor checks its own address and registers the handoff before it touches the old tab.")]})
    slides.append({
        "kind": "term", "title": t("Leer y comprobar", "Read and check"),
        "meta": ["workspace"], "phase": 1, "doc": 3, "cargo": S,
        "frames": [
            ["head -n 4 handoffs/handoff-02.md",
             "# Handoff 02 · conductor\nPredecessor terminal: %s\nPredecessor session: sess_41c9\nCoordinator: %s" % (H, C)],
            ["printf '%s\\n' \"$ORCA_TERMINAL_HANDLE\"", S],
        ],
        "words": [
            t("El sucesor lee el archivo de arriba abajo y toma de la cabecera el handle del predecesor y el del coordinador, si lo hay.",
              "The successor reads the file top to bottom and takes the predecessor handle, and the coordinator's if there is one, from the header."),
            t("Después lee su propia dirección. Debe no estar vacía y ser distinta de %s: así la orden de cerrar nunca apunta a sí mismo." % H,
              "Then it reads its own address. It must be non-empty and different from %s, so the close order never points at itself." % H),
        ]})
    slides.append({
        "kind": "term", "title": t("Registrar el relevo", "Register the handoff"),
        "meta": ["workspace"], "phase": 1, "doc": 3, "cargo": "registry",
        "frames": [
            ["echo '%s' >> handoffs/handoff-registry.jsonl" % (REG % "pending"), ""],
            ["tail -n 1 handoffs/handoff-registry.jsonl", REG % "pending"],
        ],
        "words": [
            t("Antes de cerrar nada, el sucesor añade una línea JSON al registro: linaje, ambos handles, el archivo de relevo y close_status en pending. El registro vive junto al archivo de relevo, en un directorio ignorado por git.",
              "Before closing anything, the successor appends one JSON line to the registry: lineage, both handles, the handoff file and close_status as pending. The registry sits next to the handoff file, in a git-ignored directory."),
            t("Releer la última línea confirma que quedó escrita. Si el cierre falla después, el registro conserva el handle viejo para quien tenga que verificarlo.",
              "Reading the last line back confirms it was written. If the close fails later, the registry keeps the old handle for whoever has to verify it."),
        ]})
    slides.append(quiz(t, 1, t("Repaso · Verificar", "Quiz · Verify"), t("Verificar", "Verify"), [
        (t("Qué debe cumplirse antes de cerrar al predecesor?", "What must hold before the predecessor is closed?"),
         [t("Mi handle no está vacío y es distinto del handle del predecesor", "My handle is non-empty and differs from the predecessor's handle"),
          t("El predecesor confirma por mensaje", "The predecessor confirms by message"),
          t("Existe un commit del relevo", "A handoff commit exists")], 0,
         t("Son las comprobaciones 2.1 a 2.3 de la skill. Sin ellas, ni siquiera el cierre desatendido está permitido.",
           "Those are checks 2.1 to 2.3 of the skill. Without them even an unattended close is not allowed.")),
        (t("Dónde se escribe handoff-registry.jsonl?", "Where is handoff-registry.jsonl written?"),
         [t("En el repositorio, con commit", "In the repository, committed"),
          t("En el directorio ignorado por git donde vive el archivo de relevo", "In the git-ignored directory where the handoff file lives"),
          t("En la home de la persona", "In the person's home")], 1,
         t("Es un registro operativo: no se commitea.", "It is an operational log: it is never committed.")),
        (t("Qué valor lleva close_status al registrar el relevo?", "What value does close_status hold when the handoff is registered?"),
         ["closed", "pending", "manual"], 1,
         t("Empieza en pending y cambia cuando se conoce el resultado del cierre.",
           "It starts as pending and changes once the close result is known.")),
    ], t("El sucesor comprueba su propia dirección y registra el relevo antes de tocar la pestaña vieja.",
         "The successor checks its own address and registers the handoff before it touches the old tab.")))

    # ---- phase 2: Cerrar ----
    slides.append({"title": t("Mapa · Cerrar", "Map · Close"), "kind": "map", "phase": 2,
                   "words": [t("El sucesor cierra solo la pestaña del predecesor, con --tab si la pestaña es suya.",
                               "The successor closes only the predecessor's tab, with --tab when the tab is its own.")]})
    slides.append({
        "kind": "term", "title": t("Mirar la disposición", "Check the layout"),
        "meta": ["workspace"], "phase": 2, "doc": 4, "cargo": H,
        "frames": [
            ["orca terminal list --worktree current --include-visual-layouts --json",
             '[{"tab":"tab_31","terminals":["%s"]},{"tab":"tab_32","terminals":["%s"]}]' % (H, S)],
            ["orca terminal list --worktree current --include-visual-layouts --json",
             '[{"tab":"tab_31","terminals":["%s","term_55d1"]},{"tab":"tab_32","terminals":["%s"]}]' % (H, S)],
        ],
        "words": [
            t("El agente mira si el predecesor comparte la pestaña con otro panel. En el caso común su pestaña tiene un solo panel.",
              "The agent checks whether the predecessor shares its tab with another pane. In the common case its tab holds a single pane."),
            t("Si otro panel vivo comparte la pestaña, cerrar la pestaña entera se llevaría también al panel vecino. Entonces el agente omite --tab.",
              "If another live pane shares the tab, closing the whole tab would take the neighbor pane too. Then the agent omits --tab."),
        ]})
    slides.append({
        "kind": "term", "title": t("Cerrar la pestaña", "Close the tab"),
        "meta": ["workspace"], "phase": 2, "doc": 4, "cargo": "--tab",
        "frames": [
            ["orca terminal close --terminal %s --tab --json </dev/null" % H, '{"ok": true}'],
            ["orca terminal close --terminal %s --json </dev/null" % H, '{"ok": true}'],
            ["orca terminal close --terminal %s --tab --json </dev/null" % H, "error: terminal_handle_stale"],
        ],
        "words": [
            t("Pestaña de un solo panel: el agente la cierra entera. --tab espera a que Orca persista el cambio y borra el registro de reanudación, así que no queda una entrada que se restaure al abrir el workspace.",
              "Single-pane tab: the agent closes the whole tab. --tab waits for Orca to persist the change and deletes the resume record, so no entry is left to be restored when the workspace opens."),
            t("Pestaña compartida: sin --tab, para que los paneles vecinos sigan abiertos.",
              "Shared tab: without --tab, so the sibling panes stay open."),
            t("Si el handle ya no existe, el error es terminal_handle_stale. El agente no reintenta a ciegas: anota not_found.",
              "If the handle is already gone, the error is terminal_handle_stale. The agent does not retry blindly: it records not_found."),
        ]})
    slides.append(quiz(t, 2, t("Repaso · Cerrar", "Quiz · Close"), t("Cerrar", "Close"), [
        (t("Para qué sirve --tab en un relevo normal?", "What does --tab do in a normal handoff?"),
         [t("Cierra la pestaña entera y Orca borra su registro de reanudación", "It closes the whole tab and Orca deletes its resume record"),
          t("Cierra todas las pestañas del worktree", "It closes every tab of the worktree"),
          t("Solo oculta el panel", "It only hides the pane")], 0,
         t("Sin ese borrado quedaría una entrada asleep (no terminal) que Orca restaura al abrir el workspace.",
           "Without that deletion an asleep (no terminal) entry would stay and Orca would restore it when the workspace opens.")),
        (t("El predecesor comparte la pestaña con otro panel vivo. Qué haces?", "The predecessor shares its tab with another live pane. What do you do?"),
         [t("Omito --tab", "Omit --tab"), t("Uso --all", "Use --all"), t("Cierro igual con --tab", "Close anyway with --tab")], 0,
         t("Así solo se cierra el panel del predecesor y los vecinos siguen abiertos.",
           "That closes only the predecessor's pane and the neighbors stay open.")),
        (t("Qué opción no se usa nunca en un relevo?", "Which option is never used in a handoff?"),
         ["close --all", "close --terminal", "close --tab"], 0,
         t("Solo se cierra el único predecessor_handle del archivo, ni siquiera sin nadie al teclado se permite --all.",
           "Only the single predecessor_handle from the file is closed; even with nobody at the keyboard --all is not allowed.")),
    ], t("El sucesor cierra solo la pestaña del predecesor, con --tab si la pestaña es suya.",
         "The successor closes only the predecessor's tab, with --tab when the tab is its own.")))

    # ---- phase 3: Avisar ----
    slides.append({"title": t("Mapa · Avisar", "Map · Report"), "kind": "map", "phase": 3,
                   "words": [t("El agente anota cómo terminó el cierre y avisa al coordinador. Si el predecesor no puede entregar, cierra otro.",
                               "The agent records how the close ended and tells the coordinator. If the predecessor cannot hand off, someone else closes it.")]})
    last = "tail -n 1 handoffs/handoff-registry.jsonl"
    slides.append({
        "kind": "term", "solo": True, "title": t("Anotar el resultado", "Record the outcome"),
        "meta": ["workspace"], "phase": 3, "doc": 6, "cargo": "close_status",
        "frames": [
            [last, REG % "closed"],
            [last, REG % "not_found"],
            [last, REG % "failed"],
            [last, REG % "manual"],
        ],
        "words": [
            t("closed: orca terminal close devolvió ok true. Es el resultado esperado.",
              "closed: orca terminal close returned ok true. This is the expected result."),
            t("not_found: el handle ya no existe. No se reintenta a ciegas.",
              "not_found: the handle is already gone. It is not retried blindly."),
            t("failed: cualquier otro error. El agente guarda el mensaje exacto.",
              "failed: any other error. The agent keeps the exact message."),
            t("manual: no hay Orca en esta máquina, como en una terminal simple o una sesión en la nube. El agente pide a la persona que cierre la terminal vieja.",
              "manual: there is no Orca runtime on this machine, as in a plain terminal or a cloud session. The agent asks the person to close the old terminal."),
        ]})
    slides.append({
        "kind": "term", "title": t("Avisar al coordinador", "Tell the coordinator"),
        "meta": ["workspace"], "phase": 3, "doc": 6, "cargo": "info",
        "frames": [
            ["cat handoffs/notify.txt",
             "predecessor_handle: %s\nsuccessor_handle: %s\nhandoff_file: handoffs/handoff-02.md\nclose_status: closed" % (H, S)],
            ['orca orchestration send --to %s --type info --subject "handoff: conductor-02" --body-file handoffs/notify.txt --json' % C, '{"ok": true}'],
        ],
        "words": [
            t("Si el relevo nombra un coordinador o un bot, el agente escribe un texto plano en un archivo temporal con los dos handles, el archivo de relevo y close_status.",
              "If the handoff names a coordinator or a bot, the agent writes a plain-text body to a scratch file with both handles, the handoff file and close_status."),
            t("Lo envía como info. Con not_found o failed, el aviso lo marca de forma explícita para que alguien verifique que no queda una pestaña duplicada.",
              "It sends it as info. With not_found or failed, the message flags it explicitly so someone can verify no duplicate tab remains."),
        ]})
    slides.append({
        "kind": "session", "title": t("Un predecesor bloqueado", "A blocked predecessor"),
        "meta": ["Claude Code", t("Coordinador", "Coordinator")], "phase": 3, "doc": 7, "cargo": H,
        "frames": [
            ["10:12",
             t("El predecesor muestra el menú de límite de uso. El sucesor ya vive y registró su handle: cierro la pestaña bloqueada.",
               "The predecessor shows the usage-limit menu. The successor is alive and registered its handle: I close the blocked tab."),
             "orca terminal close --terminal %s --tab --json" % H, "running",
             t("Pestañas del predecesor · 1", "Predecessor tabs · 1"), ""],
            ["10:12",
             t("Pestaña cerrada.", "Tab closed."),
             "orca terminal close --terminal %s --tab --json" % H, "exit 0",
             t("Pestañas del predecesor · 0", "Predecessor tabs · 0"), '{"ok": true}'],
        ],
        "words": [
            t("Un predecesor bloqueado por el límite de uso, congelado o caído no puede entregar el relevo. La persona o el coordinador lanza al sucesor con el transcript viejo y el handle del predecesor en el brief, y espera a que confirme que vive.",
              "A predecessor blocked on a usage limit, frozen or crashed cannot hand off. The person or the coordinator launches the successor with the old transcript and the predecessor's handle in the brief, and waits for it to confirm it is alive."),
            t("Con el sucesor registrado, el sucesor o el coordinador cierra la pestaña bloqueada con el mismo comando. Una entrada sin handle (asleep (no terminal)) no se puede apuntar con --terminal: eso es trabajo de wake-sessions.",
              "With the successor registered, the successor or the coordinator closes the blocked tab with the same command. An entry with no handle (asleep (no terminal)) cannot be targeted with --terminal: that is wake-sessions work."),
        ]})
    slides.append({
        "kind": "chat", "title": t("Skills compañeras", "Companion skills"),
        "meta": ["Chat", t("Agente", "Agent")], "phase": 3, "doc": 10, "cargo": "close_status",
        "frames": [
            [t("Pestañas fantasma", "Ghost tabs"), "/wake-sessions",
             t("Reanuda las pestañas caídas, marca las cadenas de relevo superadas y las entradas fantasma, y delega aquí el cierre del predecesor.",
               "Resumes dropped tabs, flags superseded handoff chains and ghost entries, and hands the predecessor's close to this skill.")],
            [t("Caché fría", "Cold cache"), "/session-rescue",
             t("Rescata desde fuera una sesión inactiva más de una hora. Con el sucesor vivo y con el visto bueno de la persona, la pestaña vieja se cierra con esta skill.",
               "Rescues from outside a session idle over one hour. With the successor alive and the person's OK, the old tab is closed with this skill.")],
            [t("Esperar a una persona", "Waiting on a person"), "/session-continuity",
             t("Releva a una sesión que solo espera a alguien. Para cerrar la sesión vieja remite a las comprobaciones de esta skill.",
               "Hands off a session that only waits on someone. To close the old session it points to this skill's checks.")],
            [t("Skill del proyecto", "Project skill"), "/session-handoff",
             t("La skill del propio proyecto escribe el relevo y lanza al sucesor. Incrusta el parche canónico para que el handle viaje en la cabecera y en el primer prompt.",
               "The project's own skill writes the handoff and launches the successor. It embeds the canonical patch so the handle travels in the header and in the first prompt.")],
        ],
        "words": [
            t("/wake-sessions encuentra las pestañas que quedaron abiertas tras un relevo y delega aquí el cierre mientras todavía tienen handle.",
              "/wake-sessions finds the tabs left open after a handoff and hands their close here while they still have a handle."),
            t("/session-rescue sirve cuando el predecesor ya no puede hacer su propio relevo. El cierre sigue los pasos de esta skill.",
              "/session-rescue applies when the predecessor can no longer run its own handoff. The close follows this skill's steps."),
            t("/session-continuity relevea a quien espera a una persona. En un proyecto con JITSO cierra con jitso close, no con orca terminal close.",
              "/session-continuity hands off whoever waits on a person. In a JITSO project it closes with jitso close, not with orca terminal close."),
            t("La skill session-handoff de cada proyecto es la que arranca todo. Esta skill pone la parte que cierra el ciclo.",
              "Each project's session-handoff skill starts it all. This skill supplies the part that closes the loop."),
        ]})
    slides.append(quiz(t, 3, t("Repaso · Avisar", "Quiz · Report"), t("Avisar", "Report"), [
        (t("close_status cuando no hay Orca en la máquina?", "close_status when there is no Orca on the machine?"),
         ["failed", "manual", "not_found"], 1,
         t("manual: el agente pide a la persona que cierre la terminal vieja.",
           "manual: the agent asks the person to close the old terminal.")),
        (t("Quién cierra a un predecesor bloqueado, y cuándo?", "Who closes a blocked predecessor, and when?"),
         [t("El sucesor o el coordinador, cuando el sucesor ya registró su handle", "The successor or the coordinator, once the successor has registered its handle"),
          t("El predecesor, al desbloquearse", "The predecessor, once it unblocks"),
          t("Nadie: se deja abierto", "Nobody: it stays open")], 0,
         t("Un bloqueado no puede cerrarse solo, y cerrarlo antes de que el sucesor viva dejaría la sesión sin continuidad.",
           "A blocked session cannot close itself, and closing it before the successor is alive would leave no continuity.")),
        (t("Sin nadie al teclado, qué está permitido?", "With nobody at the keyboard, what is allowed?"),
         [t("Cerrar el único predecessor_handle del archivo, tras las comprobaciones 2.1 a 2.3", "Closing the single predecessor_handle from the file, after checks 2.1 to 2.3"),
          t("Cerrar con --all", "Closing with --all"),
          t("Saltarse el registro", "Skipping the registry")], 0,
         t("Si el cierre falla o falta el handle, el agente registra el resultado, avisa al coordinador y sigue.",
           "If the close fails or the handle is missing, the agent records the outcome, tells the coordinator and carries on.")),
    ], t("El agente anota cómo terminó el cierre y avisa al coordinador. Si el predecesor no puede entregar, cierra otro.",
         "The agent records how the close ended and tells the coordinator. If the predecessor cannot hand off, someone else closes it.")))

    phases = [
        [t("Entregar", "Hand over"), t("Handle, cabecera, prompt", "Handle, header, prompt"),
         t("El agente que entrega el relevo escribe su handle en el archivo y en el prompt del sucesor, y se detiene sin cerrarse.",
           "The outgoing agent writes its handle in the file and in the successor's prompt, then stops without closing itself."), 3],
        [t("Verificar", "Verify"), t("Dirección y registro", "Address and registry"),
         t("El sucesor comprueba su propia dirección y registra el relevo antes de tocar la pestaña vieja.",
           "The successor checks its own address and registers the handoff before it touches the old tab."), 8],
        [t("Cerrar", "Close"), t("Una pestaña, no todas", "One tab, not all"),
         t("El sucesor cierra solo la pestaña del predecesor, con --tab si la pestaña es suya.",
           "The successor closes only the predecessor's tab, with --tab when the tab is its own."), 12],
        [t("Avisar", "Report"), t("Resultado y coordinador", "Outcome and coordinator"),
         t("El agente anota cómo terminó el cierre y avisa al coordinador. Si el predecesor no puede entregar, cierra otro.",
           "The agent records how the close ended and tells the coordinator. If the predecessor cannot hand off, someone else closes it."), 16],
    ]
    return slides, phases


def quiz(t, phase, title, name, questions, summary):
    return {"title": title, "kind": "quiz", "name": name, "phase": phase,
            "questions": [[q, opts, ans, why] for q, opts, ans, why in questions], "summary": summary}
