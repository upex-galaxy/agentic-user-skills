#!/usr/bin/env python3
"""Read-only survey of the Claude Code sessions behind Orca tabs: the dry run of wake-sessions.

For every tab it reports the state, the session it maps to and on what evidence, the context size,
the account the folder resolves, who already owns the transcript, and what it would do. It reads
(`orca ... list/read`, `ps`, `git`, `direnv exec`, Claude's session registry and transcripts) and
writes nothing: no file, no terminal input, no message.

Python 3 standard library only. `--self-check` runs offline checks.
"""

import argparse
import glob
import json
import os
import re
import subprocess
import sys
import time

UUID = r"[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}"
RESUME_HEAD = "Resume this session with"
RESUME_CMD = re.compile(r"claude\b.*?(?:--resume|\s-r)[ =]+(?:\"([^\"]+)\"|'([^']+)'|(\S+))")
# Claude prints the settings a resume needs in front of the command, e.g. CLAUDE_CODE_EXPERIMENTAL_CODE_MODE=1.
RESUME_ENV = re.compile(r"((?:\bCLAUDE_[A-Z0-9_]+=[\w.-]+\s+)+)claude\b")
STATUS_ID = re.compile(r"Session ID:\s*(" + UUID + ")")
# Footers of pickers and dialogs. A working turn shows "esc to interrupt", which stays out.
MENU = re.compile(r"Enter to (?:resume|confirm|select|continue)|Esc to (?:cancel|close|exit)|Do you want to proceed\?")
# Usage / weekly limit gates: a live Claude process sits on this menu and cannot work, so it is NOT alive.
USAGE_LIMIT = re.compile(
    r"(?:hit|reached|exceeded)\s+(?:your\s+)?(?:weekly|5-hour|session|usage)\s+limit"
    r"|weekly\s+limit\s+reached"
    r"|stop and wait for limit to reset"
    r"|switch to extra usage",
    re.IGNORECASE,
)
HANDOFF_CHAIN = re.compile(r"(?:-handoff-(\d+))+$", re.IGNORECASE)
GENERIC_TITLES = {"", "claude", "claude code", "claude · resume", "terminal", "zsh", "bash"}
TAIL_BYTES = 1_000_000
# The status line of a live Claude tab prints "Cache: ... COLD" once the one-hour prompt cache expired.
CACHE_COLD = re.compile(r"Cache:\s*\S*\s*COLD")
COLD_AFTER = 3600  # seconds idle before a prompt cache is cold


def run(cmd, env=None, timeout=60):
    try:
        done = subprocess.run(cmd, capture_output=True, text=True, timeout=timeout, env=env, stdin=subprocess.DEVNULL)
    except (OSError, subprocess.TimeoutExpired) as error:
        return 127, "", str(error)
    return done.returncode, done.stdout, done.stderr


def orca(*args):
    code, out, err = run([os.environ.get("ORCA_BIN", "orca"), *args, "--json"])
    try:
        data = json.loads(out)
    except ValueError:
        raise RuntimeError(f"orca {' '.join(args)} failed ({code}): {(err or out).strip()[:300]}")
    if not data.get("ok", False):
        raise RuntimeError(f"orca {' '.join(args)}: {json.dumps(data.get('error'))[:300]}")
    return data["result"]


# --- screens ---------------------------------------------------------------

def lines_of(tail):
    return [line.rstrip() for line in tail if line.strip()]


def resume_line(tail):
    """(value, fresh, env prefix) from the last "Resume this session with" block, else (None, False, "").

    Fresh means nothing happened in the shell afterwards: at most the prompt follows the command.
    """
    lines = lines_of(tail)
    for index in range(len(lines) - 1, -1, -1):
        if RESUME_HEAD not in lines[index]:
            continue
        for offset, line in enumerate(lines[index + 1:index + 3], start=index + 1):
            found = RESUME_CMD.search(line)
            if found:
                value = next(group for group in found.groups() if group)
                env = RESUME_ENV.search(line)
                return value, len(lines) - offset - 1 <= 1, env.group(1) if env else ""
        return None, False, ""
    return None, False, ""


def has_menu(tail):
    return bool(MENU.search("\n".join(lines_of(tail)[-6:])))


def has_usage_limit(tail):
    return bool(USAGE_LIMIT.search("\n".join(lines_of(tail)[-20:])))


