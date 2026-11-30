import { around, box, clipTo, contain, drawT, fillRect, line, piece, rectRef, resolveRect, ring, size, textKit, textW } from '../kit.js';
// Demo family: recorded footage of a real app (a clip from `explain record`) drawn into a rect, and a backstage window
// that blurs and darkens it while a diagram of "what happens behind" is drawn on top with the existing pieces.
// s.footage({ id, clip, rect | in, segments, at = 0, until, fit = 'contain' })
// s.backstage({ footage, at, until, blur = 14, dim = 0.5, ramp = 0.4 })
// s.timeSkip({ at, dur = 1.1, seconds, rect | cx, cy, color = 'accent' })
// s.follow({ footage, zoom = 1.8, lead = 0.7, move = 0.6, hold = 1.0, types = ['click', 'fill', 'select', 'proof'], cursor = true, finalReset = true })
// Frames load asynchronously: the footage item has prepare(t), the engine awaits it before render(t), and render draws
// the cached frame (a 'panel' fill until it is loaded). Footage needs the page's assets (s.assets, from footage/ next to the scene).
import { clamp, ease, prog } from '../math.js';

const CUT = { minWait: 1.5, edge: 0.4, collapse: 1.0, hardCut: 20, backstageHold: 4.5 };

/**
 * Clip time where the first page has painted: the end of the clip's first goto step plus 0.1 s, or 0 without one. A clip
 * starts blank before that, so the default and 'auto' segments begin there (events before it map to null).
 */
export function leadIn(meta) {
  const g = (meta.events ?? []).find(e => e.type === 'step' && e.do === 'goto' && Number.isFinite(e.end));
  return g ? Math.min(g.end + 0.1, Math.max(0, meta.duration - 0.1)) : 0;
}

/** Scene seconds a segment lasts: a hold lasts its `hold`, any other (to - from) / speed. */
const segLen = g => (g.hold !== undefined ? g.hold : (g.to - g.from) / g.speed);

const FITS = ['contain', 'cover'];

function checkSegments(raw, meta, id) {
  if (!Array.isArray(raw) || !raw.length) { throw new Error(`footage "${id}": segments must be a non-empty list of { from, to, speed }`); }
  return raw.map((g, i) => {
    if (g?.hold !== undefined) {
      const c = Number(g.at ?? g.from);
      const what = `footage "${id}" hold ${i}`;
      if (!Number.isFinite(c) || c < 0 || c > meta.duration + 1e-6) { throw new Error(`${what}: at is a clip time within the clip (0 to ${meta.duration} s), got ${g.at ?? g.from}`); }
      if (!(Number(g.hold) > 0) || !Number.isFinite(Number(g.hold))) { throw new Error(`${what}: hold must be a number of seconds above 0 (got ${g.hold})`); }
      return { from: c, to: c, speed: 1, hold: Number(g.hold), ...(g.backstage ? { backstage: g.backstage } : {}) };
    }
    const from = Number(g?.from);
    const to = Number(g?.to);
    const speed = g?.speed ?? 1;
    const what = `footage "${id}" segment ${i}`;
    if (!Number.isFinite(from) || !Number.isFinite(to) || from < 0 || to <= from) { throw new Error(`${what}: from and to are clip seconds with 0 <= from < to (got ${g?.from}, ${g?.to})`); }
    if (to > meta.duration + 1e-6) { throw new Error(`${what}: to ${to} is past the end of the clip (${meta.duration} s)`); }
    if (!(speed > 0) || !Number.isFinite(speed)) { throw new Error(`${what}: speed must be a number above 0 (got ${g?.speed})`); }
    return { from, to, speed, ...(g.skip ? { skip: g.skip } : {}), ...(g.cutBefore !== undefined ? { cutBefore: g.cutBefore } : {}) };
  });
}

