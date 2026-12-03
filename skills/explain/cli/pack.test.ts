import { cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, afterEach, describe, expect, spyOn, test } from 'bun:test';
import { resolveAudio } from './audio.ts';
import { loadDemo } from './demo.ts';
import { flowEnvNames, packCommand, packDemo, renderBrief, scanPack, storageHasValues } from './pack.ts';
import { planVoice } from './voice.ts';

const EXAMPLE = join(import.meta.dir, '..', 'examples', 'release-demo');
const SENTINEL = 'sentinel-secret-9b41c7e2';
const temps: string[] = [];
const temp = () => {
  const d = mkdtempSync(join(tmpdir(), 'explain-pack-'));
  temps.push(d);
  return d;
};
const saved = { sentinel: process.env.PACK_SENTINEL, voiceDir: process.env.EXPLAIN_VOICE_DIR, voice: process.env.EXPLAIN_VOICE };
afterEach(() => {
  for (const [k, v] of [['PACK_SENTINEL', saved.sentinel], ['EXPLAIN_VOICE_DIR', saved.voiceDir], ['EXPLAIN_VOICE', saved.voice]] as const) {
    if (v === undefined) { delete process.env[k]; }
    else { process.env[k] = v; }
  }
});
afterAll(() => { for (const d of temps) { rmSync(d, { recursive: true, force: true }); } });

/** A temp explainer folder with the example's flows (and its storage file) and demo.json. */
function exampleDir(edit: (demo: Record<string, unknown>) => void = () => {}): string {
  const d = temp();
  cpSync(join(EXAMPLE, 'flows'), join(d, 'flows'), { recursive: true });
  const demo = JSON.parse(readFileSync(join(EXAMPLE, 'demo.json'), 'utf8')) as Record<string, unknown>;
  demo.url = 'https://preview-123.example.vercel.app';
  edit(demo);
  writeFileSync(join(d, 'demo.json'), JSON.stringify(demo));
  return d;
}

const read = (...p: string[]) => readFileSync(join(...p), 'utf8');

describe('helpers', () => {
  test('flowEnvNames finds valueEnv, textEnv and headersEnv names at any depth', () => {
    const flow = { headersEnv: { 'x-a': 'HEADER_A' }, steps: [{ do: 'fill', valueEnv: 'USER_EMAIL' }, { do: 'type', textEnv: 'USER_PASS' }, { do: 'click', target: { text: 'NOT_A_NAME' } }] };
    expect([...flowEnvNames(flow)].sort()).toEqual(['HEADER_A', 'USER_EMAIL', 'USER_PASS']);
  });

  test('a storage file with a cookie or a localStorage value is unsafe; an empty or unreadable one decides as documented', () => {
    expect(storageHasValues('{"cookies":[],"origins":[]}')).toBe(false);
    expect(storageHasValues('{"cookies":[{"name":"s","value":"x"}],"origins":[]}')).toBe(true);
    expect(storageHasValues('{"cookies":[],"origins":[{"origin":"o","localStorage":[{"name":"a","value":"b"}]}]}')).toBe(true);
    expect(storageHasValues('{"cookies":[],"origins":[{"origin":"o","localStorage":[]}]}')).toBe(false);
    expect(storageHasValues('not json')).toBe(true);
  });

  test('scanPack names the file and the variable, never the value, and scans values of 3 characters or more only', () => {
    const d = temp();
    writeFileSync(join(d, 'a.txt'), 'hello abc123456 world');
    writeFileSync(join(d, 'b.txt'), 'abc');
    expect(scanPack(d, ['TOKEN_A', 'SHORT', 'UNSET'], { TOKEN_A: 'abc123456', SHORT: 'abc' })).toEqual(['a.txt (TOKEN_A)', 'a.txt (SHORT)', 'b.txt (SHORT)']);
  });
});