def handoff_lineage(title):
    """Return (base_lower, generation) for a `...-handoff-NN` chain, else (None, None)."""
    cleaned = clean_title(title)
    match = HANDOFF_CHAIN.search(cleaned)
    if not match:
        return None, None
    base = cleaned[:match.start()].strip().lower()
    if not base:
        return None, None
    return base, int(match.group(1))


def status_id(tail):
    found = STATUS_ID.findall("\n".join(lines_of(tail)[-12:]))
    return found[-1] if found else None


def clean_title(title):
    return re.sub(r"^[^\w\[/]+", "", (title or "").strip())


# --- transcripts -----------------------------------------------------------

def config_dirs():
    override = os.environ.get("WAKE_SESSIONS_CONFIG_DIRS")
    found = override.split(os.pathsep) if override else glob.glob(os.path.expanduser("~/.claude*"))
    return sorted(d for d in found if os.path.isdir(os.path.join(d, "projects")))


def project_slug(path):
    return re.sub(r"[^a-zA-Z0-9]", "-", path)


def entries(path, whole=False):
    with open(path, "rb") as handle:
        size = handle.seek(0, os.SEEK_END)
        start = 0 if whole else max(0, size - TAIL_BYTES)
        handle.seek(start)
        chunk = handle.read()
    rows = chunk.split(b"\n")[1 if start else 0:]
    for raw in rows:
        try:
            row = json.loads(raw)
        except ValueError:
            continue
        if isinstance(row, dict):
            yield row


def read_transcript(path):
    info = {"path": path, "context": None, "model": None, "titles": set(), "mode": None, "last_text": ""}

    def scan(whole):
        for row in entries(path, whole):
            kind = row.get("type")
            if kind in ("custom-title", "agent-name", "ai-title"):
                title = row.get("customTitle") or row.get("agentName") or row.get("aiTitle")
                if title:
                    info["titles"].add(clean_title(title))
            elif kind == "permission-mode":
                info["mode"] = row.get("permissionMode")
            elif kind == "assistant" and not row.get("isSidechain"):
                message = row.get("message") or {}
                if message.get("model") == "<synthetic>":
                    continue
                usage = message.get("usage")
                if usage:
                    info["context"] = sum(usage.get(key) or 0 for key in (
                        "input_tokens", "cache_read_input_tokens", "cache_creation_input_tokens", "output_tokens"))
                    info["model"] = message.get("model")
                text = " ".join(part.get("text", "") for part in message.get("content") or []
                                if isinstance(part, dict) and part.get("type") == "text")
                if text.strip():
                    info["last_text"] = text

    scan(False)
    if info["context"] is None:
        scan(True)
    return info


class Transcripts:
    def __init__(self, dirs):
        self.dirs = dirs
        self.cache = {}

    def info(self, path):
        if path not in self.cache:
            self.cache[path] = read_transcript(path)
        return self.cache[path]

    def paths(self, session_id):
        if not re.fullmatch(UUID, session_id or ""):
            return []
        return [p for d in self.dirs for p in glob.glob(os.path.join(d, "projects", "*", session_id + ".jsonl"))]

    def in_folder(self, folder):
        slug = project_slug(folder)
        return [p for d in self.dirs for p in glob.glob(os.path.join(d, "projects", slug, "*.jsonl"))]

    def by_title(self, folder, title):
        return {session_of(p) for p in self.in_folder(folder) if title in self.info(p)["titles"]}

    def by_message(self, folder, message):
        needle = " ".join(message.split())[:160]
        if len(needle) < 40:
            return set()
        return {session_of(p) for p in self.in_folder(folder)
                if needle in " ".join(self.info(p)["last_text"].split())}


def session_of(path):
    return os.path.basename(path)[:-len(".jsonl")]


def judge(sources):
    """Turn {source: set of ids} into (id, verdict, evidence).

    certain: a fresh resume line naming one session with nothing disagreeing, or two independent
    sources agreeing. Everything else is doubt, and doubt is never resumed.
    """
    unique = {name: next(iter(ids)) for name, ids in sources.items() if len(ids) == 1}
    evidence = [name for name in sources if sources[name]]
    if not unique:
        return None, "doubt" if evidence else "none", evidence
    if len(set(unique.values())) > 1:
        return None, "conflict", evidence
    session = next(iter(unique.values()))
    if "resume-line" in unique or len(unique) >= 2:
        return session, "certain", list(unique)
    return session, "doubt", list(unique)