/**
 * Segments that cut the dead time of a clip: every wait event (not keep: true) longer than cut.minWait keeps cut.edge
 * seconds at 1x on each side and plays its middle fast so it lasts about cut.collapse seconds; a wait longer than
 * cut.hardCut drops its middle entirely. Defaults { minWait: 1.5, edge: 0.4, collapse: 1.0, hardCut: 20 }. A compressed
 * segment carries skip: { seconds } and the segment after a cut carries cutBefore: seconds (real seconds skipped).
 * Every backstage event of the clip gets a hold segment at its start ({ from: c, to: c, hold, backstage: { id, what, end } }):
 * the frame at clip time c stands still for cut.backstageHold seconds (4.5; 0 turns it off) before the rest plays. A hold
 * segment can also be written by hand: { at: c, hold: seconds }.
 */
export function autoSegments(meta, cut = {}) {
  const c = { ...CUT, ...cut };
  const segs = [];
  const start = leadIn(meta);
  let cur = start;
  let pending;
  const push = (from, to, speed = 1, extra = {}) => {
    if (to - from <= 1e-6) { return; }
    segs.push({ from, to, speed, ...extra, ...(pending !== undefined ? { cutBefore: pending } : {}) });
    pending = undefined;
  };
  const round = v => Math.round(v * 10) / 10;
  const waits = (meta.events ?? []).filter(e => e.type === 'wait' && !e.keep && Number.isFinite(e.t) && Number.isFinite(e.end) && e.end - e.t > c.minWait).sort((a, b) => a.t - b.t);
  for (const w of waits) {
    const a = w.t + c.edge;
    const b = Math.min(w.end, meta.duration) - c.edge;
    const middle = b - a;
    const hard = w.end - w.t > c.hardCut;
    // The badge tells the real length of the wait: end - t, not the compressed middle.
    const len = round(Math.min(w.end, meta.duration) - w.t);
    if (a < cur || middle <= 0 || (!hard && middle <= c.collapse)) { continue; }
    push(cur, a);
    if (hard) { pending = len; }
    else { push(a, b, middle / c.collapse, { skip: { seconds: len } }); }
    cur = b;
  }
  push(cur, meta.duration);
  if (c.backstageHold > 0) {
    const stages = (meta.events ?? []).filter(e => e.type === 'backstage' && Number.isFinite(e.t) && e.t >= start && e.t <= meta.duration).sort((a, b) => a.t - b.t);
    for (const b of stages) {
      const hold = { from: b.t, to: b.t, speed: 1, hold: c.backstageHold, backstage: { id: b.id, what: b.what, end: b.end } };
      const i = segs.findIndex(g => g.to > b.t + 1e-9);
      if (i < 0) { segs.push(hold); }
      else if (segs[i].from >= b.t - 1e-9) { segs.splice(i, 0, hold); }
      else {
        // The hold falls inside a segment: split it, the cut marker stays before the hold and the skip is shared by length.
        const g = segs[i];
        const share = (b.t - g.from) / (g.to - g.from);
        const { cutBefore, skip, ...rest } = g;
        segs.splice(i, 1, { ...rest, to: b.t, ...(cutBefore !== undefined ? { cutBefore } : {}), ...(skip ? { skip: { seconds: round(skip.seconds * share) } } : {}) }, hold, { ...rest, from: b.t, ...(skip ? { skip: { seconds: round(skip.seconds * (1 - share)) } } : {}) });
      }
    }
  }
  return segs;
}

/** The label of a time skip: "+38 s", or "+2 min" from 60 s. */
export function skipLabel(seconds) {
  const r = Math.max(1, Math.round(seconds));
  return r < 60 ? `+${r} s` : `+${Math.round(seconds / 60)} min`;
}

/** A URL as a browser shows it: host and path without query or scheme; a file URL shows its last two path parts. */
export function shortUrl(url) {
  let u;
  try { u = new URL(url); }
  catch { return String(url ?? '').slice(0, 56); }
  const path = u.pathname.replace(/\/$/, '');
  const out = u.protocol === 'file:' ? path.split('/').slice(-2).join('/') : `${u.host}${path}`;
  return out.length > 56 ? `${out.slice(0, 55)}…` : out;
}

