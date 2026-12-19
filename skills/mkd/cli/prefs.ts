import { existsSync, readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';

/**
 * Standing flow preference of the person the decks are for.
 *
 * `preferArtifact: true` means "every deck goes out as a claude.ai artifact
 * whenever the session has an artifact tool set": it counts as the user
 * having asked for an artifact (SKILL.md, Pick the flow). The CLI still never
 * picks artifact mode by itself (it cannot call artifact tools); the agent
 * reads the preference with `mkd prefs` and passes `--artifact`.
 *
 * Sources, first match wins:
 * 1. `MKD_PREFER_ARTIFACT` env var (`1/true/yes/on` or `0/false/no/off`), a
 *    per-shell or per-run override; any other value is ignored.
 * 2. `~/.mkd/config.json` with `{ "preferArtifact": true }`: the standing
 *    preference. It lives next to every other mkd file, so any harness and
 *    any Orca worker on the machine reads the same answer without brief
 *    wording or a shell profile.
 * 3. Default `false`: the flow table as before.
 */
export interface Preference {
  preferArtifact: boolean
  source: 'env' | 'config' | 'default'
  /** The config file path, whether or not it exists. */
  configPath: string
}

const TRUE = new Set(['1', 'true', 'yes', 'on']);
const FALSE = new Set(['0', 'false', 'no', 'off']);

export function configPath(home: string = homedir()): string {
  return join(home, '.mkd', 'config.json');
}

/** `true`/`false` for a recognised switch value, `undefined` otherwise. */
export function parseSwitch(value: string | undefined): boolean | undefined {
  if (value === undefined) { return undefined; }
  const v = value.trim().toLowerCase();
  if (TRUE.has(v)) { return true; }
  if (FALSE.has(v)) { return false; }
  return undefined;
}

/** Reads the config file; a missing, unreadable or malformed file is `{}`. */
export function readConfig(path: string): Record<string, unknown> {
  if (!existsSync(path)) { return {}; }
  try {
    const parsed: unknown = JSON.parse(readFileSync(path, 'utf8'));
    return parsed !== null && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed as Record<string, unknown> : {};
  }
  catch {
    return {};
  }
}

export function readPreference(env: Record<string, string | undefined> = process.env, home: string = homedir()): Preference {
  const path = configPath(home);
  const fromEnv = parseSwitch(env.MKD_PREFER_ARTIFACT);
  if (fromEnv !== undefined) { return { preferArtifact: fromEnv, source: 'env', configPath: path }; }
  const config = readConfig(path);
  if (typeof config.preferArtifact === 'boolean') { return { preferArtifact: config.preferArtifact, source: 'config', configPath: path }; }
  return { preferArtifact: false, source: 'default', configPath: path };
}

/** The config with `preferArtifact` set, other keys kept. */
export function withPreferArtifact(config: Record<string, unknown>, value: boolean): Record<string, unknown> {
  return { ...config, preferArtifact: value };
}