def gather_sources(store, folder, tail, titles, message):
    sources = {}
    value, fresh, _ = resume_line(tail)
    if value:
        ids = {value} if re.fullmatch(UUID, value) and store.paths(value) else store.by_title(folder, clean_title(value))
        sources["resume-line" if fresh else "old-resume-line"] = ids
    shown = status_id(tail)
    if shown:
        sources["status-bar"] = {shown}
    wanted = {clean_title(t) for t in titles if t}
    ids = set()
    for title in wanted:
        if title.lower() not in GENERIC_TITLES:
            ids |= store.by_title(folder, title)
    if ids:
        sources["title"] = ids
    if message:
        ids = store.by_message(folder, message)
        if ids:
            sources["last-message"] = ids
    return sources


# --- processes -------------------------------------------------------------

def pane_env(ps_output):
    """Only the two Orca identifiers leave this function: the rest of a process environment holds secrets."""
    return dict(re.findall(r"(?:^|\s)(ORCA_PANE_KEY|ORCA_TERMINAL_HANDLE)=(\S+)", ps_output))


def process_alive(pid, started):
    env = dict(os.environ, TZ="UTC", LC_ALL="C")
    code, out, _ = run(["ps", "-o", "lstart=", "-p", str(pid)], env=env)
    if code != 0 or not out.strip():
        return False
    # A recycled pid starts at another time than the registry recorded.
    return not started or " ".join(out.split()) == " ".join(str(started).split())


def live_sessions(dirs):
    found = []
    for directory in dirs:
        for path in glob.glob(os.path.join(directory, "sessions", "*.json")):
            try:
                with open(path) as handle:
                    row = json.load(handle)
                pid = int(row["pid"])
            except (OSError, ValueError, KeyError, TypeError):
                continue
            if not process_alive(pid, row.get("procStart")):
                continue
            _, out, _ = run(["ps", "eww", "-o", "command=", "-p", str(pid)])
            ids = pane_env(out)
            found.append({"pid": pid, "session": row.get("sessionId"), "name": row.get("name"),
                          "status": row.get("status"), "kind": row.get("kind"), "dir": directory,
                          "pane": ids.get("ORCA_PANE_KEY"), "handle": ids.get("ORCA_TERMINAL_HANDLE")})
    return found


def command_lines():
    _, out, _ = run(["ps", "-axo", "pid=,command="])
    rows = []
    for line in out.splitlines():
        pid, _, command = line.strip().partition(" ")
        if re.match(r"(?:\S*/)?claude(?:\s|$)", command.strip()):
            rows.append((int(pid), command.strip()))
    return rows


def owners(session, names, live, commands):
    found = {p["pid"] for p in live if p["session"] == session}
    wanted = [session, *[n for n in names if n and n.lower() not in GENERIC_TITLES]]
    for pid, command in commands:
        if "--fork-session" in command:
            continue
        for value in wanted:
            # A name may hold spaces, so it must end the command or meet a flag. An id ends at any space.
            end = r"(?:\s|$)" if value == session else r"(?:\s+-|$)"
            if re.search(r"(?:--resume|--session-id|\s-r)[ =]+" + re.escape(value) + end, command):
                found.add(pid)
    return sorted(found)


# --- folder ----------------------------------------------------------------

def account_for(folder):
    """(config dir the folder resolves, problem)."""
    default = os.path.expanduser("~/.claude")
    code, out, err = run(["direnv", "exec", folder, "printenv", "CLAUDE_CONFIG_DIR"])
    if code == 127:
        return os.environ.get("CLAUDE_CONFIG_DIR") or default, "direnv unavailable: account read from this process"
    if "is blocked" in err:
        return None, "direnv blocks the .envrc of this folder"
    return out.strip() or default, None


def checkout(folder):
    _, branch, _ = run(["git", "-C", folder, "branch", "--show-current"])
    _, head, _ = run(["git", "-C", folder, "symbolic-ref", "--short", "refs/remotes/origin/HEAD"])
    _, dirty, _ = run(["git", "-C", folder, "status", "--porcelain"])
    return {"branch": branch.strip() or "(detached)", "default": head.strip().split("/", 1)[-1] or None,
            "dirty": len(dirty.splitlines())}


# --- survey ----------------------------------------------------------------

def cache_state(row, now, cold_after, tail=()):
    """warm / cold / ? for a row. The status line wins; else time since the transcript last moved."""
    if CACHE_COLD.search("\n".join(lines_of(tail)[-12:])):
        return "cold"
    idle = row.get("idle")
    if idle is None:
        return "?"
    if row["state"] == "alive (busy)" or idle < cold_after:
        return "warm"
    return "cold"


