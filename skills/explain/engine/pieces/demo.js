import { clipTo, contain, fillRect, piece, resolveRect } from '../kit.js';
// Demo family: recorded footage of a real app (a clip from `explain record`) drawn into a rect, and a backstage window
// that blurs and darkens it while a diagram of "what happens behind" is drawn on top with the existing pieces.
// s.footage({ id, clip, rect | in, segments, at = 0, until, fit = 'contain' })
// s.backstage({ footage, at, until, blur = 14, dim = 0.5, ramp = 0.4 })
// Frames load asynchronously: the footage item has prepare(t), the engine awaits it before render(t), and render draws
// the cached frame (a 'panel' fill until it is loaded). Footage needs the page's assets (s.assets, from footage/ next to the scene).
import { clamp, ease, prog } from '../math.js';

const FITS = ['contain', 'cover'];

function checkSegments(raw, meta, id) {
  if (!Array.isArray(raw) || !raw.length) { throw new Error(`footage "${id}": segments must be a non-empty list of { from, to, speed }`); }
  return raw.map((g, i) => {
    const from = Number(g?.from);
    const to = Number(g?.to);
    const speed = g?.speed ?? 1;
    const what = `footage "${id}" segment ${i}`;
    if (!Number.isFinite(from) || !Number.isFinite(to) || from < 0 || to <= from) { throw new Error(`${what}: from and to are clip seconds with 0 <= from < to (got ${g?.from}, ${g?.to})`); }
    if (to > meta.duration + 1e-6) { throw new Error(`${what}: to ${to} is past the end of the clip (${meta.duration} s)`); }
    if (!(speed > 0) || !Number.isFinite(speed)) { throw new Error(`${what}: speed must be a number above 0 (got ${g?.speed})`); }
    return { from, to, speed };
  });
}

/**
 * Recorded footage in a rect. o: id, clip (a clip id from footage/), rect | in (a host body such as 'web.body'),
 * segments ([{ from, to, speed = 1 }] in clip seconds, played one after the other from `at`; default the whole clip
 * at 1x; after the last one the last frame holds), at (0), until, fit ('contain' keeps the aspect and centers, 'cover'
 * fills and crops), z. The frame shown is the last one with t <= the clip time. Registers `<id>.page`, the drawn image
 * rect in scene coordinates. Members: meta (clip.json), page, clipAt(t) (scene-local t -> clip t), sceneAt(c) (clip t ->
 * scene-local t, or null when c is in no segment), toScene(rect | [x, y]) (CSS px of the viewport -> scene coordinates),
 * segmentsOut ([{ from, to, speed, at, end }] in scene time), end (scene time the last segment ends).
 */
