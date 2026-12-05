import { homedir } from 'node:os';
import { join } from 'node:path';

/**
 * Expand a leading `~` to the home directory. A POSIX shell does this before the CLI starts; PowerShell and
 * cmd.exe pass `~/.mkd/spec.json` through untouched, so the CLI does it for them.
 */
export function expandHome(p: string, home: string = homedir()): string {
  if (p === '~') { return home; }
  return p.startsWith('~/') || p.startsWith('~\\') ? join(home, p.slice(2)) : p;
}