def decide(row, warn, handoff):
    """The action for a row, behind the cold-cache gate: a cold session is never resumed or messaged."""
    action = decide_state(row, warn, handoff)
    if row.get("cache") == "cold" and action.startswith(("would resume", "hand off", "leave: already running")):
        return f"cold cache: do not resume or message; route to session-rescue ({action})"
    return action


def decide_state(row, warn, handoff):
    state = row["state"]
    if row.get("self"):
        return "this session"
    if state == "chat":
        return "leave: Orca chat, not a tab to resume"
    if state == "blocked (usage-limit)":
        return "tell the owner: blocked on usage limit (not alive)"
    if len(row.get("owners") or []) > 1 and state.startswith("alive"):
        return "TWO OWNERS: confirm which tab to close"
    if row.get("superseded_by"):
        if state == "asleep (no terminal)":
            return f"ghost entry: superseded by {row['superseded_by']} (no terminal handle)"
        return f"offer to close: superseded by {row['superseded_by']} (confirm first)"
    if state in ("menu", "waiting"):
        return "tell the owner: waiting on a human"
    if state.startswith("alive"):
        action = "leave: already running"
    elif state == "other-harness":
        return "out of scope: not Claude Code"
    elif state == "shell":
        return "nothing to resume"
    elif row["verdict"] != "certain":
        return f"do not resume: session {row['verdict']}"
    elif row["owners"]:
        return "do not resume: already open in pid " + ", ".join(map(str, row["owners"]))
    elif row["problem"]:
        return "do not resume: " + row["problem"]
    elif row["context"] is None:
        return "do not resume: context size unknown"
    elif row["context"] >= handoff:
        return "hand off to a new session instead of --resume"
    else:
        action = "would resume"
    size = row.get("context") or 0
    if size >= handoff:
        action += "; context over the handoff line"
    elif size >= warn:
        action += "; warn: large context"
    return action


def mark_superseded(rows):
    """Flag tabs superseded by a newer healthy alive handoff or sharing a live session."""
    healthy_alive = [r for r in rows if (r.get("state") or "").startswith("alive")]
    lineages = {}
    for row in rows:
        base, gen = handoff_lineage(row.get("title") or "")
        if base is not None:
            lineages.setdefault(base, []).append((gen, row))
    # A plain `<base>` tab in the same workspace is generation 0 of that lineage.
    for row in rows:
        base, gen = handoff_lineage(row.get("title") or "")
        if base is None:
            key = clean_title(row.get("title") or "").lower()
            if key in lineages:
                lineages[key].append((0, row))
    for members in lineages.values():
        alive_gens = [(gen, r) for gen, r in members if (r.get("state") or "").startswith("alive")]
        if not alive_gens:
            continue
        newest_gen, newest = max(alive_gens, key=lambda item: item[0])
        label = f"{newest['title']} ({newest['handle'] or 'no handle'})"
        for gen, row in members:
            if row is newest or gen >= newest_gen:
                continue
            row["superseded_by"] = label
            row["close_candidate"] = True
    alive_by_session = {r["session"]: r for r in healthy_alive if r.get("session")}
    alive_by_orca = {r["orca_session_id"]: r for r in healthy_alive if r.get("orca_session_id")}
    for row in rows:
        if row.get("superseded_by") or (row.get("state") or "").startswith("alive") or row.get("state") == "chat":
            continue
        match = (alive_by_session.get(row.get("session"))
                 or alive_by_orca.get(row.get("orca_session_id")))
        if match and match is not row:
            row["superseded_by"] = f"{match['title']} ({match['handle'] or 'no handle'})"
            row["close_candidate"] = True


def survey(selector, store, live, commands, args):
    global COLD_AFTER
    COLD_AFTER = args.cold_after
    terminals = orca("terminal", "list", "--worktree", selector)["terminals"]
    agents = orca("agent", "list", "--worktree", selector)["agents"]
    by_pane = {a.get("paneKey"): a for a in agents if a.get("kind") == "terminal"}
    rows = []
    seen = set()
    for terminal in terminals:
        pane = f"{terminal.get('tabId')}:{terminal.get('leafId')}"
        seen.add(pane)
        screen = orca("terminal", "read", "--terminal", terminal["handle"], "--screen")["terminal"]
        rows.append(row_for(store, live, commands, terminal, pane, by_pane.get(pane), screen.get("tail") or []))
    for pane, agent in by_pane.items():
        if pane not in seen:
            terminal = {"worktreePath": (agent.get("worktreeId") or "").split("::", 1)[-1], "ptyId": None}
            rows.append(row_for(store, live, commands, terminal, pane, agent, []))
    rows += [chat_row(a) for a in agents if a.get("kind") == "chat"]
    claimed = {}
    for row in rows:
        if row["session"] and row["verdict"] == "certain":
            claimed.setdefault(row["session"], []).append(row)
    for group in claimed.values():
        if len(group) > 1:
            for row in group:
                if not row["state"].startswith("alive"):
                    row["verdict"] = "claimed by two tabs"
    mark_superseded(rows)
    for row in rows:
        row["action"] = decide(row, args.warn, args.handoff)
    return rows