export function footage(s, o) {
  const id = o.id ?? s.uid('footage');
  const clipId = o.clip;
  if (!s.assets?.has(clipId)) { throw new Error(`footage: no clip ${JSON.stringify(clipId)} (clips: ${s.assets?.ids().join(', ') || 'none'}). Run: explain record <dir> ...`); }
  const meta = s.assets.clip(clipId);
  const fit = o.fit ?? 'contain';
  if (!FITS.includes(fit)) { throw new Error(`footage "${id}": fit must be one of ${FITS.join(', ')} (got ${JSON.stringify(o.fit)})`); }
  const area = resolveRect(s, { ...o, id }, 'footage');
  const ar = meta.viewport.w / meta.viewport.h;
  const fitted = contain(area, ar);
  const page = fit === 'contain'
    ? fitted
    : (() => {
        const w = Math.max(area.w, area.h * ar);
        const h = w / ar;
        return { x: area.x + (area.w - w) / 2, y: area.y + (area.h - h) / 2, w, h };
      })();
  s.reg.add(`${id}.page`, page);

  const at = o.at ?? 0;
  let cursor = at;
  const segs = checkSegments(o.segments ?? [{ from: 0, to: meta.duration }], meta, id).map((g) => {
    const seg = { ...g, at: cursor, end: cursor + (g.to - g.from) / g.speed };
    cursor = seg.end;
    return seg;
  });
  const end = cursor;
  const last = segs[segs.length - 1];

  const clipAt = (t) => {
    if (t <= segs[0].at) { return segs[0].from; }
    for (const g of segs) {
      if (t < g.end) { return g.from + (t - g.at) * g.speed; }
    }
    return last.to;
  };
  const sceneAt = (c) => {
    for (const g of segs) {
      if (c >= g.from - 1e-9 && c <= g.to + 1e-9) { return g.at + (c - g.from) / g.speed; }
    }
    return null;
  };
  const k = page.w / meta.viewport.w;
  const toScene = (v) => {
    if (Array.isArray(v)) { return [page.x + v[0] * k, page.y + v[1] * k]; }
    if (v && Number.isFinite(v.x) && Number.isFinite(v.y)) { return { x: page.x + v.x * k, y: page.y + v.y * k, w: (v.w ?? 0) * k, h: (v.h ?? 0) * k }; }
    throw new Error(`footage "${id}": toScene takes a rect { x, y, w, h } or a point [x, y] in CSS px of the viewport`);
  };

  // Backstage windows (s.backstage pushes here): the footage blurs and darkens inside them.
  const windows = [];
  const lookAt = (t) => {
    let blur = 0;
    let dim = 0;
    for (const w of windows) {
      const ramp = Math.min(w.ramp, (w.until - w.at) / 2);
      const kk = ease.inOut(Math.min(prog(t, w.at, ramp), w.until === Infinity ? 1 : 1 - prog(t, w.until - ramp, ramp)));
      blur = Math.max(blur, w.blur * kk);
      dim = Math.max(dim, w.dim * kk);
    }
    return { blur, dim };
  };

  const frameAt = t => s.assets.frameIndex(clipId, clipAt(t));
  const shown = t => t >= at && (o.until === undefined || t < o.until + 0.35);

  return piece(s, { ...o, id }, {
    kind: 'footage',
    rect: area,
    end,
    extra: {
      meta,
      page,
      clipAt,
      sceneAt,
      toScene,
      segmentsOut: segs.map(g => ({ ...g })),
      windows,
      /** Load the frame the scene time t shows (engine.prepare awaits it before render). */
      prepare: async t => (shown(t) ? s.assets.need(clipId, frameAt(t)) : undefined),
    },
    draw(api, t) {
      const bmp = s.assets.bitmap(clipId, frameAt(t));
      const { ctx } = api;
      clipTo(api, area, () => {
        if (!bmp) {
          fillRect(api, page, 'panel', 1, 0);
          return;
        }
        const { blur, dim } = lookAt(t);
        api.alpha(1);
        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = 'high';
        if (blur > 0.01) { ctx.filter = `blur(${blur}px)`; }
        ctx.drawImage(bmp, page.x, page.y, page.w, page.h);
        ctx.filter = 'none';
        if (dim > 0.001) { fillRect(api, area, 'bg', clamp(dim), 0); }
      });
    },
  });
}

/**
 * A window during which footage `footage` (its id, or the item) blurs and darkens: o: footage, at, until, blur (14
 * px), dim (0.5, the alpha of a 'bg' fill), ramp (0.4 s in and out). Draws nothing itself: put the diagram of what
 * happens behind on top of the footage with the existing pieces.
 */
export function backstage(s, o) {
  const id = o.id ?? s.uid('backstage');
  const target = typeof o.footage === 'string' ? s.items.find(it => it.kind === 'footage' && it.id === o.footage) : o.footage;
  if (!target?.windows) { throw new Error(`backstage: no footage ${JSON.stringify(o.footage?.id ?? o.footage)} in this scene (footage items: ${s.items.filter(it => it.kind === 'footage').map(it => it.id).join(', ') || 'none'}). Add s.footage first`); }
  const at = o.at ?? 0;
  const until = o.until ?? Infinity;
  if (!(until > at)) { throw new Error(`backstage "${id}": until (${o.until}) must be after at (${at})`); }
  target.windows.push({ at, until, blur: o.blur ?? 14, dim: o.dim ?? 0.5, ramp: o.ramp ?? 0.4 });
  return piece(s, { ...o, id }, { kind: 'backstage', draw() {}, qa: false, end: Number.isFinite(until) ? until : undefined });
}

export const pieces = { footage, backstage };