describe('RENDER.md details', () => {
  test('DIR is quoted and escaped', () => {
    const md = renderBrief({ name: 'a"b$c', title: 'T', envNames: [], host: null, localUrl: false, hasScene: true, voice: { clips: 0, wanted: 0 }, skippedStorage: [], flows: [] });
    expect(md).toContain('DIR="$HOME/explainers/a\\"b\\$c"');
  });

  test('an outside storage file is listed by its basename only', async () => {
    const outside = temp();
    writeFileSync(join(outside, 'session.storage.json'), '{"cookies":[{"name":"s","value":"x"}],"origins":[]}');
    const dir = exampleDir((demo) => { demo.auth = { storage: join(outside, 'session.storage.json') }; });
    const r = await packDemo(dir, { env: {} });
    expect(r.skippedStorage).toContain('session.storage.json');
    expect(read(r.dir, 'RENDER.md')).not.toContain(outside);
    expect(read(r.dir, 'demo.json')).not.toContain(outside);
    expect((JSON.parse(read(r.dir, 'demo.json')) as { auth: { storage: string } }).auth.storage).toBe('session.storage.json');
  });

  test('a flow whose storage is outside the folder is packed with the basename, placed beside the flow', async () => {
    const outside = temp();
    writeFileSync(join(outside, 'who.storage.json'), '{"cookies":[{"name":"s","value":"x"}],"origins":[]}');
    const dir = exampleDir();
    const flow = JSON.parse(read(dir, 'flows', 'ac1.flow.json')) as Record<string, unknown>;
    flow.storage = join(outside, 'who.storage.json');
    writeFileSync(join(dir, 'flows', 'ac1.flow.json'), JSON.stringify(flow));
    const r = await packDemo(dir, { env: {} });
    expect((JSON.parse(read(r.dir, 'flows', 'ac1.flow.json')) as { storage: string }).storage).toBe('who.storage.json');
    expect(r.skippedStorage).toContain('flows/who.storage.json');
    expect(read(r.dir, 'RENDER.md')).toContain('flows/who.storage.json');
    for (const f of r.files) { expect(read(r.dir, f)).not.toContain(outside); }
  });
});