def blank_row(title, handle, pane, folder, pty):
    return {"title": title, "handle": handle, "pane": pane, "folder": folder, "pty": pty, "state": None,
            "session": None, "orca_session_id": None, "verdict": "none", "evidence": [], "context": None,
            "model": None, "mode": None, "env": "", "account": None, "problem": None, "owners": [],
            "notes": [], "idle": None, "cache": "?", "self": False, "superseded_by": None, "close_candidate": False}


def chat_row(agent):
    """An Orca chat has no tab to type into. It is listed so the map and the shared checkout are complete."""
    session = agent.get("orcaSessionId")
    folder = (agent.get("worktreeId") or "").split("::", 1)[-1]
    row = blank_row(agent.get("title") or "(untitled chat)", f"orca_session_id:{session}",
                    agent.get("paneKey") or str(session), folder, False)
    row.update(state="chat", verdict="orca chat", evidence=[f"state {agent.get('state') or 'unknown'}"],
               self=bool(session) and session == os.environ.get("ORCA_AGENT_SESSION_ID"))
    return row


def row_for(store, live, commands, terminal, pane, agent, tail):
    folder = terminal.get("worktreePath") or ""
    handle = terminal.get("handle")
    title = terminal.get("paneTitle") or terminal.get("title") or (agent or {}).get("title") or "(untitled)"
    mine = [p for p in live if (p["pane"] == pane or (handle and p["handle"] == handle)) and p["kind"] == "interactive"]
    row = blank_row(title, handle, pane, folder, bool(terminal.get("ptyId")))
    row["orca_session_id"] = (agent or {}).get("orcaSessionId")
    row["self"] = bool(handle) and handle == os.environ.get("ORCA_TERMINAL_HANDLE")
    harness = terminal.get("agentIdentity") or (agent or {}).get("agent")
    value, fresh, env = resume_line(tail)
    row["env"] = env if fresh else ""
    if mine:
        proc = mine[0]
        status = proc["status"]
        if has_usage_limit(tail):
            row["state"] = "blocked (usage-limit)"
        elif has_menu(tail):
            row["state"] = "menu"
        elif status == "waiting":
            row["state"] = "waiting"
        else:
            row["state"] = f"alive ({status or 'no status'})"
        row.update(session=proc["session"], verdict="certain", evidence=["live-process"])
        if len(mine) > 1:
            row["notes"].append("several Claude processes in this tab: " + ", ".join(str(p["pid"]) for p in mine))
    elif harness and harness != "claude":
        row["state"] = "other-harness"
        return row
    else:
        if has_usage_limit(tail):
            row["state"] = "blocked (usage-limit)"
        elif has_menu(tail):
            row["state"] = "menu"
        elif not row["pty"]:
            row["state"] = "asleep" if handle else "asleep (no terminal)"
        elif value:
            row["state"] = "exited"
        else:
            row["state"] = "shell"
        titles = [terminal.get("paneTitle"), terminal.get("title"), (agent or {}).get("title")]
        sources = gather_sources(store, folder, tail, titles, (agent or {}).get("lastAssistantMessage"))
        if row["state"] == "shell" and (sources or harness == "claude"):
            row["state"] = "exited"
        row["session"], row["verdict"], row["evidence"] = judge(sources)
        if row["verdict"] != "certain":
            candidates = sorted({i for ids in sources.values() for i in ids})
            if candidates:
                row["notes"].append("candidates: " + ", ".join(candidates[:5]))
    paths = store.paths(row["session"]) if row["session"] else []
    if paths:
        newest = max(paths, key=os.path.getmtime)
        info = store.info(newest)
        row.update(context=info["context"], model=info["model"], mode=info["mode"],
                   idle=max(0, int(time.time() - os.path.getmtime(newest))))
        config = os.path.dirname(os.path.dirname(os.path.dirname(newest)))
        row["account"] = os.path.basename(config)
        if not mine:
            expected, problem = account_for(folder)
            if expected is None:
                row["problem"] = problem
            else:
                if problem:
                    row["notes"].append(problem)
                if not any(os.path.realpath(os.path.dirname(os.path.dirname(os.path.dirname(p)))) ==
                           os.path.realpath(expected) for p in paths):
                    row["problem"] = f"account mismatch: folder resolves {os.path.basename(expected.rstrip('/'))}, transcript is in {row['account']}"
            if os.path.basename(os.path.dirname(newest)) != project_slug(folder):
                row["problem"] = row["problem"] or "transcript belongs to another folder"
            row["owners"] = owners(row["session"], info["titles"], live, commands)
    elif row["session"] and mine:
        row["notes"].append("no transcript yet: a picker or a brand-new session, so no conversation is loaded")
    elif row["session"]:
        row["problem"] = "no transcript on this machine"
    row["cache"] = cache_state(row, time.time(), COLD_AFTER, tail)
    if mine:
        row["owners"] = [p["pid"] for p in live if p["session"] == row["session"]]
        if len(row["owners"]) > 1:
            row["notes"].append("TWO OWNERS on one transcript: pids " + ", ".join(map(str, row["owners"])))
    return row


