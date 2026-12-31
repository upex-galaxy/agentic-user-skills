#!/usr/bin/env node
/**
 * Find or install the Showtime binary. Runs under Node 18+ or Bun, with `node:` modules only.
 *
 *   node ensure-showtime.mjs            check only, changes nothing
 *   node ensure-showtime.mjs --install  download the pinned release into ~/.local/bin
 *
 * Prints one JSON object. Exit 0 means `path` is a usable binary.
 */
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { accessSync, chmodSync, constants, copyFileSync, existsSync, mkdirSync, mkdtempSync, realpathSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { posix, win32 } from 'node:path';
import process from 'node:process';
import { pathToFileURL } from 'node:url';

export const VERSION = '0.5.0';
const BASE_URL = `https://github.com/upex-galaxy/showtime/releases/download/v${VERSION}`;

// The checksums are pinned here, so a replaced release asset cannot install.
export const TARGETS = {
  'darwin-arm64': { asset: 'showtime-aarch64-apple-darwin', sha256: '034fb6dbe213ce1e7a7520d46a0302916bc2dabdfd051ffe3fe8ec3b4c420216' },
  'darwin-x64': { asset: 'showtime-x86_64-apple-darwin', sha256: '4d6e73eb1fdbf26e4dcce504adaf41d7ceaa322ec7180546e5b07ff6784ee4df' },
  'linux-x64': { asset: 'showtime-x86_64-unknown-linux-musl', sha256: 'aa54fc9650434cc3f5e15f70ce354cc0b1fc0fd52460276a5945a7b9bc30cdd8' },
  'linux-arm64': { asset: 'showtime-aarch64-unknown-linux-musl', sha256: 'e1e1de2dda18a93a9104cc1e99755c457da0c331a7964b33e2c78b36c9d8e7a1' },
  'win32-x64': { asset: 'showtime-x86_64-pc-windows-msvc.exe', sha256: '17e009048877bb726990eb04eb652d631771d3581e701eda4e8e67b268eda224' },
  'win32-arm64': { asset: 'showtime-aarch64-pc-windows-msvc.exe', sha256: '2cc7c18117bac6cd007fd6a7a9adbd642a98f9cef807b4b8491e84b8d23f501a' },
};

export function targetFor(platform, arch) {
  return TARGETS[`${platform}-${arch}`] ?? null;
}

function versionAtLeast(version, minimum) {
  const match = /^(\d+)\.(\d+)\.(\d+)$/.exec(version ?? '');
  if (!match) {
    return false;
  }
  const wanted = minimum.split('.').map(Number);
  for (let i = 0; i < 3; i++) {
    const part = Number(match[i + 1]);
    if (part !== wanted[i]) {
      return part > wanted[i];
    }
  }
  return true;
}

/** Why a `doctor --json` report is not enough for this skill, or null when it is. */
export function incompatibility(doctor) {
  if (!versionAtLeast(doctor?.version, VERSION)) {
    return `version ${doctor?.version ?? 'unknown'} is older than ${VERSION}`;
  }
  if (doctor.protocol !== 1 || doctor.bridge !== 'cooperative') {
    return 'protocol 1 with a cooperative bridge is required';
  }
  for (const feature of ['images', 'copy']) {
    if (!Array.isArray(doctor.features) || !doctor.features.includes(feature)) {
      return `the "${feature}" feature is missing`;
    }
  }
  return null;
}

export function verifyChecksum(bytes, expected) {
  const actual = createHash('sha256').update(bytes).digest('hex');
  if (actual !== expected) {
    throw new Error(`checksum mismatch: expected ${expected}, got ${actual}`);
  }
}

function runDoctor(path) {
  return JSON.parse(execFileSync(path, ['doctor', '--json'], { encoding: 'utf8', timeout: 20_000, stdio: ['ignore', 'pipe', 'pipe'] }));
}

function context(options) {
  const platform = options.platform ?? process.platform;
  const paths = platform === 'win32' ? win32 : posix;
  const env = options.env ?? process.env;
  const home = options.home ?? homedir();
  const binDir = paths.join(home, '.local', 'bin');
  // Relative PATH entries would run whatever sits in the current directory.
  const onPath = (env.PATH ?? env.Path ?? '').split(paths.delimiter).filter(entry => paths.isAbsolute(entry));
  return {
    platform,
    arch: options.arch ?? process.arch,
    env,
    paths,
    binDir,
    onPath,
    name: platform === 'win32' ? 'showtime.exe' : 'showtime',
    doctor: options.doctor ?? runDoctor,
    download: options.fetch ?? globalThis.fetch,
  };
}

function isExecutable(path) {
  try {
    accessSync(path, constants.X_OK);
    return statSync(path).isFile();
  }
  catch {
    return false;
  }
}

function warnings(env) {
  return env.CLAUDE_CODE_REMOTE === 'true' || env.SSH_CONNECTION
    ? ['This looks like a cloud or remote session. The lesson server listens on this machine only, so the learner\'s local browser cannot reach it.']
    : [];
}

function report(ctx, status, extra) {
  return {
    status,
    required: VERSION,
    ...extra,
    ...(extra.path ? { onPath: ctx.onPath.includes(ctx.paths.dirname(extra.path)) } : {}),
    warnings: warnings(ctx.env),
  };
}

/** Look through PATH and ~/.local/bin for the first binary that satisfies the skill. */
export function check(options = {}) {
  const ctx = context(options);
  const candidates = [...new Set([...ctx.onPath, ctx.binDir].map(dir => ctx.paths.join(dir, ctx.name)))];
  let outdated = null;
  for (const path of candidates.filter(isExecutable)) {
    let doctor = null;
    let reason;
    try {
      doctor = ctx.doctor(path);
      reason = incompatibility(doctor);
    }
    catch (error) {
      reason = `doctor failed: ${error.message.split('\n')[0]}`;
    }
    if (!reason) {
      return report(ctx, 'ready', { path, version: doctor.version });
    }
    outdated ??= { path, version: doctor?.version ?? null, reason };
  }
  if (outdated) {
    return report(ctx, 'outdated', outdated);
  }
  return report(ctx, targetFor(ctx.platform, ctx.arch) ? 'missing' : 'unsupported', { platform: ctx.platform, arch: ctx.arch });
}

/** Download, verify and place the pinned binary. Never uses sudo or edits shell profiles. */
export async function install(options = {}) {
  const found = check(options);
  if (found.status === 'ready') {
    return found;
  }
  const ctx = context(options);
  const target = options.target ?? targetFor(ctx.platform, ctx.arch);
  if (!target) {
    throw new Error(`no release binary for ${ctx.platform}-${ctx.arch}; build from source with cargo`);
  }
  if (!ctx.download) {
    throw new Error('this runtime has no fetch; use Node 18 or later, or Bun');
  }
  const url = `${BASE_URL}/${target.asset}`;
  const response = await ctx.download(url, { signal: AbortSignal.timeout(120_000) });
  if (!response.ok) {
    throw new Error(`download failed with HTTP ${response.status}: ${url} (a 404 means the release is not published)`);
  }
  const bytes = Buffer.from(await response.arrayBuffer());
  verifyChecksum(bytes, target.sha256);

  mkdirSync(ctx.binDir, { recursive: true });
  // Staged inside the destination folder so the final rename stays on one filesystem.
  const stageDir = mkdtempSync(ctx.paths.join(ctx.binDir, '.showtime-'));
  const destination = ctx.paths.join(ctx.binDir, ctx.name);
  try {
    const stage = ctx.paths.join(stageDir, ctx.name);
    writeFileSync(stage, bytes);
    chmodSync(stage, 0o755);
    const doctor = ctx.doctor(stage);
    const reason = incompatibility(doctor);
    if (reason) {
      throw new Error(`downloaded binary rejected: ${reason}`);
    }
    const previous = `${destination}.previous`;
    const replaced = existsSync(destination);
    if (replaced && ctx.platform === 'win32') {
      // Windows refuses to overwrite a running executable but allows renaming it.
      rmSync(previous, { force: true });
      renameSync(destination, previous);
      try {
        renameSync(stage, destination);
      }
      catch (error) {
        renameSync(previous, destination);
        throw error;
      }
    }
    else {
      if (replaced) {
        copyFileSync(destination, previous);
      }
      renameSync(stage, destination);
    }
    return report(ctx, 'installed', { path: destination, version: doctor.version, ...(replaced ? { previous } : {}) });
  }
  finally {
    rmSync(stageDir, { recursive: true, force: true });
  }
}

async function main(args) {
  const unknown = args.filter(arg => arg !== '--install');
  if (unknown.length) {
    throw new Error('usage: ensure-showtime.mjs [--install]');
  }
  return args.includes('--install') ? install() : check();
}

// The skill folder may be a symlink, and Node resolves the module URL but not argv.
if (process.argv[1] && import.meta.url === pathToFileURL(realpathSync(process.argv[1])).href) {
  main(process.argv.slice(2)).then(
    (result) => {
      console.log(JSON.stringify(result));
      process.exitCode = result.status === 'ready' || result.status === 'installed' ? 0 : 1;
    },
    (error) => {
      console.log(JSON.stringify({ status: 'error', required: VERSION, error: error.message }));
      process.exitCode = 1;
    },
  );
}