describe('packDemo', () => {
  test('writes demo.json, every flow and RENDER.md; the storage with localStorage values stays out and is listed', async () => {
    const dir = exampleDir();
    const r = await packDemo(dir, { env: {} });
    expect(r.dir).toBe(join(dir, 'render-pack'));
    expect(r.files).toEqual(['RENDER.md', 'demo.json', 'flows/ac1.flow.json', 'flows/ac2.flow.json', 'flows/ac3.flow.json']);
    expect(read(r.dir, 'demo.json')).toBe(read(dir, 'demo.json'));
    // Both storage files of the example (ac2 starts logged in, ac3 logged in and enrolled) hold localStorage values: neither travels, both are listed.
    expect([...r.skippedStorage].sort()).toEqual(['flows/enrolled.storage.json', 'flows/loggedin.storage.json']);
    const md = read(r.dir, 'RENDER.md');
    expect(md).toContain('## Provided by the cloud environment');
    expect(md).toContain('flows/loggedin.storage.json');
    expect(md).toContain('flows/enrolled.storage.json');
    expect(md).toContain('preview-123.example.vercel.app');
    expect(md).toContain('There is no scene.js yet');
    expect(md).toContain('No voice is configured');
  });

  test('RENDER.md lists the environment variable NAMES and the commands in order, with the gate and the delivery', async () => {
    const dir = exampleDir((demo) => {
      demo.auth = { headersEnv: { 'x-vercel-protection-bypass': 'VERCEL_BYPASS_TOKEN' } };
    });
    const flow = JSON.parse(read(dir, 'flows', 'ac1.flow.json')) as { steps: Array<Record<string, unknown>> };
    flow.steps.push({ do: 'fill', target: { label: 'Correo' }, valueEnv: 'DEMO_USER_EMAIL' });
    writeFileSync(join(dir, 'flows', 'ac1.flow.json'), JSON.stringify(flow));
    const r = await packDemo(dir, { env: {} });
    expect(r.envNames).toEqual(expect.arrayContaining(['VERCEL_BYPASS_TOKEN', 'DEMO_USER_EMAIL']));
    const md = read(r.dir, 'RENDER.md');
    expect(md).toContain('`VERCEL_BYPASS_TOKEN`');
    expect(md).toContain('`DEMO_USER_EMAIL`');
    const order = ['explain record "$DIR"', 'explain demo "$DIR"', 'explain build "$DIR"', 'explain check "$DIR"', 'explain export "$DIR"', 'explain review "$DIR"', 'references/verifiers.md', '--evidence', 'explain deliver "$DIR"', 'explain receipt "$DIR"'].map(s => md.indexOf(s));
    expect(order.every(i => i >= 0)).toBe(true);
    expect(order).toEqual([...order].sort((a, b) => a - b));
    expect(md).toContain('never travels through git');
    expect(md).toContain('did not pass the video review');
    expect(md).toContain('Delivering the video approves nothing, and the session never approves.');
    expect(md).not.toMatch(/approved by the gate|step to production|Write the evidence/);
    expect(md).toContain('bunx skills add upex-galaxy/agentic-user-skills --skill explain -g');
  });

  test('scene.js and explain.json travel when present; a storage file without values travels too', async () => {
    const dir = exampleDir();
    writeFileSync(join(dir, 'scene.js'), '// generated by explain demo: edit freely; demo --force rewrites it\nexport default () => ({});\n');
    writeFileSync(join(dir, 'explain.json'), '{"preset":"studio"}');
    for (const f of ['enrolled', 'loggedin']) { writeFileSync(join(dir, 'flows', `${f}.storage.json`), '{"cookies":[],"origins":[]}'); }
    const r = await packDemo(dir, { env: {} });
    expect(r.files).toEqual(expect.arrayContaining(['scene.js', 'explain.json', 'flows/enrolled.storage.json', 'flows/loggedin.storage.json']));
    expect(r.skippedStorage).toEqual([]);
    const md = read(r.dir, 'RENDER.md');
    expect(md).toContain('run this step after every record');
    expect(md).not.toContain('travel in the pack: skip');
    expect(md).toContain('2. Write the scene, always after record');
    expect(md).not.toContain('Provided by the cloud environment');
  });

  test('voice clips of this video travel in voice/ and RENDER.md points EXPLAIN_VOICE_DIR at them', async () => {
    const dir = exampleDir();
    const cache = temp();
    process.env.EXPLAIN_VOICE_DIR = cache;
    delete process.env.EXPLAIN_VOICE;
    writeFileSync(join(dir, 'scene.js'), 'export default ({ scene }) => ({ title: \'T\', lang: \'es\', scenes: [scene({ name: \'a\', dur: 8, say: [\'Hola mundo.\', \'Segunda frase.\'], build(s) { s.heading({ text: \'Hola\' }); } })] });\n');
    writeFileSync(join(dir, 'explain.json'), '{"voice":{"provider":"kokoro"}}');
    const a = await resolveAudio(join(dir, 'scene.js'), {}, { voice: { provider: 'kokoro' } });
    const entries = planVoice(a.cues, a.voice!);
    expect(entries).toHaveLength(2);
    writeFileSync(entries[0].wav, 'RIFFfake');
    writeFileSync(join(cache, 'unrelated.wav'), 'RIFFother');
    const r = await packDemo(dir, { env: {} });
    expect(r.voiceClips).toBe(1);
    expect(readdirSync(join(r.dir, 'voice'))).toEqual([`${entries[0].key}.wav`]);
    const md = read(r.dir, 'RENDER.md');
    expect(md).toContain('export EXPLAIN_VOICE_DIR=render-pack/voice');
    expect(md).toContain('1 line(s) have no clip');
  });

  test('a secret value in the pack fails it, names the file and the variable, prints no value and leaves no folder', async () => {
    process.env.PACK_SENTINEL = SENTINEL;
    const dir = exampleDir();
    const flow = JSON.parse(read(dir, 'flows', 'ac1.flow.json')) as { steps: Array<Record<string, unknown>> };
    flow.steps.push({ do: 'fill', target: { label: 'Clave' }, valueEnv: 'PACK_SENTINEL' });
    writeFileSync(join(dir, 'flows', 'ac1.flow.json'), JSON.stringify(flow));
    // The variable alone is fine: the pack names it and holds no value.
    expect((await packDemo(dir)).envNames).toContain('PACK_SENTINEL');
    // The value typed into a flow on purpose is not.
    flow.steps.push({ do: 'fill', target: { label: 'Otro' }, value: SENTINEL });
    writeFileSync(join(dir, 'flows', 'ac1.flow.json'), JSON.stringify(flow));
    let message = '';
    try { await packDemo(dir); }
    catch (e) { message = (e as Error).message; }
    expect(message).toContain('flows/ac1.flow.json (PACK_SENTINEL)');
    expect(message).not.toContain(SENTINEL);
    expect(existsSync(join(dir, 'render-pack'))).toBe(false);

    const err = spyOn(console, 'error').mockImplementation(() => {});
    try {
      expect(await packCommand([dir], {})).toBe(1);
      expect(err.mock.calls.map(c => String(c[0])).join('\n')).not.toContain(SENTINEL);
    }
    finally { err.mockRestore(); }
  });

  test('an invalid demo.json is refused and an older pack is replaced, not merged', async () => {
    const dir = exampleDir();
    mkdirSync(join(dir, 'render-pack'), { recursive: true });
    writeFileSync(join(dir, 'render-pack', 'stale.txt'), 'old');
    const out = spyOn(console, 'log').mockImplementation(() => {});
    const err = spyOn(console, 'error').mockImplementation(() => {});
    try {
      expect(await packCommand([dir], {})).toBe(0);
      expect(out).toHaveBeenLastCalledWith(join(dir, 'render-pack'));
      expect(existsSync(join(dir, 'render-pack', 'stale.txt'))).toBe(false);
      expect(err.mock.calls.map(c => String(c[0])).join('\n')).toContain('holds cookies or localStorage values');

      const bad = exampleDir();
      const demo = JSON.parse(read(bad, 'demo.json')) as Record<string, unknown>;
      demo.criteria = [];
      writeFileSync(join(bad, 'demo.json'), JSON.stringify(demo));
      expect(await packCommand([bad], {})).toBe(1);
      expect(existsSync(join(bad, 'render-pack'))).toBe(false);
      expect(await packCommand([], {})).toBe(2);
      expect(loadDemo(dir).criteria).toHaveLength(3);
    }
    finally { out.mockRestore(); err.mockRestore(); }
  });
});