/**
 * Recorded footage in a rect. o: id, clip (a clip id from footage/), rect | in (a host body such as 'web.body'),
 * segments ([{ from, to, speed = 1 }] in clip seconds, played one after the other from `at`; default the whole clip
 * at 1x; after the last one the last frame holds), at (0), until, fit ('contain' keeps the aspect and centers, 'cover'
 * fills and crops), z. The frame shown is the last one with t <= the clip time. Registers `<id>.page`, the drawn image
 * rect in scene coordinates. segments: 'auto' cuts the dead time of the clip (autoSegments; options in `cut`) and adds a
 * timeSkip marker per skip unless timeSkip: false. frame: 'browser' (with url, else the clip's url) puts the footage in a
 * browser sized into `area` (a rect or a registered id; default the content area s.area) whose body has the clip's
 * aspect, registered as `<id>.browser`. segments may hold a frame still: { at: c, hold: seconds } shows the frame at clip
 * time c for that long (autoSegments adds one per backstage event). Members: backstages ([{ id, at, end, what }]: scene
 * time of each backstage event of the clip, from its hold to the end of its compressed wait; put s.backstage and its
 * diagram there), skips
 * ([{ at, end, seconds }]: scene time of each compressed or cut part), meta (clip.json), page, clipAt(t) (scene-local t -> clip t), sceneAt(c) (clip t ->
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
  const ar = meta.viewport.w / meta.viewport.h;
  const framed = o.frame === 'browser';
  if (o.frame !== undefined && !framed) { throw new Error(`footage "${id}": frame must be 'browser' (got ${JSON.stringify(o.frame)})`); }
  const at = o.at ?? 0;
  let cursor = at;
  const auto = o.segments === 'auto';
  const segs = checkSegments(auto ? autoSegments(meta, o.cut) : (o.segments ?? [{ from: leadIn(meta), to: meta.duration }]), meta, id).map((g) => {
    const seg = { ...g, at: cursor, end: cursor + segLen(g) };
    cursor = seg.end;
    return seg;
  });
  const end = cursor;
  const last = segs[segs.length - 1];
  const sceneAt = (c) => {
    for (const g of segs) {
      if (c >= g.from - 1e-9 && c <= g.to + 1e-9) { return g.at + (c - g.from) / g.speed; }
    }
    return null;
  };
  let place = { ...o, id };
  if (framed) {
    // The browser piece sizes its body from the style (bar and gap, as engine/pieces/devices.js does): fit a body of the
    // clip's aspect into the content area, then ask the browser for exactly that rect.
    const bar = Math.round(Math.max(size(s, 'min'), size(s, 'label', 0.6)) * 2.5);
    const gap = Math.round(bar * 0.16);
    const host = o.area ? rectRef(s, o.area) : o.rect || o.in || [o.x, o.y, o.w, o.h].every(Number.isFinite) ? resolveRect(s, { ...o, id: undefined }, 'footage') : s.area;
    const bh = Math.min(host.h - bar - gap * 2, (host.w - gap * 2) / ar);
    const rect = { x: host.x + (host.w - bh * ar - gap * 2) / 2, y: host.y + (host.h - bh - bar - gap * 2) / 2, w: bh * ar + gap * 2, h: bh + bar + gap * 2 };
    const bid = `${id}.browser`;
    // The URL bar follows the clip's page changes: the page at the start, then one entry per nav event.
    let url = o.url;
    if (url === undefined) {
      const navs = (meta.events ?? []).filter(e => e.type === 'nav' && e.url);
      const from = segs[0].from;
      url = [{ at, url: shortUrl([...navs].reverse().find(e => e.t <= from + 1e-9)?.url ?? meta.url) }];
      for (const e of navs) {
        const te = e.t > from + 1e-9 ? sceneAt(e.t) : null;
        if (te !== null && shortUrl(e.url) !== url[url.length - 1].url) { url.push({ at: te, url: shortUrl(e.url) }); }
      }
    }
    s.browser({ id: bid, rect, url, at, until: o.until, dur: 0.35, typeUrl: false });
    place = { ...o, id, rect: undefined, in: `${bid}.body`, inset: 0 };
  }
  const area = resolveRect(s, place, 'footage');
  const fitted = contain(area, ar);
  const page = fit === 'contain'
    ? fitted
    : (() => {
        const w = Math.max(area.w, area.h * ar);
        const h = w / ar;
        return { x: area.x + (area.w - w) / 2, y: area.y + (area.h - h) / 2, w, h };
      })();
  s.reg.add(`${id}.page`, page);

  const backstages = segs.flatMap((g, i) => {
    if (!g.backstage) { return []; }
    const later = segs.slice(i + 1).find(h => h.hold === undefined && g.backstage.end >= h.from - 1e-9 && g.backstage.end <= h.to + 1e-9);
    return [{ id: g.backstage.id, what: g.backstage.what, at: g.at, end: later ? later.at + (g.backstage.end - later.from) / later.speed : g.end }];
  });
  const skips = segs.flatMap((g) => {
    if (g.skip) { return [{ at: g.at, end: g.end, seconds: g.skip.seconds }]; }
    return g.cutBefore !== undefined ? [{ at: g.at, end: g.at, seconds: g.cutBefore }] : [];
  });
  // 'auto' adds a marker per skip unless timeSkip: false; explicit segments that carry skip info get them with timeSkip: true.
  if (auto ? o.timeSkip !== false : o.timeSkip === true) {
    for (const k of skips) { s.timeSkip({ at: k.at, dur: Math.max(1.1, k.end - k.at), seconds: k.seconds, within: page }); }
  }

  const clipAt = (t) => {
    if (t <= segs[0].at) { return segs[0].from; }
    for (const g of segs) {
      if (t < g.end) { return g.hold !== undefined ? g.from : g.from + (t - g.at) * g.speed; }
    }
    return last.to;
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

  return piece(s, place, {
    kind: 'footage',
    rect: area,
    end,
    ...(framed ? { vis: t => (t < at ? 0 : prog(t, at, 0.35) * (o.until === undefined ? 1 : 1 - prog(t, o.until, 0.35))) } : {}),
    extra: {
      meta,
      page,
      clipAt,
      sceneAt,
      toScene,
      skips,
      backstages,
      segmentsOut: segs.map(({ from, to, speed, hold, at: a, end: e }) => ({ from, to, speed, ...(hold !== undefined ? { hold } : {}), at: a, end: e })),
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

/**
 * The "time travel" marker: a pill with a small clock whose hand spins fast and the time skipped ("+38 s", "+2 min").
 * HUD (the camera never moves it), opaque on a solid panel. o: at, dur (1.1), seconds, rect | cx, cy | within (a rect: its
 * top-right corner; default the content area, clear of the heading; footage passes its page rect), color ('accent'), id, z. Its text goes to QA like any text; QA lets it sit over footage.
 */
