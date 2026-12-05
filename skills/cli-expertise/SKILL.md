---
name: cli-expertise
description: Learn any command-line tool from the help of the installed version, one level at a time. Use before running a CLI (vendor or in-house, such as claude, op, gh, slack, docker) when you do not know the exact command or flags the task needs, when a command fails on an unknown flag, option, argument or subcommand, and before concluding that a CLI cannot do something. Skip it when the instruction already gives the exact command. Spanish triggers include "no encuentro el flag", "mira la ayuda del CLI", "cómo se hace con este comando". Which account a CLI runs as is cli-accounts; handling secret values is secret-management.
license: MIT
metadata:
  author: UPEX Galaxy
---

# cli-expertise

The help of the **installed version** is the source of truth. Your memory and web docs may describe
another version.

## Descend one level at a time

1. `<cli> --version`: what you learn holds for this version.
2. `<cli> --help`: pick the command group that fits the task. Note the global flags.
3. `<cli> <group> --help`, then `<cli> <group> <command> --help`, until you reach the command that does
   the job. Read its usage line, flags and examples.
4. Look for flags that return exactly what you need (`--json`, `--format`, `--jq`, a filter) before
   parsing text yourself.

A flag with no subcommand has no deeper page: its entry in the parent help is all there is.

Ready to run when every subcommand and flag you are about to pass appears in the help you read.

## Where the help is

| Form | When |
|---|---|
| `<cli> <command> --help` | the usual one |
| `<cli> help <command>`, `<cli> <command> help` | `--help` is rejected or short |
| `-h` | no `--help`; on some tools `-h` means something else, so use it only where usage says it is help |
| `man <cli>`, `man <cli>-<command>` | system tools, BSD tools on macOS, git |
| `<cli> help --all`, `help -a`, `<cli> help <topic>` | commands, variables or formats the first page leaves out |

- Keep the help flag on every exploratory call: a bare subcommand may act. Put it right after the
  command, since a flag that expects a value can swallow it.
- When the usage line takes free text (`<cli> [prompt]`), `help <command>` forms are input, not help:
  stay on `--help`.
- Through a wrapper, the flag's position decides who answers: `<cli> run --help` asks the wrapper,
  `<cli> run <program> --help` asks the program.
- Long help: filter it, keeping stderr, where some tools print it:
  `<cli> <command> --help 2>&1 | grep -n -i -A3 "<word>"`, or `| head -60`; then read the whole page that matched.
- Interactive tools: stay on help and non-interactive flags (`--yes`, `--no-input`, `--json`), close
  stdin with `</dev/null`, and set `PAGER=cat` so no menu or pager holds the shell.

## When a command fails

Go back to the help of that exact command. The correct spelling is there; a second guess is not.

## Before saying it cannot be done

Widen the search:

- reread the parent help and open the sibling commands that could reach the same goal;
- grep the help of **other branches** for the noun you are after and its synonyms: the command that
  creates, consumes or prints the ID of a thing often says what its own group leaves out. Loop over
  their help pages with `grep -i "<noun>"`;
- check global flags, environment variables, config commands and a raw escape hatch (`gh api`);
- then, if you may go online, the vendor's docs for what the help leaves out, checking they match your
  version.

Then report a bounded finding: version, commands whose help you read, what is missing, and the closest
alternative. If help text mentions a capability that no command or flag exposes, say "supported
somewhere, no CLI route found". Help shows syntax; permissions, plan limits and server behaviour can
still differ, so say what you verified by running and what you only read.
