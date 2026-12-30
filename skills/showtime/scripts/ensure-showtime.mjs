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

export const VERSION = '0.4.0';
const BASE_URL = `https://github.com/upex-galaxy/showtime/releases/download/v${VERSION}`;

// The checksums are pinned here, so a replaced release asset cannot install.
export const TARGETS = {
  'darwin-arm64': { asset: 'showtime-aarch64-apple-darwin', sha256: '49a4ffb026ad1df39987df4d5c6b9b994b22a19af16f1982dcb4d3386ab4ae2e' },
  'darwin-x64': { asset: 'showtime-x86_64-apple-darwin', sha256: '1bb6602e1fb4d617fed31d5d2294b5df0a95cfb6bdd2edf1ec52c12ad6de085e' },
  'linux-x64': { asset: 'showtime-x86_64-unknown-linux-musl', sha256: 'c4a9c8203bd68e94af0716384eab2fed4cdf535b0f04ee61c237305459a645bb' },
  'linux-arm64': { asset: 'showtime-aarch64-unknown-linux-musl', sha256: 'aa3ed41e0cb2c9f32bc28e727dc89652b6eb7dd375f0408e22d4db0f46812475' },
  'win32-x64': { asset: 'showtime-x86_64-pc-windows-msvc.exe', sha256: '12e83c73d161a345066c2ab0452b25ea2875937176bb216e741ff7ab0bed40b1' },
  'win32-arm64': { asset: 'showtime-aarch64-pc-windows-msvc.exe', sha256: '96b7bed071e5e772e46e311d466cc982005dd16bb3c03efdee2fc96d1e08330a' },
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
  if (!Array.isArray(doctor.features) || !doctor.features.includes('images')) {
    return 'the "images" feature is missing';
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