export function timeSkip(s, o = {}) {
  const id = o.id ?? s.uid('timeskip');
  const at = o.at ?? 0;
  const dur = o.dur ?? 1.1;
  if (!(o.seconds > 0)) { throw new Error(`timeSkip "${id}": seconds must be above 0 (got ${o.seconds})`); }
  const label = skipLabel(o.seconds);
  const color = o.color ?? 'accent';
  const px = size(s, 'label', 0.9);
  const h = Math.round(px * 2.2);
  const r = h * 0.28;
  const pad = h * 0.3;
  const tw = textW(s, label, px, 'body', 700);
  const w = Math.round(pad + r * 2 + h * 0.22 + tw + h * 0.4);
  const rect = o.rect ?? (Number.isFinite(o.cx) && Number.isFinite(o.cy)
    ? { x: o.cx - w / 2, y: o.cy - h / 2, w, h }
    : { x: (o.within ?? s.area).x + (o.within ?? s.area).w - w - (o.within ? 16 : 8), y: (o.within ?? s.area).y + (o.within ? 16 : 12), w, h });
  const ccx = rect.x + pad + r;
  const ccy = rect.y + rect.h / 2;
  const tx = ccx + r + h * 0.22;
  const tk = textKit(s);
  const spec = tk.make(label, tx, ccy, rect.x + rect.w - h * 0.2 - tx, { px, role: 'body', weight: 700, color: 'ink' });
  const vis = t => (t < at ? 0 : 1 - prog(t, at + dur - 0.35, 0.35));
  return piece(s, { ...o, id, hud: true, z: o.z ?? 6 }, {
    kind: 'timeskip',
    rect,
    tk,
    vis,
    end: at + dur,
    qa: (_api, t) => ({ rect, alpha: vis(t), overlap: true, texts: tk.qa(t) }),
    draw(api, t) {
      const pop = ease.out(prog(t, at, 0.25));
      around(api, rect.x + rect.w / 2, ccy, { scale: 0.85 + 0.15 * pop }, () => {
        // A solid backing first: the badge sits over a recorded screen and must stay readable and opaque.
        fillRect(api, rect, 'bg', 1, rect.h / 2);
        box(api, rect, { kind: 'pill', stroke: color, fill: 'panel', lw: 2.5, glow: 6 });
        ring(api, ccx, ccy, r, { color, lw: 2.5, glow: 0 });
        const a = (t - at) * 16;
        line(api, [[ccx, ccy], [ccx + Math.sin(a) * r * 0.78, ccy - Math.cos(a) * r * 0.78]], { color, lw: 2.5, glow: 0 });
        line(api, [[ccx, ccy], [ccx + Math.sin(a / 12) * r * 0.45, ccy - Math.cos(a / 12) * r * 0.45]], { color, lw: 2.5, glow: 0 });
        drawT(api, spec, {});
      });
    },
  });
}

