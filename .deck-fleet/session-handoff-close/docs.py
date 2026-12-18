# -*- coding: utf-8 -*-
# Detail topics, written from SKILL.md and references/canonical-patch.md.
# Each entry: (id, phase, label_es, label_en, html_es, html_en)

M = lambda s: '<span class="ref-mono">%s</span>' % s


def docs():
    D = []

    D.append((1, 0, "Qué es y la regla que no se rompe", "What it is and the rule that never breaks",
"""<p class="ref-kicker">propósito</p>
<h3 class="ref-h2">Cierra la pestaña vieja <span class="ref-grad">desde el sucesor</span></h3>
<p>Tras un relevo de sesión, el sucesor cierra la pestaña del predecesor una vez que verificó su propio arranque y registró su nueva dirección. Dejar abierto al predecesor deja sesiones vivas duplicadas y registros de reanudación dormidos (<span class="ref-mono">asleep (no terminal)</span>) que Orca restaura al abrir el workspace.</p>
<table class="ref-tt"><thead><tr><th>Invariante</th><th>Qué significa</th></tr></thead><tbody>
<tr><td><b>El predecesor no se cierra solo</b></td><td>No cierra su terminal antes de que el sucesor esté verificado como vivo. Una sesión que se cierra a mitad del relevo no puede avisar de un lanzamiento fallido.</td></tr>
<tr><td><b>El sucesor cierra al predecesor</b></td><td>Usa el handle que viaja en el archivo de relevo y en el prompt de lanzamiento, y solo tras verificar su propio arranque y escribir su nuevo handle en el registro.</td></tr>
<tr><td><b>Nunca <span class="ref-mono">--all</span></b></td><td>Durante un relevo solo se cierra el único <span class="ref-mono">predecessor_handle</span> que nombra el archivo de relevo, y solo tras confirmar que <span class="ref-mono">predecessor_handle != successor_handle</span>.</td></tr>
</tbody></table>
<p>Cuándo usarla: al entregar un relevo (el predecesor pasa su handle), al recibirlo (el sucesor verifica, registra y cierra) o cuando un predecesor bloqueado por un límite de uso lo cierra un coordinador tras levantar al sucesor. No sirve para despertar pestañas caídas tras un reinicio (<span class="ref-mono">wake-sessions</span>) ni para delegar una tarea acotada (<span class="ref-mono">agent-orchestration</span>).</p>
<p>Compatibilidad: macOS, Linux, WSL y Windows donde esté instalada la CLI <span class="ref-mono">orca</span>. Sin Orca (terminal simple o sesión en la nube) registra <span class="ref-mono">close_status: manual</span> y pide a la persona que cierre la pestaña vieja.</p>
<p>El ciclo de vida de la sesión (caliente, fría, caída, llena, en espera) está en <span class="ref-mono">session-rescue/references/lifecycle.md</span>. Un predecesor frío que no puede hacer su propio relevo se rescata con <span class="ref-mono">session-rescue</span> y se cierra con estos pasos.</p>""",
"""<p class="ref-kicker">purpose</p>
<h3 class="ref-h2">Close the old tab <span class="ref-grad">from the successor</span></h3>
<p>After a session handoff, the successor closes the predecessor's tab once it has verified its own startup and registered its new address. Leaving the predecessor open leaves duplicate live sessions and sleeping resume records (<span class="ref-mono">asleep (no terminal)</span>) that Orca restores on the next workspace open.</p>
<table class="ref-tt"><thead><tr><th>Invariant</th><th>What it means</th></tr></thead><tbody>
<tr><td><b>The predecessor never closes itself</b></td><td>It does not close its terminal before the successor is verified alive. A session that closes itself mid-handoff cannot report a failed launch.</td></tr>
<tr><td><b>The successor closes the predecessor</b></td><td>It uses the handle carried in the handoff file and the launch prompt, only after verifying its own startup and writing its new handle to the registry.</td></tr>
<tr><td><b>Never <span class="ref-mono">--all</span></b></td><td>During a handoff only the single <span class="ref-mono">predecessor_handle</span> named in the handoff file is closed, and only after confirming <span class="ref-mono">predecessor_handle != successor_handle</span>.</td></tr>
</tbody></table>
<p>When to use it: when handing a session off (the predecessor passes its handle), when receiving one (the successor verifies, registers and closes), or when a predecessor blocked on a usage limit is closed by a coordinator after the successor is up. It is not for waking dropped tabs after a reboot (<span class="ref-mono">wake-sessions</span>) or for delegating a scoped worker task (<span class="ref-mono">agent-orchestration</span>).</p>
<p>Compatibility: macOS, Linux, WSL and Windows wherever the <span class="ref-mono">orca</span> CLI is installed. Without Orca (plain terminal or cloud session) it records <span class="ref-mono">close_status: manual</span> and asks the person to close the old tab.</p>
<p>The session lifecycle (warm, cold, dropped, full, waiting) is in <span class="ref-mono">session-rescue/references/lifecycle.md</span>. A cold predecessor that cannot run a handoff itself is rescued with <span class="ref-mono">session-rescue</span> and then closed by these steps.</p>"""))

    D.append((2, 0, "Sesión saliente (predecesor)", "Outgoing session (predecessor)",
"""<p class="ref-kicker">paso 1</p>
<h3 class="ref-h2">Antes de lanzar al sucesor: <span class="ref-grad">pasar el handle</span></h3>
<p>1. Lee tu propio handle de terminal:</p>
<table class="ref-tt"><thead><tr><th>Sistema</th><th>Comando</th></tr></thead><tbody>
<tr><td>macOS / Linux / WSL (sh, bash, zsh)</td><td><span class="ref-mono">printf '%s\\n' "$ORCA_TERMINAL_HANDLE"</span></td></tr>
<tr><td>Windows PowerShell</td><td><span class="ref-mono">$env:ORCA_TERMINAL_HANDLE</span></td></tr>
<tr><td>Windows cmd</td><td><span class="ref-mono">echo %ORCA_TERMINAL_HANDLE%</span></td></tr>
<tr><td>Si la variable no está definida</td><td><span class="ref-mono">orca terminal list --worktree current --json</span> y reconoce tu panel</td></tr>
</tbody></table>
<p>2. Escribe <span class="ref-mono">Predecessor terminal: &lt;predecessor_handle&gt;</span> y <span class="ref-mono">Predecessor session: &lt;session_id&gt;</span> en la cabecera del archivo de relevo, más <span class="ref-mono">Coordinator: &lt;handle o orca_session_id&gt;</span> si un coordinador o un bot sigue esta sesión.</p>
<p>3. Incluye el handle del predecesor en el primer prompt del sucesor, para que lo trate como una instrucción:</p>
<pre>Read &lt;absolute handoff path&gt; top to bottom, verify startup and register your new handle, then
close predecessor &lt;predecessor_handle&gt; per `session-handoff-close` and continue where it stopped.</pre>
<p>4. Confirma en pantalla que el sucesor arrancó y tiene el archivo, guarda la memoria duradera (<span class="ref-mono">mem_session_summary</span>) y <b>detente</b>. Deja tu propia terminal abierta para que la cierre el sucesor.</p>""",
"""<p class="ref-kicker">step 1</p>
<h3 class="ref-h2">Before launching the successor: <span class="ref-grad">pass the handle</span></h3>
<p>1. Read your own terminal handle:</p>
<table class="ref-tt"><thead><tr><th>System</th><th>Command</th></tr></thead><tbody>
<tr><td>macOS / Linux / WSL (sh, bash, zsh)</td><td><span class="ref-mono">printf '%s\\n' "$ORCA_TERMINAL_HANDLE"</span></td></tr>
<tr><td>Windows PowerShell</td><td><span class="ref-mono">$env:ORCA_TERMINAL_HANDLE</span></td></tr>
<tr><td>Windows cmd</td><td><span class="ref-mono">echo %ORCA_TERMINAL_HANDLE%</span></td></tr>
<tr><td>If the variable is unset</td><td><span class="ref-mono">orca terminal list --worktree current --json</span> and match your pane</td></tr>
</tbody></table>
<p>2. Write <span class="ref-mono">Predecessor terminal: &lt;predecessor_handle&gt;</span> and <span class="ref-mono">Predecessor session: &lt;session_id&gt;</span> in the handoff file header, plus <span class="ref-mono">Coordinator: &lt;handle or orca_session_id&gt;</span> if a coordinator or bot tracks this session.</p>
<p>3. Include the predecessor handle in the successor's first prompt so it is treated as an instruction:</p>
<pre>Read &lt;absolute handoff path&gt; top to bottom, verify startup and register your new handle, then
close predecessor &lt;predecessor_handle&gt; per `session-handoff-close` and continue where it stopped.</pre>
<p>4. Confirm on screen that the successor started and has the file, save durable memory (<span class="ref-mono">mem_session_summary</span>) and <b>stop</b>. Leave your own terminal open for the successor to close.</p>"""))

    D.append((3, 1, "Sesión entrante: verificar y registrar", "Incoming session: verify and register",
"""<p class="ref-kicker">pasos 1 a 3</p>
<h3 class="ref-h2">Antes de empezar el trabajo del proyecto, <span class="ref-grad">en orden</span></h3>
<p>1. <b>Lee el archivo de relevo</b> de arriba abajo y extrae <span class="ref-mono">predecessor_handle</span> y cualquier <span class="ref-mono">coordinator</span>.</p>
<p>2. <b>Verifica tu propia dirección:</b> lee tu <span class="ref-mono">successor_handle</span> (la misma variable de entorno o <span class="ref-mono">orca terminal list --worktree current --json</span>). Confirma que no está vacío y que es distinto de <span class="ref-mono">predecessor_handle</span>.</p>
<p>3. <b>Registra el relevo</b> añadiendo una línea JSON a <span class="ref-mono">&lt;handoffs-dir&gt;/handoff-registry.jsonl</span>, el mismo directorio ignorado por git que el archivo de relevo. Nunca se commitea.</p>
<pre>{"ts":"2026-12-06T03:00:00Z","lineage":"&lt;base&gt;","predecessor":{"name":"&lt;old&gt;","handle":"&lt;old_handle&gt;"},"successor":{"name":"&lt;new&gt;","handle":"&lt;new_handle&gt;"},"handoff_file":"&lt;abs_path&gt;","close_status":"pending"}</pre>
<div class="ref-notes">Los handles de este deck (term_7f2a, term_9b3e, term_c001) son ficticios y solo ilustran el formato.</div>""",
"""<p class="ref-kicker">steps 1 to 3</p>
<h3 class="ref-h2">Before starting project work, <span class="ref-grad">in order</span></h3>
<p>1. <b>Read the handoff file</b> top to bottom and extract <span class="ref-mono">predecessor_handle</span> and any <span class="ref-mono">coordinator</span>.</p>
<p>2. <b>Verify your own address:</b> read your own <span class="ref-mono">successor_handle</span> (the same env var or <span class="ref-mono">orca terminal list --worktree current --json</span>). Confirm it is non-empty and differs from <span class="ref-mono">predecessor_handle</span>.</p>
<p>3. <b>Register the handoff</b> by appending one JSON line to <span class="ref-mono">&lt;handoffs-dir&gt;/handoff-registry.jsonl</span>, the same git-ignored directory as the handoff file. Never commit it.</p>
<pre>{"ts":"2026-12-06T03:00:00Z","lineage":"&lt;base&gt;","predecessor":{"name":"&lt;old&gt;","handle":"&lt;old_handle&gt;"},"successor":{"name":"&lt;new&gt;","handle":"&lt;new_handle&gt;"},"handoff_file":"&lt;abs_path&gt;","close_status":"pending"}</pre>
<div class="ref-notes">The handles in this deck (term_7f2a, term_9b3e, term_c001) are made up and only illustrate the format.</div>"""))

    D.append((4, 2, "Cerrar la pestaña del predecesor", "Close the predecessor tab",
"""<p class="ref-kicker">paso 4</p>
<h3 class="ref-h2">Cuando Orca responde y hay <span class="ref-grad">predecessor_handle</span></h3>
<p>Comprueba primero si el predecesor comparte un panel dividido:</p>
<pre>orca terminal list --worktree current --include-visual-layouts --json</pre>
<table class="ref-tt"><thead><tr><th>Caso</th><th>Qué hacer</th></tr></thead><tbody>
<tr><td><b>Pestaña de un solo panel</b> (lo común)</td><td>Cierra la pestaña entera y espera a la persistencia duradera, para que Orca borre su registro de reanudación.</td></tr>
<tr><td><b>Pestaña dividida compartida</b></td><td>Omite <span class="ref-mono">--tab</span> para que los paneles vecinos sigan abiertos.</td></tr>
</tbody></table>
<pre># macOS / Linux / WSL
orca terminal close --terminal &lt;predecessor_handle&gt; --tab --json &lt;/dev/null

# Windows PowerShell
orca terminal close --terminal &lt;predecessor_handle&gt; --tab --json</pre>""",
"""<p class="ref-kicker">step 4</p>
<h3 class="ref-h2">When Orca is reachable and <span class="ref-grad">predecessor_handle</span> is set</h3>
<p>First check whether the predecessor shares a split pane:</p>
<pre>orca terminal list --worktree current --include-visual-layouts --json</pre>
<table class="ref-tt"><thead><tr><th>Case</th><th>What to do</th></tr></thead><tbody>
<tr><td><b>Single-pane tab</b> (the common case)</td><td>Close the whole tab and wait for durable persistence, so Orca deletes its resume record.</td></tr>
<tr><td><b>Shared split tab</b></td><td>Omit <span class="ref-mono">--tab</span> so sibling panes stay open.</td></tr>
</tbody></table>
<pre># macOS / Linux / WSL
orca terminal close --terminal &lt;predecessor_handle&gt; --tab --json &lt;/dev/null

# Windows PowerShell
orca terminal close --terminal &lt;predecessor_handle&gt; --tab --json</pre>"""))

    D.append((5, 2, "Referencia por plataforma", "Cross-platform reference",
"""<p class="ref-kicker">plataformas</p>
<h3 class="ref-h2">El mismo cierre en <span class="ref-grad">cada sistema</span></h3>
<table class="ref-tt"><thead><tr><th>Plataforma</th><th>Handle propio</th><th>Comando de cierre</th></tr></thead><tbody>
<tr><td>macOS / Linux / WSL (sh, bash, zsh)</td><td><span class="ref-mono">$ORCA_TERMINAL_HANDLE</span></td><td><span class="ref-mono">orca terminal close --terminal "$OLD" --tab --json &lt;/dev/null</span></td></tr>
<tr><td>Windows PowerShell</td><td><span class="ref-mono">$env:ORCA_TERMINAL_HANDLE</span></td><td><span class="ref-mono">orca terminal close --terminal $old --tab --json</span></td></tr>
<tr><td>Windows cmd</td><td><span class="ref-mono">%ORCA_TERMINAL_HANDLE%</span></td><td><span class="ref-mono">orca terminal close --terminal %OLD% --tab --json &lt; NUL</span></td></tr>
<tr><td>Sin Orca (terminal simple o nube)</td><td>no aplica</td><td>Registra <span class="ref-mono">close_status: "manual"</span> y pide a la persona que cierre la pestaña vieja</td></tr>
</tbody></table>""",
"""<p class="ref-kicker">platforms</p>
<h3 class="ref-h2">The same close on <span class="ref-grad">every system</span></h3>
<table class="ref-tt"><thead><tr><th>Platform</th><th>Own handle</th><th>Close command</th></tr></thead><tbody>
<tr><td>macOS / Linux / WSL (sh, bash, zsh)</td><td><span class="ref-mono">$ORCA_TERMINAL_HANDLE</span></td><td><span class="ref-mono">orca terminal close --terminal "$OLD" --tab --json &lt;/dev/null</span></td></tr>
<tr><td>Windows PowerShell</td><td><span class="ref-mono">$env:ORCA_TERMINAL_HANDLE</span></td><td><span class="ref-mono">orca terminal close --terminal $old --tab --json</span></td></tr>
<tr><td>Windows cmd</td><td><span class="ref-mono">%ORCA_TERMINAL_HANDLE%</span></td><td><span class="ref-mono">orca terminal close --terminal %OLD% --tab --json &lt; NUL</span></td></tr>
<tr><td>No Orca runtime (plain terminal / cloud)</td><td>n/a</td><td>Record <span class="ref-mono">close_status: "manual"</span>; ask the person to close the old tab</td></tr>
</tbody></table>"""))

    D.append((6, 3, "Anotar el resultado y avisar", "Record the outcome and notify",
"""<p class="ref-kicker">pasos 5 y 6</p>
<h3 class="ref-h2">Cuatro resultados, <span class="ref-grad">un aviso</span></h3>
<p>5. <b>Anota el resultado:</b> añade una segunda línea JSON (o actualiza el registro) con <span class="ref-mono">close_status</span>.</p>
<table class="ref-tt"><thead><tr><th>close_status</th><th>Cuándo</th></tr></thead><tbody>
<tr><td><span class="ref-mono">closed</span></td><td><span class="ref-mono">orca terminal close</span> devolvió <span class="ref-mono">"ok": true</span></td></tr>
<tr><td><span class="ref-mono">not_found</span></td><td>el handle ya no existe (<span class="ref-mono">terminal_handle_stale</span> o desconocido). No reintentes a ciegas</td></tr>
<tr><td><span class="ref-mono">failed</span></td><td>cualquier otro error. Guarda el mensaje exacto</td></tr>
<tr><td><span class="ref-mono">manual</span></td><td>no hay Orca en esta máquina: avisa a la persona para que cierre la terminal vieja</td></tr>
</tbody></table>
<p>6. <b>Avisa al coordinador o al bot</b> cuando el relevo nombra uno. Escribe un cuerpo de texto plano en un archivo temporal y envíalo:</p>
<pre>orca orchestration send --to &lt;coordinator&gt; --type info --subject "handoff: &lt;successor_name&gt;" --body-file &lt;file&gt; --json</pre>
<p>El cuerpo lista <span class="ref-mono">predecessor_handle</span>, <span class="ref-mono">successor_handle</span>, <span class="ref-mono">handoff_file</span> y <span class="ref-mono">close_status</span>. Con <span class="ref-mono">not_found</span> o <span class="ref-mono">failed</span>, márcalo de forma explícita para que el coordinador o la persona verifique que no queda una pestaña duplicada.</p>
<p><b>Hecho significa:</b> el registro está escrito, la pestaña del predecesor está cerrada (o se informó <span class="ref-mono">not_found</span> o <span class="ref-mono">failed</span> al coordinador o a la persona) y el coordinador tiene el handle nuevo.</p>""",
"""<p class="ref-kicker">steps 5 and 6</p>
<h3 class="ref-h2">Four outcomes, <span class="ref-grad">one message</span></h3>
<p>5. <b>Record the outcome:</b> append a second JSON line (or update the record) with <span class="ref-mono">close_status</span>.</p>
<table class="ref-tt"><thead><tr><th>close_status</th><th>When</th></tr></thead><tbody>
<tr><td><span class="ref-mono">closed</span></td><td><span class="ref-mono">orca terminal close</span> returned <span class="ref-mono">"ok": true</span></td></tr>
<tr><td><span class="ref-mono">not_found</span></td><td>handle already gone (<span class="ref-mono">terminal_handle_stale</span> or unknown). Do not retry blindly</td></tr>
<tr><td><span class="ref-mono">failed</span></td><td>any other error. Keep the exact error message</td></tr>
<tr><td><span class="ref-mono">manual</span></td><td>no Orca runtime on this machine: tell the person to close the old terminal</td></tr>
</tbody></table>
<p>6. <b>Notify the coordinator or bot</b> when the handoff names one. Write a short plain-text body to a scratch file and send it:</p>
<pre>orca orchestration send --to &lt;coordinator&gt; --type info --subject "handoff: &lt;successor_name&gt;" --body-file &lt;file&gt; --json</pre>
<p>The body lists <span class="ref-mono">predecessor_handle</span>, <span class="ref-mono">successor_handle</span>, <span class="ref-mono">handoff_file</span> and <span class="ref-mono">close_status</span>. If <span class="ref-mono">close_status</span> is <span class="ref-mono">not_found</span> or <span class="ref-mono">failed</span>, flag it explicitly so the coordinator or the person can verify no duplicate tab remains.</p>
<p><b>Done means:</b> the registry entry is written, the predecessor tab is closed (or <span class="ref-mono">not_found</span> or <span class="ref-mono">failed</span> is reported to the coordinator or the person), and the coordinator has the new handle.</p>"""))

    D.append((7, 3, "Cuando el predecesor no puede entregar", "When the predecessor cannot hand off",
"""<p class="ref-kicker">respaldo</p>
<h3 class="ref-h2">Bloqueado, congelado o <span class="ref-grad">caído</span></h3>
<p>Cuando la sesión saliente está bloqueada en el menú de límite de uso o semanal (<span class="ref-mono">blocked (usage-limit)</span>), congelada o caída:</p>
<ol>
<li>El coordinador (por ejemplo un bot) o la persona lanza al sucesor apuntando al transcript viejo (sin <span class="ref-mono">claude --resume</span> si pasa de 700k o si un PID vivo sigue siendo su dueño), y pasa en el brief el handle de la terminal vieja.</li>
<li>Espera a que el sucesor confirme que vive y que registró su nuevo handle.</li>
<li>El sucesor (paso 4 de la sesión entrante) o el coordinador cierra la pestaña bloqueada: <span class="ref-mono">orca terminal close --terminal &lt;old_handle&gt; --tab --json</span>.</li>
<li>Si la entrada vieja no tiene handle de terminal (<span class="ref-mono">asleep (no terminal)</span>), no se puede apuntar con <span class="ref-mono">--terminal</span>: sigue <span class="ref-mono">wake-sessions</span>, apartado de entradas fantasma.</li>
</ol>""",
"""<p class="ref-kicker">fallback</p>
<h3 class="ref-h2">Blocked, frozen or <span class="ref-grad">crashed</span></h3>
<p>When the outgoing session is blocked on a usage or weekly limit menu (<span class="ref-mono">blocked (usage-limit)</span>), frozen or crashed:</p>
<ol>
<li>The coordinator (for example a bot) or the person launches the successor pointing to the old transcript path (without <span class="ref-mono">claude --resume</span> if over 700k or still owned by a live PID), passing the old terminal handle in the brief.</li>
<li>Wait for the successor to confirm it is alive and has registered its new handle.</li>
<li>Either the successor (step 4 of the incoming session) or the coordinator closes the blocked predecessor tab: <span class="ref-mono">orca terminal close --terminal &lt;old_handle&gt; --tab --json</span>.</li>
<li>If the old entry has no terminal handle (<span class="ref-mono">asleep (no terminal)</span>), it cannot be targeted with <span class="ref-mono">--terminal</span>: follow <span class="ref-mono">wake-sessions</span>, ghost entries section.</li>
</ol>"""))

    D.append((8, 3, "Sin nadie al teclado", "With nobody at the keyboard",
"""<p class="ref-kicker">desatendido</p>
<h3 class="ref-h2">Qué se permite <span class="ref-grad">sin supervisión</span></h3>
<p>Cerrar el único <span class="ref-mono">predecessor_handle</span> que nombra el archivo de relevo está autorizado sin supervisión una vez que se cumplen los pasos 2.1 a 2.3 y <span class="ref-mono">predecessor_handle != successor_handle</span>.</p>
<p>Nunca ejecutes <span class="ref-mono">--all</span> sin supervisión. Si el cierre falla o falta el handle, registra el resultado, avisa al coordinador y continúa.</p>""",
"""<p class="ref-kicker">unattended</p>
<h3 class="ref-h2">What is allowed <span class="ref-grad">without supervision</span></h3>
<p>Closing the single <span class="ref-mono">predecessor_handle</span> named in the handoff file is authorized unattended once steps 2.1 to 2.3 succeed and <span class="ref-mono">predecessor_handle != successor_handle</span>.</p>
<p>Never run <span class="ref-mono">--all</span> unattended. If closing fails or the handle is missing, record the outcome, notify the coordinator and continue.</p>"""))

    D.append((9, 3, "Parche canónico para skills de proyecto", "Canonical patch for project skills",
"""<p class="ref-kicker">references/canonical-patch.md</p>
<h3 class="ref-h2">Tres cambios en la skill <span class="ref-grad">session-handoff</span> de un proyecto</h3>
<p>Pega este contrato en la skill <span class="ref-mono">session-handoff</span> del proyecto:</p>
<p><b>1. En la cabecera de <span class="ref-mono">templates/handoff.md</span></b>, dos líneas bajo <span class="ref-mono">&gt; Repo:</span> para que el handle siempre viaje:</p>
<pre>&gt; Predecessor: `&lt;predecessor-name&gt;` (session `&lt;predecessor-session-id&gt;`, terminal `&lt;predecessor-terminal-handle or none&gt;`).
&gt; Coordinator to notify: `&lt;coordinator handle / orca_session_id or none&gt;`.</pre>
<p><b>2. En <span class="ref-mono">references/successor-launch.md</span>, apartado El primer prompt:</b> pasa el handle de forma explícita.</p>
<pre>&gt; Read `&lt;absolute path to the handoff&gt;` top to bottom, verify your own handle and register the handoff, close predecessor `&lt;predecessor-terminal-handle&gt;` per `session-handoff-close`, and continue that session exactly where it stopped.</pre>
<p><b>3. En el mismo archivo, apartado Después de que el sucesor arranca:</b> sustituye el viejo párrafo "Deja abierta la terminal del predecesor".</p>
<p>Los últimos actos del predecesor, en orden: confirmar en pantalla que el sucesor arrancó y tiene el archivo; guardar lo duradero en memoria (<span class="ref-mono">mem_session_summary</span>; el relevo es desechable y está ignorado por git, la memoria no); detenerse sin cerrar su propia terminal antes de confirmar al sucesor vivo.</p>
<p>El <b>sucesor</b> cierra la pestaña del predecesor cuando leyó el relevo, verificó su propio handle, añadió la entrada a <span class="ref-mono">&lt;handoffs-dir&gt;/handoff-registry.jsonl</span> y avisó al coordinador (si se nombra) con ambos handles:</p>
<pre>orca terminal close --terminal &lt;predecessor-terminal-handle&gt; --tab --json &lt;/dev/null</pre>
<p>Usa <span class="ref-mono">--tab</span> para una pestaña de un solo panel (omítelo si otro panel vivo la comparte; en Windows PowerShell omite <span class="ref-mono">&lt;/dev/null</span>). Si el predecesor no puede entregar (límite de uso, congelado, caído) o el cierre falla, avisa al coordinador o a la persona para que lo cierre.</p>""",
"""<p class="ref-kicker">references/canonical-patch.md</p>
<h3 class="ref-h2">Three changes to a project's <span class="ref-grad">session-handoff</span> skill</h3>
<p>Drop this contract into the project's <span class="ref-mono">session-handoff</span> skill:</p>
<p><b>1. In the header of <span class="ref-mono">templates/handoff.md</span></b>, two lines under <span class="ref-mono">&gt; Repo:</span> so the handle always travels:</p>
<pre>&gt; Predecessor: `&lt;predecessor-name&gt;` (session `&lt;predecessor-session-id&gt;`, terminal `&lt;predecessor-terminal-handle or none&gt;`).
&gt; Coordinator to notify: `&lt;coordinator handle / orca_session_id or none&gt;`.</pre>
<p><b>2. In <span class="ref-mono">references/successor-launch.md</span>, section The first prompt:</b> pass the handle explicitly.</p>
<pre>&gt; Read `&lt;absolute path to the handoff&gt;` top to bottom, verify your own handle and register the handoff, close predecessor `&lt;predecessor-terminal-handle&gt;` per `session-handoff-close`, and continue that session exactly where it stopped.</pre>
<p><b>3. In the same file, section After the successor is up:</b> replace the old "Leave the predecessor's terminal open" paragraph.</p>
<p>The predecessor's last acts, in order: confirm on screen that the successor started and has the file; persist anything durable to memory (<span class="ref-mono">mem_session_summary</span>; the handoff is disposable and git-ignored, memory is not); stop without closing its own terminal before the successor is confirmed alive.</p>
<p>The <b>successor</b> closes the predecessor's tab once it has read the handoff, verified its own handle, appended the entry to <span class="ref-mono">&lt;handoffs-dir&gt;/handoff-registry.jsonl</span> and notified the coordinator (when named) with both handles:</p>
<pre>orca terminal close --terminal &lt;predecessor-terminal-handle&gt; --tab --json &lt;/dev/null</pre>
<p>Use <span class="ref-mono">--tab</span> for a single-pane tab (omit it if another live pane shares the tab; on Windows PowerShell omit <span class="ref-mono">&lt;/dev/null</span>). If the predecessor cannot hand off (usage limit, frozen, crashed) or closing fails, notify the coordinator or the person to close it.</p>"""))

    D.append((10, 3, "Con otras skills", "With other skills",
"""<p class="ref-kicker">ciclo de vida</p>
<h3 class="ref-h2">Quién la llama y <span class="ref-grad">quién viene antes</span></h3>
<table class="ref-tt"><thead><tr><th>Situación</th><th>Skill</th></tr></thead><tbody>
<tr><td>Contexto casi lleno, la sesión aún puede actuar</td><td><span class="ref-mono">session-handoff</span> del proyecto, luego <span class="ref-mono">session-handoff-close</span></td></tr>
<tr><td>Sesión inactiva más de una hora (caché fría)</td><td><span class="ref-mono">session-rescue</span>, luego el cierre con esta skill</td></tr>
<tr><td>Bloqueada por un límite de uso</td><td>no está viva: relevo desde su transcript con <span class="ref-mono">session-rescue</span>, luego <span class="ref-mono">session-handoff-close</span></td></tr>
<tr><td>Pestañas caídas por un reinicio, cadenas de relevo superadas, entradas fantasma</td><td><span class="ref-mono">wake-sessions</span>, que delega aquí el cierre del predecesor</td></tr>
<tr><td>Espera a una persona sin nada más que hacer</td><td><span class="ref-mono">session-continuity</span>. En un proyecto Orca cierra con <span class="ref-mono">orca terminal close --terminal &lt;handle&gt; --tab</span> y esta skill tiene las comprobaciones. En un proyecto JITSO cierra con <span class="ref-mono">jitso close</span>, nunca con <span class="ref-mono">orca terminal close</span></td></tr>
<tr><td>Lanzar y dirigir workers</td><td><span class="ref-mono">agent-orchestration</span> (no es esta skill)</td></tr>
</tbody></table>
<p>La tabla completa del ciclo de vida está en <span class="ref-mono">session-rescue/references/lifecycle.md</span>.</p>""",
"""<p class="ref-kicker">lifecycle</p>
<h3 class="ref-h2">Who calls it and <span class="ref-grad">what comes before</span></h3>
<table class="ref-tt"><thead><tr><th>Situation</th><th>Skill</th></tr></thead><tbody>
<tr><td>Context nearly full, the session can still act</td><td>the project's <span class="ref-mono">session-handoff</span>, then <span class="ref-mono">session-handoff-close</span></td></tr>
<tr><td>Session idle over 1 hour (cold cache)</td><td><span class="ref-mono">session-rescue</span>, then the close with this skill</td></tr>
<tr><td>Blocked on a usage limit</td><td>not alive: hand off from its transcript with <span class="ref-mono">session-rescue</span>, then <span class="ref-mono">session-handoff-close</span></td></tr>
<tr><td>Tabs dropped by a reboot, superseded handoff chains, ghost entries</td><td><span class="ref-mono">wake-sessions</span>, which hands the predecessor's close to this skill</td></tr>
<tr><td>Waiting on a person with nothing else to do</td><td><span class="ref-mono">session-continuity</span>. In an Orca project it closes with <span class="ref-mono">orca terminal close --terminal &lt;handle&gt; --tab</span> and this skill has the checks. In a JITSO project it closes with <span class="ref-mono">jitso close</span>, never <span class="ref-mono">orca terminal close</span></td></tr>
<tr><td>Launching and steering workers</td><td><span class="ref-mono">agent-orchestration</span> (not this skill)</td></tr>
</tbody></table>
<p>The full lifecycle table is in <span class="ref-mono">session-rescue/references/lifecycle.md</span>.</p>"""))
    return D