def tokens(count):
    return "?" if count is None else f"{round(count / 1000)}k"


def cell(text):
    return str(text).replace("|", "/").replace("\n", " ")


def render(report):
    out = ["# Dry run: nothing was resumed, typed or sent", ""]
    for block in report:
        out += [f"## {block['selector']}", ""]
        if not block["rows"]:
            out += ["No terminals or agents.", ""]
            continue
        out += ["| # | Tab | Terminal | State | Session (evidence) | Context | Cache | Account | Action |",
                "|---|---|---|---|---|---|---|---|---|"]
        for number, row in enumerate(block["rows"], 1):
            session = f"{row['session'][:8]} {row['verdict']}" if row["session"] else row["verdict"]
            if row["evidence"]:
                session += f" ({', '.join(row['evidence'])})"
            out.append("| " + " | ".join(cell(v) for v in (
                number, row["title"][:60], row["handle"] or "none", row["state"], session,
                tokens(row["context"]), row["cache"], row["account"] or "?", row["action"])) + " |")
        out.append("")
        for number, row in enumerate(block["rows"], 1):
            extra = list(row["notes"])
            if row["action"].startswith("would resume"):
                extra.append(f"command: {row['env']}claude --resume {row['session']}   (last model {row['model']}, permission mode {row['mode']})")
            if row.get("close_candidate") and row.get("handle"):
                extra.append(f"close (after confirmation): orca terminal close --terminal {row['handle']} --tab --json")
            out += [f"- #{number}: {note}" for note in extra]
        two_owners = [r for r in block["rows"] if len(r.get("owners") or []) > 1]
        if two_owners:
            out.append(f"- WARNING: {len(two_owners)} tab(s) report TWO OWNERS — confirm and close the duplicate before sending mail or starting work")
        for folder, info in block["checkouts"].items():
            line = f"- checkout `{folder}`: branch `{info['branch']}`, {info['dirty']} uncommitted paths, {info['sessions']} tabs share it"
            if info["default"] and info["branch"] != info["default"]:
                line += f"  <- off its default branch `{info['default']}`"
            out.append(line)
        out.append("")
    return "\n".join(out)


def watch_lines(report, warn, handoff):
    """Stable lines for `wake-on`: they change only when a tab needs somebody."""
    out = []
    for block in report:
        for row in block["rows"]:
            state = "alive" if row["state"].startswith("alive") else row["state"]
            size = row["context"] or 0
            flag = " context>=handoff" if size >= handoff else " context>=warn" if size >= warn else ""
            out.append(f"{row['pane'][:8]} {row['title'][:50]}: {state}{flag}")
    return "\n".join(sorted(out))