/**
 * Camera and cursor that follow the clip's events. o: footage (id or item), zoom (1.8: a wish, capped by camera.focus so
 * the padded target fits), lead (0.7 s: the camera arrives this long before the event), move (0.6 s), hold (1.0 s on a
 * target, counted from arrival), holdProof (2.0 s: a proof is held until this long after the proof itself), types (['click', 'fill', 'select', 'proof']: step kinds and event types), cursor (true: it moves through click, fill, select and hover events only; a proof is a camera target, never a cursor one). Events map to scene
 * time with sceneAt; one in no segment is skipped. Moves never overlap: one that would is shortened, or dropped when
 * a previous move leaves it under 0.25 s (an event too close to the scene start arrives late instead). The camera goes back to 1x on a page change
 * (nav event) and after the last event (finalReset: false keeps it on the last focus); between two events on the same page it moves from one focus to the next, however long the gap. It is at 1x during every backstage window of the footage (f.backstages): it
 * resets before the window starts, no focus is made inside it (those events are skipped) and an event right after it
 * arrives as soon as the window is over; the cursor is hidden during the window. Each target is registered as `<footage>.focus-<n>` and the camera focuses it by
 * id. The cursor passes through the points of the events (a CSS px point, else the rect's center), arrives 0.15 s before
 * each event, clicks at click times and fades after the last one. Exposes focuses ([{ id, at, dur, rect, event }]), resets and cursors ([{ id, from, until }]: when each cursor shows).
 */
