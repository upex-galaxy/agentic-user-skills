// Footage assets: the clips a built page carries (cli/build.ts writes their clip.json files as JSON in
// <script id="explain-assets">) and the frames they point to. A frame is a JPEG served by the CLI session under
// assets/<clip>/frames/<file>; it is fetched and decoded with createImageBitmap on demand and kept in an LRU.
// render(t) never waits for a frame: engine.prepare(t) loads what the time needs first (item.prepare), and render
// draws whatever is cached. A frame a pending prepare asked for is never evicted before it is drawn.

export const ASSETS_ID = 'explain-assets';
const MAX_BITMAPS = 24;

/**
 * Index of the frame shown at clip time c: the last frame with t <= c, the first frame before the clip starts.
 * `frames` is ascending by t. Binary search.
 */
export function frameIndex(frames, c) {
  if (!frames.length) { throw new Error('footage: the clip has no frames'); }
  let lo = 0;
  let hi = frames.length - 1;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (frames[mid].t <= c) { lo = mid; }
    else { hi = mid - 1; }
  }
  return lo;
}

/**
 * Asset store of one page. `data` is { clips: { <id>: clip.json } }. opts: base ('assets/', relative to the page),
 * fetch and decode (injected in tests; default fetch and createImageBitmap), max (24 decoded frames kept).
 */
export function createAssets(data, opts = {}) {
  const clips = data?.clips ?? {};
  const base = opts.base ?? 'assets/';
  const max = opts.max ?? MAX_BITMAPS;
  const doFetch = opts.fetch ?? ((...a) => globalThis.fetch(...a));
  const decode = opts.decode ?? (blob => createImageBitmap(blob));
  const cache = new Map(); // key -> ImageBitmap, oldest first
  const pending = new Map(); // key -> Promise
  let hold = new Set();

  const keyOf = (clip, idx) => `${clip}#${idx}`;
  const get = (id) => {
    const clip = Object.hasOwn(clips, id) ? clips[id] : undefined;
    if (!clip) { throw new Error(`footage: no clip ${JSON.stringify(id)} (clips: ${Object.keys(clips).join(', ') || 'none'})`); }
    return clip;
  };
  const evict = () => {
    for (const key of cache.keys()) {
      if (cache.size <= max) { return; }
      if (hold.has(key)) { continue; }
      cache.get(key)?.close?.();
      cache.delete(key);
    }
  };

  const api = {
    clips,
    ids: () => Object.keys(clips),
    has: id => Object.hasOwn(clips, id),
    /** The clip.json of `id`; throws when the page has no such clip. */
    clip: get,
    /** Index of the frame shown at clip time c. */
    frameIndex: (id, c) => frameIndex(get(id).frames, c),
    /** URL of a frame, relative to the page. */
    url: (id, idx) => `${base}${encodeURIComponent(id)}/frames/${encodeURIComponent(get(id).frames[idx].f)}`,
    /** The decoded frame when it is cached (and marks it most recently used), else null. Synchronous. */
    bitmap(id, idx) {
      const key = keyOf(id, idx);
      const bmp = cache.get(key);
      if (!bmp) { return null; }
      cache.delete(key);
      cache.set(key, bmp);
      return bmp;
    },
    /** Start a new set of frames that must stay cached: every need() until the next beginHold() joins it. */
    beginHold() {
      hold = new Set();
    },
    /** Load one frame (once, even when asked twice at the same time) and hold it until the next beginHold(). */
    need(id, idx) {
      const key = keyOf(id, idx);
      hold.add(key);
      if (cache.has(key)) { return Promise.resolve(); }
      const wait = pending.get(key);
      if (wait) { return wait; }
      const url = api.url(id, idx);
      const job = (async () => {
        const res = await doFetch(url);
        if (!res.ok) { throw new Error(`footage: cannot load ${url} (HTTP ${res.status})`); }
        const bmp = await decode(await res.blob());
        cache.set(key, bmp);
        evict();
      })().finally(() => pending.delete(key));
      pending.set(key, job);
      return job;
    },
    /** Number of decoded frames kept (tests). */
    size: () => cache.size,
  };
  return api;
}

/** The page's assets from the inert JSON block the build wrote, or null for a page without footage. */
export function readPageAssets(doc = globalThis.document, opts) {
  const el = doc?.getElementById?.(ASSETS_ID);
  if (!el) { return null; }
  const data = JSON.parse(el.textContent);
  return data?.clips && Object.keys(data.clips).length ? createAssets(data, opts) : null;
}