def self_check():
    uid = "11111111-2222-3333-4444-555555555555"
    other = "99999999-2222-3333-4444-555555555555"
    exited = ["Resume this session with:", f"claude --resume {uid}", "me@host repo %"]
    assert resume_line(exited) == (uid, True, "")
    assert resume_line([*exited, "$ ls", "a b", "me@host repo %"]) == (uid, False, "")
    assert resume_line(["Resume this session with:", 'claude --resume "my name"']) == ("my name", True, "")
    assert resume_line(["Resume this session with:", f"CLAUDE_CODE_X=1 claude --resume {uid}"]) == (uid, True, "CLAUDE_CODE_X=1 ")
    assert resume_line(["nothing here"]) == (None, False, "")
    assert has_menu(["  Space to preview · Enter to", "  resume · Esc to close"])
    assert has_menu(["Type to search · Enter to resume · Esc to close"])
    assert has_menu(["Do you want to proceed?", "❯ 1. Yes", "  2. No"])
    assert not has_menu(["auto mode on · esc to interrupt"])
    assert has_usage_limit(["You've hit your weekly limit · resets Dec 8", "❯ 1. Stop and wait for limit to reset"])
    assert has_usage_limit(["Weekly limit reached", "  2. Switch to extra usage"])
    assert not has_usage_limit(["auto mode on · esc to interrupt"])
    assert handoff_lineage("dojoteca-manager-handoff-15") == ("dojoteca-manager", 15)
    assert handoff_lineage("jitso-conductor-gaps-handoff-01-handoff-02-handoff-03") == ("jitso-conductor-gaps", 3)
    assert handoff_lineage("✳ uiux-conductor-handoff-01") == ("uiux-conductor", 1)
    assert handoff_lineage("uiux-conductor") == (None, None)
    assert clean_title("✳ my tab") == "my tab"
    assert judge({"resume-line": {uid}}) == (uid, "certain", ["resume-line"])
    assert judge({"title": {uid}})[1] == "doubt"
    assert judge({"title": {uid}, "last-message": {uid}})[1] == "certain"
    assert judge({"resume-line": {uid}, "title": {other}})[1] == "conflict"
    assert judge({"title": {uid, other}}) == (None, "doubt", ["title"])
    assert judge({"old-resume-line": {uid}})[1] == "doubt"
    assert judge({}) == (None, "none", [])
    env = pane_env("claude API_TOKEN=secret ORCA_PANE_KEY=a:b ORCA_TERMINAL_HANDLE=term_x")
    assert env == {"ORCA_PANE_KEY": "a:b", "ORCA_TERMINAL_HANDLE": "term_x"}
    commands = [(7, f"claude --effort high --resume {uid}"), (8, "claude --resume my tab"), (9, "claude --resume my tab-2")]
    assert owners(uid, ["my tab"], [], commands) == [7, 8]
    assert owners(uid, [], [], [(3, f"claude --resume {uid} go on")]) == [3]
    base = {"state": "exited", "verdict": "certain", "owners": [], "problem": None, "context": 10}
    assert decide(base, 500, 700) == "would resume"
    assert decide(dict(base, context=600), 500, 700) == "would resume; warn: large context"
    assert decide(dict(base, context=800), 500, 700).startswith("hand off")
    assert decide(dict(base, verdict="doubt"), 500, 700).startswith("do not resume")
    assert decide(dict(base, owners=[7]), 500, 700).startswith("do not resume")
    assert decide(dict(base, state="menu"), 500, 700).startswith("tell the owner")
    assert decide(dict(base, context=None), 500, 700).startswith("do not resume")
    assert decide(dict(base, problem="account mismatch"), 500, 700) == "do not resume: account mismatch"
    assert decide(dict(base, state="blocked (usage-limit)"), 500, 700).startswith("tell the owner: blocked on usage limit")
    assert decide(dict(base, state="alive (idle)", owners=[1, 2]), 500, 700).startswith("TWO OWNERS")
    assert decide(dict(base, state="alive (idle)", superseded_by="x-handoff-02 (term_2)"), 500, 700).startswith("offer to close")
    assert decide(dict(base, state="asleep (no terminal)", superseded_by="x-handoff-02 (term_2)"), 500, 700).startswith("ghost entry")
    # Superseded detection: older generation + base tab flagged only when newer generation is healthy alive.
    r0 = dict(blank_row("uiux-conductor", "term_0", "p0", "/tmp", True), state="exited")
    r1 = dict(blank_row("uiux-conductor-handoff-01", "term_1", "p1", "/tmp", True), state="alive (idle)")
    r2 = dict(blank_row("uiux-conductor-handoff-02", "term_2", "p2", "/tmp", True), state="alive (idle)")
    r_ghost = dict(blank_row("uiux-conductor-handoff-02", None, "p3", "/tmp", False), state="asleep (no terminal)", orca_session_id="o2")
    r2["orca_session_id"] = "o2"
    mark_superseded([r0, r1, r2, r_ghost])
    assert r0["close_candidate"] and r1["close_candidate"] and r_ghost["close_candidate"]
    assert not r2["close_candidate"]
    # Blocked on usage-limit does NOT supersede an older healthy tab.
    b1 = dict(blank_row("m-handoff-01", "term_1", "p1", "/tmp", True), state="alive (idle)")
    b2 = dict(blank_row("m-handoff-02", "term_2", "p2", "/tmp", True), state="blocked (usage-limit)")
    mark_superseded([b1, b2])
    assert not b1["close_candidate"] and not b2["close_candidate"]
    chat = chat_row({"orcaSessionId": uid, "worktreeId": "r::/tmp/x", "state": "done"})
    assert chat["folder"] == "/tmp/x" and decide(chat, 500, 700).startswith("leave")
    import tempfile
    with tempfile.TemporaryDirectory() as tmp:
        path = os.path.join(tmp, uid + ".jsonl")
        usage = {"input_tokens": 1, "cache_read_input_tokens": 20, "cache_creation_input_tokens": 300, "output_tokens": 4000}
        with open(path, "w") as handle:
            for row in ({"type": "custom-title", "customTitle": "my tab"},
                        {"type": "assistant", "message": {"model": "m", "usage": usage, "content": [{"type": "text", "text": "hi"}]}},
                        {"type": "assistant", "isSidechain": True, "message": {"model": "m", "usage": {"input_tokens": 9}}}):
                handle.write(json.dumps(row) + "\n")
        info = read_transcript(path)
        assert info["context"] == 4321 and info["titles"] == {"my tab"}
    now = 10_000
    assert cache_state({"state": "exited", "idle": 4000}, now, 3600) == "cold"
    assert cache_state({"state": "exited", "idle": 100}, now, 3600) == "warm"
    assert cache_state({"state": "alive (busy)", "idle": 9999}, now, 3600) == "warm"
    assert cache_state({"state": "exited", "idle": None}, now, 3600) == "?"
    assert cache_state({"state": "alive (idle)", "idle": 5}, now, 3600, ["Cache: \u2744\ufe0f COLD"]) == "cold"
    assert decide(dict(base, cache="cold"), 500, 700).startswith("cold cache: do not resume")
    assert decide(dict(base, cache="warm"), 500, 700) == "would resume"
    assert decide(dict(base, cache="cold", state="menu"), 500, 700).startswith("tell the owner")
    print("self-check ok")


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--worktree", action="append", help="Orca worktree selector, repeatable (default: this folder's checkout)")
    parser.add_argument("--all", action="store_true", help="every workspace with a terminal or an agent")
    parser.add_argument("--warn", type=int, default=500_000, help="context tokens that earn a warning")
    parser.add_argument("--handoff", type=int, default=700_000, help="context tokens that call for a handoff")
    output = parser.add_mutually_exclusive_group()
    output.add_argument("--json", action="store_true")
    output.add_argument("--watch", action="store_true", help="one stable line per tab, for a wake-on command watch")
    parser.add_argument("--cold-after", type=int, default=COLD_AFTER, help="idle seconds after which the prompt cache counts as cold (default 3600)")
    parser.add_argument("--self-check", action="store_true")
    args = parser.parse_args()
    if args.self_check:
        return self_check()
    try:
        selectors = args.worktree or []
        if args.all:
            listed = orca("worktree", "ps")["worktrees"]
            selectors = [f"path:{w['path']}" for w in listed if w.get("liveTerminalCount") or w.get("agents")]
        if not selectors:
            code, top, _ = run(["git", "rev-parse", "--show-toplevel"])
            selectors = ["path:" + (top.strip() if code == 0 else os.getcwd())]
        dirs = config_dirs()
        store, live, commands = Transcripts(dirs), live_sessions(dirs), command_lines()
        report = []
        for selector in selectors:
            rows = survey(selector, store, live, commands, args)
            checkouts = {}
            for row in rows:
                if row["folder"]:
                    info = checkouts.setdefault(row["folder"], {"sessions": 0})
                    info["sessions"] += 1
            for folder, info in checkouts.items():
                info.update(checkout(folder))
            report.append({"selector": selector, "rows": rows, "checkouts": checkouts})
    except RuntimeError as error:
        print(f"survey failed: {error}", file=sys.stderr)
        sys.exit(2)
    if args.json:
        print(json.dumps(report, indent=2, ensure_ascii=False))
    elif args.watch:
        print(watch_lines(report, args.warn, args.handoff))
    else:
        print(render(report))


if __name__ == "__main__":
    main()