export function follow(s, o = {}) {
  const f = typeof o.footage === 'string' ? s.items.find(it => it.kind === 'footage' && it.id === o.footage) : o.footage;
  if (!f?.sceneAt) { throw new Error(`follow: no footage ${JSON.stringify(o.footage?.id ?? o.footage)} in this scene (footage items: ${s.items.filter(it => it.kind === 'footage').map(it => it.id).join(', ') || 'none'}). Add s.footage first`); }
  const id = o.id ?? s.uid('follow');
  const zoom = o.zoom ?? 1.8;
  const lead = o.lead ?? 0.7;
  const move = o.move ?? 0.6;
  const hold = o.hold ?? 1.0;
  const holdProof = o.holdProof ?? 2.0;
  const types = o.types ?? ['click', 'fill', 'select', 'proof'];
  const MIN = 0.25;
  const xy = p => (Array.isArray(p) ? p : p && Number.isFinite(p.x) && Number.isFinite(p.y) ? [p.x, p.y] : null);
  const events = [];
  for (const ev of f.meta.events ?? []) {
    const kind = ev.type === 'step' ? ev.do : ev.type;
    if (!types.includes(kind)) { continue; }
    const te = f.sceneAt(ev.t);
    if (te === null) { continue; }
    const pt = xy(ev.point) ?? (ev.rect ? [ev.rect.x + ev.rect.w / 2, ev.rect.y + ev.rect.h / 2] : null);
    const rect = ev.rect ?? (pt ? { x: pt[0] - 30, y: pt[1] - 20, w: 60, h: 40 } : null);
    if (!rect) { continue; }
    const tEnd = ev.end === undefined ? te : (f.sceneAt(ev.end) ?? te);
    events.push({ event: ev, kind, te, tEnd: Math.max(te, tEnd), rect, pt });
  }
  events.sort((a, b) => a.te - b.te);
  const navs = (f.meta.events ?? []).filter(e => e.type === 'nav').map(e => f.sceneAt(e.t)).filter(t => t !== null);
  const navBetween = (a, b) => navs.some(t => t > a && t <= b);

  const focuses = [];
  const resets = [];
  let prevEnd = 0;
  let last = null;
  const wins = [...(f.backstages ?? [])].sort((a, b) => a.at - b.at);
  const inWindow = t => wins.some(w => t >= w.at && t < w.end);
  let wi = 0;
  // `deadline`: the reset must be over by then (a backstage window starts).
  const reset = (deadline) => {
    let at = Math.max(last.until, last.tEnd + 0.2, prevEnd);
    if (deadline !== undefined) { at = Math.max(Math.min(at, deadline - move), prevEnd); }
    s.camera.reset(at, move);
    resets.push({ at, dur: move });
    prevEnd = at + move;
    last = null;
  };
  const flushWindows = (before) => {
    while (wi < wins.length && wins[wi].at <= before) {
      if (last) { reset(wins[wi].at); }
      wi++;
    }
  };
  for (const e of events) {
    flushWindows(e.te);
    if (inWindow(e.te)) { continue; }
    // Only a page change resets the camera between two events: on the same page it moves from one focus to the next, however
    // long the gap (a footage hold, a pause), so a fill and the click that submits it are not separated by a trip to 1x.
    if (last && navBetween(last.te, e.te)) { reset(); }
    // The earliest start is the scene start, or right after the previous move. An event too early for a full move still
    // gets its zoom, arriving as soon as a MIN-second move allows; only a previous move can make a move too short to keep.
    // After a backstage window the camera may not start before it ends: that too arrives late instead of being dropped.
    const bound = Math.max(prevEnd + (last ? Math.min(hold, 0.35) : 0), last?.proof ? last.until : 0);
    const afterWindow = Math.max(0, ...wins.filter(w => w.end > e.te - lead - move && w.end <= e.te).map(w => w.end));
    const start = Math.max(e.te - lead - move, bound, afterWindow, 0);
    let arrive = e.te - lead;
    if (arrive - start < MIN) {
      if (bound > 0 && bound >= afterWindow) { continue; }
      arrive = start + MIN;
    }
    const fid = `${f.id}.focus-${focuses.length}`;
    const rect = f.toScene(e.rect);
    s.reg.add(fid, rect);
    s.camera.focus(fid, start, arrive - start, { zoom });
    focuses.push({ id: fid, at: start, dur: arrive - start, rect, event: e.event });
    prevEnd = arrive;
    // A proof is held longer, counted from the proof itself: the zoom stays while the generator's box is on it.
    const proof = e.kind === 'proof';
    last = { te: e.te, tEnd: e.tEnd, arrive, proof, until: proof ? Math.max(arrive + hold, e.te + holdProof) : arrive + hold };
  }
  flushWindows(Infinity);
  // finalReset: false keeps the camera on the last focus (a proof) for good: a generated scene covers the page with its verdict card.
  if (last && o.finalReset !== false) { reset(); }

  const cursors = [];
  if (o.cursor !== false) {
    // One cursor per stretch between backstage windows: it is gone while a window runs.
    const acts = events.filter(e => ['click', 'fill', 'select', 'hover'].includes(e.kind) && e.pt && !inWindow(e.te));
    const groups = [];
    for (const e of acts) {
      const n = wins.filter(w => w.end <= e.te).length;
      if (groups.length && groups[groups.length - 1].n === n) { groups[groups.length - 1].acts.push(e); }
      else { groups.push({ n, acts: [e] }); }
    }
    groups.forEach((g, gi) => {
      const floor = Math.max(0, ...wins.filter(w => w.end <= g.acts[0].te).map(w => w.end));
      const keys = [];
      const isRelease = [];
      const key = (t, x, y, release = false) => {
        keys.push([Math.max(t, keys.length ? keys[keys.length - 1][0] + 0.02 : floor), x, y]);
        isRelease.push(release);
      };
      // The cursor starts in the middle of the page. For each event it leaves the previous point late enough to travel
      // in about 0.5 to 1.1 s and arrives 0.04 s before the event time (the click ring), so it is moving toward the point
      // during the 0.4 s before the click. A short gap after the previous event takes priority over its release (the
      // cursor leaves a typing field slightly early instead of teleporting).
      key(Math.max(floor, g.acts[0].te - 0.9), f.page.x + f.page.w / 2, f.page.y + f.page.h / 2, true);
      let prev = { x: keys[0][1], y: keys[0][2], release: keys[0][0] };
      for (const e of g.acts) {
        const [x, y] = f.toScene(e.pt);
        const arrive = e.te - 0.04;
        let depart = Math.max(prev.release, arrive - clamp(Math.hypot(x - prev.x, y - prev.y) / 900, 0.5, 1.1));
        if (arrive - depart < 0.4) { depart = arrive - 0.4; }
        while (keys.length > 1 && isRelease[isRelease.length - 1] && keys[keys.length - 1][0] > depart - 0.02) {
          keys.pop();
          isRelease.pop();
        }
        if (keys[keys.length - 1][0] < depart - 0.02) { key(depart, prev.x, prev.y); }
        key(arrive, x, y);
        key(Math.max(e.tEnd + 0.05, e.te + 0.1), x, y, true);
        prev = { x, y, release: keys[keys.length - 1][0] };
      }
      const lastKey = keys[keys.length - 1][0];
      const nextWin = wins.find(w => w.at >= lastKey - 1e-9);
      const until = Math.max(lastKey, Math.min(lastKey + 0.8, nextWin ? nextWin.at - 0.3 : Infinity));
      const cid = gi === 0 ? `${f.id}.cursor` : `${f.id}.cursor-${gi + 1}`;
      s.cursor({ id: cid, path: keys, clicks: g.acts.filter(e => e.kind === 'click').map(e => e.te), until });
      cursors.push({ id: cid, from: keys[0][0], until });
    });
  }
  return piece(s, { ...o, id }, { kind: 'follow', draw() {}, qa: false, extra: { focuses, resets, cursors } });
}

