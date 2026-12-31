import { createHash } from 'node:crypto';
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { delimiter, join } from 'node:path';
import { afterEach, expect, test } from 'bun:test';

interface Result { status: string, path?: string, previous?: string, onPath?: boolean, warnings: string[] }
interface Target { asset: string, sha256: string }
interface Api {
  VERSION: string
  TARGETS: Record<string, Target>
  targetFor: (platform: string, arch: string) => Target | null
  incompatibility: (doctor: unknown) => string | null
  verifyChecksum: (bytes: Uint8Array, expected: string) => void
  check: (options: object) => Result
  install: (options: object) => Promise<Result>
}

const script = join(import.meta.dir, '..', 'skills', 'showtime', 'scripts', 'ensure-showtime.mjs');
const api = await import(script) as Api;

const good = { version: '0.5.0', protocol: 1, bridge: 'cooperative', features: ['images', 'copy'] };
const failure = async (run: Promise<unknown>) => run.then(() => 'resolved', (error: Error) => error.message);
const sha = (text: string) => createHash('sha256').update(text).digest('hex');
const temps: string[] = [];

afterEach(() => {
  for (const dir of temps.splice(0)) {
    rmSync(dir, { recursive: true, force: true });
  }
});

/** A fake home whose "binaries" are text files holding their own doctor report. */
function sandbox(existing?: object) {
  const home = mkdtempSync(join(tmpdir(), 'ensure-showtime-'));
  temps.push(home);
  const binDir = join(home, '.local', 'bin');
  const name = process.platform === 'win32' ? 'showtime.exe' : 'showtime';
  const binary = join(binDir, name);
  if (existing) {
    mkdirSync(binDir, { recursive: true });
    writeFileSync(binary, JSON.stringify(existing));
    chmodSync(binary, 0o755);
  }
  const payload = JSON.stringify(good);
  const urls: string[] = [];
  const options = {
    home,
    env: { PATH: ['relative', join(home, 'elsewhere')].join(delimiter) },
    doctor: (path: string) => JSON.parse(readFileSync(path, 'utf8')) as unknown,
    target: { asset: 'showtime-test', sha256: sha(payload) },
    fetch: async (url: string) => {
      urls.push(url);
      return new Response(payload);
    },
  };
  return { binDir, binary, payload, urls, options };
}

test('maps each release platform to its asset and pins a real digest', () => {
  expect(Object.entries(api.TARGETS).map(([key, target]) => [key, target.asset])).toEqual([
    ['darwin-arm64', 'showtime-aarch64-apple-darwin'],
    ['darwin-x64', 'showtime-x86_64-apple-darwin'],
    ['linux-x64', 'showtime-x86_64-unknown-linux-musl'],
    ['linux-arm64', 'showtime-aarch64-unknown-linux-musl'],
    ['win32-x64', 'showtime-x86_64-pc-windows-msvc.exe'],
    ['win32-arm64', 'showtime-aarch64-pc-windows-msvc.exe'],
  ]);
  const digests = Object.values(api.TARGETS).map(target => target.sha256);
  expect(digests.every(digest => /^[0-9a-f]{64}$/.test(digest))).toBe(true);
  expect(new Set(digests).size).toBe(6);
  expect(api.targetFor('linux', 'arm64')?.asset).toBe('showtime-aarch64-unknown-linux-musl');
  expect(api.targetFor('freebsd', 'x64')).toBeNull();
  expect(api.targetFor('linux', 'ia32')).toBeNull();
});

test('accepts 0.5.0 or later with images and copy, and nothing less', () => {
  for (const version of ['0.5.0', '0.5.7', '0.10.0', '1.0.0']) {
    expect(api.incompatibility({ ...good, version })).toBeNull();
  }
  for (const version of ['0.4.0', '0.4.99', '0.5', 'next', undefined]) {
    expect(api.incompatibility({ ...good, version })).toContain('older than 0.5.0');
  }
  expect(api.incompatibility({ ...good, features: [] })).toContain('images');
  expect(api.incompatibility({ ...good, features: ['images'] })).toContain('copy');
  expect(api.incompatibility({ ...good, features: undefined })).toContain('images');
  expect(api.incompatibility({ ...good, protocol: 2 })).toContain('protocol');
});

test('rejects a wrong checksum before writing or running anything', async () => {
  expect(() => api.verifyChecksum(Buffer.from('a'), sha('b'))).toThrow('checksum mismatch');
  const box = sandbox({ ...good, version: '0.3.1' });
  const before = readFileSync(box.binary, 'utf8');
  let ran = 0;
  const doctor = (path: string) => {
    ran += path === box.binary ? 0 : 1;
    return box.options.doctor(path);
  };
  expect(await failure(api.install({ ...box.options, doctor, target: { asset: 'x', sha256: sha('other') } }))).toContain('checksum mismatch');
  expect(ran).toBe(0);
  expect(readFileSync(box.binary, 'utf8')).toBe(before);
  expect(readdirSync(box.binDir)).toHaveLength(1);
});

test('reports missing, installs, then reports ready without downloading again', async () => {
  const box = sandbox();
  expect(api.check(box.options).status).toBe('missing');
  expect(existsSync(box.binDir)).toBe(false);

  const installed = await api.install(box.options);
  expect(installed).toMatchObject({ status: 'installed', path: box.binary, onPath: false });
  expect(installed.previous).toBeUndefined();
  expect(box.urls).toEqual([`https://github.com/upex-galaxy/showtime/releases/download/v${api.VERSION}/showtime-test`]);
  expect(readdirSync(box.binDir)).toHaveLength(1);

  expect((await api.install(box.options)).status).toBe('ready');
  expect(box.urls).toHaveLength(1);
});

test('keeps the replaced binary as .previous', async () => {
  const old = { ...good, version: '0.3.1' };
  const box = sandbox(old);
  expect(api.check(box.options)).toMatchObject({ status: 'outdated', path: box.binary });
  const result = await api.install(box.options);
  expect(result.previous).toBe(`${box.binary}.previous`);
  expect(JSON.parse(readFileSync(result.previous!, 'utf8'))).toEqual(old);
  expect(readFileSync(box.binary, 'utf8')).toBe(box.payload);
});

test('leaves the old binary when the download is incompatible or absent', async () => {
  const box = sandbox({ ...good, version: '0.3.1' });
  const payload = JSON.stringify({ ...good, features: [] });
  expect(await failure(api.install({ ...box.options, target: { asset: 'x', sha256: sha(payload) }, fetch: async () => new Response(payload) }))).toContain('images');
  expect(await failure(api.install({ ...box.options, fetch: async () => new Response('', { status: 404 }) }))).toContain('not published');
  expect(readdirSync(box.binDir)).toHaveLength(1);
  expect(readFileSync(box.binary, 'utf8')).toContain('0.3.1');
});

test('warns in a cloud session', () => {
  const box = sandbox();
  expect(api.check(box.options).warnings).toEqual([]);
  expect(api.check({ ...box.options, env: { CLAUDE_CODE_REMOTE: 'true' } }).warnings[0]).toContain('cannot reach');
});