/**
 * Scene-local seconds the footage plays for these options: what `item.end - at` would be. o: segments ('auto' or a list
 * of { from, to, speed } or { at, hold }; default the whole clip at 1x; holds count), cut (the 'auto' options). Pure: a generator calls it to size a
 * scene (dur = footageEnd(...) plus margins) before building anything.
 */
export function footageEnd(meta, o = {}) {
  const raw = o.segments === 'auto' ? autoSegments(meta, o.cut) : (o.segments ?? [{ from: leadIn(meta), to: meta.duration }]);
  return checkSegments(raw, meta, 'footage').reduce((n, g) => n + segLen(g), 0);
}

/**
 * The segments s.footage would play for these options (same o as footageEnd), each with at and end in footage seconds
 * (from the footage start; holds count). Pure: a generator maps clip times with sceneAtSegments.
 */
export function planSegments(meta, o = {}) {
  const raw = o.segments === 'auto' ? autoSegments(meta, o.cut) : (o.segments ?? [{ from: 0, to: meta.duration }]);
  let cursor = 0;
  return checkSegments(raw, meta, 'footage').map((g) => {
    const seg = { ...g, at: cursor, end: cursor + segLen(g) };
    cursor = seg.end;
    return seg;
  });
}

/** Footage seconds of clip time c in planned segments (the footage item's sceneAt without its start offset); null when c is in a cut. A time in a hold maps to the hold's start. */
export function sceneAtSegments(segs, c) {
  for (const g of segs) {
    if (c >= g.from - 1e-9 && c <= g.to + 1e-9) { return g.at + (g.hold !== undefined ? 0 : (c - g.from) / g.speed); }
  }
  return null;
}

export const pieces = { footage, backstage, timeSkip, follow };
