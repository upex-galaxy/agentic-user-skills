// Studio preset: a light, sober product-demo look for real screen recordings. Near-white field with a very faint grid,
// dark slate ink, one calm indigo accent and a teal second one, flat shapes with a soft shadow, Inter and JetBrains Mono.
// No overlay: no scanlines and no vignette, so a recorded screen keeps its own colors. Exports at 10 Mbps (text on
// screens needs the bits). Preset file: a factory with no imports, `export default ({ math, rough }) => ({ ... })`.
export default ({ math }) => {
  const { clamp, lerp } = math;
  const palette = {
    bg: '#f8fafc',
    ink: '#1e293b',
    dim: '#64748b',
    accent: '#4f46e5',
    accent2: '#0d9488',
    good: '#16a34a',
    warn: '#d97706',
    bad: '#dc2626',
    panel: '#ffffff',
    onPanel: '#1e293b',
    onAccent: '#ffffff',
    shadow: 'rgba(15,23,42,0.16)',
    syntax: { comment: '#64748b', string: '#15803d', keyword: '#4f46e5', number: '#b45309', type: '#0d9488', fn: '#1d4ed8', plain: '#1e293b' },
  };
  Object.assign(palette, { indigo: palette.accent, teal: palette.accent2, green: palette.good, amber: palette.warn });

  const stacks = {
    body: '"Inter", "Helvetica Neue", Arial, sans-serif',
    display: '"Inter", "Helvetica Neue", Arial, sans-serif',
    mono: '"JetBrains Mono", Menlo, monospace',
  };
  const weights = { body: 500, display: 700, mono: 500 };
  const RADIUS = 14;

  const color = tok => palette[tok] ?? palette.syntax[tok] ?? tok;
  const font = (role, px, weight) => `${weight ?? weights[role] ?? 500} ${px}px ${stacks[role] ?? stacks.body}`;

  /** Trace a shape path. r: corner radius for round rects. */
  function pathFor(ctx, kind, rect, r) {
    ctx.beginPath();
    if (kind === 'ellipse') { ctx.ellipse(rect.x + rect.w / 2, rect.y + rect.h / 2, rect.w / 2, rect.h / 2, 0, 0, Math.PI * 2); }
    else if (kind === 'rect' && r === undefined) { ctx.rect(rect.x, rect.y, rect.w, rect.h); }
    else { ctx.roundRect(rect.x, rect.y, rect.w, rect.h, kind === 'pill' ? Math.min(rect.w, rect.h) / 2 : Math.max(0, Math.min(r ?? RADIUS, rect.w / 2, rect.h / 2))); }
  }
  const perimeter = (kind, r) => (kind === 'ellipse' ? Math.PI * (r.w + r.h) * 0.8 : 2 * (r.w + r.h));
  const polyLen = pts => pts.slice(1).reduce((n, q, i) => n + Math.hypot(q[0] - pts[i][0], q[1] - pts[i][1]), 0);
  const softShadow = (ctx, rect) => {
    ctx.shadowColor = palette.shadow;
    ctx.shadowBlur = clamp(Math.min(rect.w, rect.h) * 0.18, 8, 28);
    ctx.shadowOffsetY = clamp(Math.min(rect.w, rect.h) * 0.06, 3, 10);
  };

  /** Catmull-Rom samples through the points (closed wraps around). */
  function smoothPts(pts, closed) {
    const n = pts.length;
    if (n < 3) { return pts; }
    const at = i => (closed ? pts[(i + n) % n] : pts[Math.max(0, Math.min(n - 1, i))]);
    const out = [];
    const segs = closed ? n : n - 1;
    for (let i = 0; i < segs; i++) {
      const [p0, p1, p2, p3] = [at(i - 1), at(i), at(i + 1), at(i + 2)];
      for (let k = 0; k < 12; k++) {
        const t = k / 12;
        const [t2, t3] = [t * t, t * t * t];
        out.push([0, 1].map(d => 0.5 * (2 * p1[d] + (-p0[d] + p2[d]) * t + (2 * p0[d] - 5 * p1[d] + 4 * p2[d] - p3[d]) * t2 + (-p0[d] + 3 * p1[d] - 3 * p2[d] + p3[d]) * t3)));
      }
    }
    out.push(closed ? pts[0] : pts[n - 1]);
    return out;
  }

  /** The first `frac` of a polyline by length: { pts, prev, last } (prev/last give the end direction). */
  function trim(pts, frac) {
    let d = polyLen(pts) * clamp(frac);
    const out = [pts[0]];
    let prev = pts[0];
    for (let i = 1; i < pts.length; i++) {
      const l = Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
      prev = pts[i - 1];
      if (d >= l) {
        out.push(pts[i]);
        d -= l;
      }
      else {
        out.push([lerp(prev[0], pts[i][0], l ? d / l : 0), lerp(prev[1], pts[i][1], l ? d / l : 0)]);
        break;
      }
    }
    return { pts: out, prev: out.length > 1 ? out[out.length - 2] : pts[0], last: out[out.length - 1] };
  }

  const tracePts = (ctx, pts) => {
    ctx.beginPath();
    pts.forEach((q, i) => (i ? ctx.lineTo(q[0], q[1]) : ctx.moveTo(q[0], q[1])));
  };

  // Sound flavor: clean and quiet. Soft sine taps, a short airy sweep, a bell-like ding.
  const sound = {
    voices: {
      pop: { wave: 'sine', f0: 880, f1: 1175, glide: 0.03, decay: 0.07, dur: 0.1, noise: 0, filter: null },
      tick: { wave: 'sine', f0: 1976, f1: 1760, glide: 0.01, decay: 0.025, dur: 0.04, noise: 0.03, filter: { type: 'hp', f: 1200, q: 0.7 } },
      blip: { wave: 'sine', f0: 1175, decay: 0.08, dur: 0.11 },
      sparkle: { wave: 'sine', f0: 1568, decay: 0.07, dur: 0.09, repeat: { n: 3, gap: 0.05, step: 3, fade: 0.7 } },
      whoosh: { wave: null, noise: 1, attack: 0.14, decay: 0.22, dur: 0.4, filter: { type: 'bp', f: [600, 3500], q: 1.2 } },
      ding: { wave: 'sine', f0: 1318.5, decay: 0.35, dur: 0.42, fm: { ratio: 3, depth: 0.6 } },
    },
    space: { delay: 0.09, feedback: 0.15, wet: 0.1 },
  };

  return {
    name: 'studio',
    description: 'Light, sober product-demo look: near-white field, slate ink, indigo accent, flat shapes with a soft shadow, no overlay. Pick it for real screen recordings (release demos, walkthroughs of an app).',
    palette,
    sound,
    stacks,
    weights,
    faces: [
      { family: 'Inter', file: 'vendor:fonts/inter.woff2', weight: '400 700' },
      { family: 'JetBrains Mono', file: 'vendor:fonts/jetbrains-mono.woff2', weight: '400 700' },
    ],
    defaults: { nodePx: 34, labelPx: 34, codePx: 28, minPx: 18, lw: 2.5, pad: 18, radius: RADIUS, fillAlpha: 1 },
    export: { bitrate: 10e6 },
    color,
    font,

    /** Near-white field with a very faint grid that drifts a few pixels per second. */
    background(api) {
      const { ctx, W, H, t } = api;
      const o = (t * 3) % 80;
      ctx.save();
      ctx.globalAlpha = 1;
      ctx.fillStyle = palette.bg;
      ctx.fillRect(0, 0, W, H);
      ctx.strokeStyle = 'rgba(30,41,59,0.035)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      for (let x = -o; x < W; x += 80) {
        ctx.moveTo(x + 0.5, 0);
        ctx.lineTo(x + 0.5, H);
      }
      for (let y = -o; y < H; y += 80) {
        ctx.moveTo(0, y + 0.5);
        ctx.lineTo(W, y + 0.5);
      }
      ctx.stroke();
      ctx.restore();
    },

    /** Flat dot. o: color, alpha. */
    dot(api, x, y, r, o = {}) {
      const { color: c = 'accent', alpha = 1 } = o;
      if (alpha <= 0 || r <= 0) { return; }
      const { ctx } = api;
      ctx.save();
      api.alpha(alpha);
      ctx.fillStyle = color(c);
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    },

    /** Flat filled rect without outline (bars, tints). o: color, alpha, radius. */
    fill(api, rect, o = {}) {
      const { color: c = 'accent', alpha = 1, radius = 4 } = o;
      if (alpha <= 0 || rect.w <= 0 || rect.h <= 0) { return; }
      const { ctx } = api;
      ctx.save();
      api.alpha(alpha);
      ctx.fillStyle = color(c);
      ctx.beginPath();
      ctx.roundRect(rect.x, rect.y, rect.w, rect.h, Math.max(0, Math.min(radius, rect.w / 2, rect.h / 2)));
      ctx.fill();
      ctx.restore();
    },

    /**
     * Closed shape: a flat fill with a soft shadow and a thin outline. o: kind (round|rect|ellipse|pill), p draw-on
     * 0..1, stroke (token | null), fill (token | null), fillAlpha, lw, r (corner radius), dash, dashOffset, alpha.
     * `glow` is ignored: this look has none.
     */
    shape(api, rect, o = {}) {
      const { kind = 'round', p = 1, stroke = 'accent', fill = 'panel', fillAlpha = 1, lw = 2.5, dash = null, dashOffset = 0, alpha = 1, r } = o;
      if (p <= 0 || alpha <= 0 || rect.w <= 0 || rect.h <= 0) { return; }
      const { ctx } = api;
      ctx.save();
      if (fill) {
        api.alpha(alpha * p * fillAlpha);
        ctx.fillStyle = color(fill);
        if (fillAlpha >= 0.99) { softShadow(ctx, rect); }
        pathFor(ctx, kind, rect, r);
        ctx.fill();
        ctx.shadowColor = 'transparent';
        ctx.shadowBlur = 0;
        ctx.shadowOffsetY = 0;
      }
      if (stroke) {
        api.alpha(alpha);
        ctx.strokeStyle = color(stroke);
        ctx.lineWidth = lw;
        pathFor(ctx, kind, rect, r);
        if (dash) {
          ctx.setLineDash(dash);
          ctx.lineDashOffset = dashOffset;
        }
        else if (p < 1) { ctx.setLineDash([perimeter(kind, rect) * p, 1e5]); }
        ctx.stroke();
      }
      ctx.restore();
    },

    /** Polyline drawn on to progress p, optional arrow head. o: color, lw, head, dash, dashOffset, alpha, smooth. */
    line(api, pts, o = {}) {
      const { p = 1, color: c = 'accent', lw = 3, head = false, dash = null, dashOffset = 0, alpha = 1, smooth = false } = o;
      if (p <= 0 || alpha <= 0 || pts.length < 2) { return; }
      const { ctx } = api;
      const col = color(c);
      const src = smooth ? smoothPts(pts, false) : pts;
      const cut = trim(src, p);
      ctx.save();
      api.alpha(alpha);
      ctx.strokeStyle = col;
      ctx.fillStyle = col;
      ctx.lineWidth = lw;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      if (dash) {
        ctx.setLineDash(dash);
        ctx.lineDashOffset = dashOffset;
      }
      tracePts(ctx, cut.pts);
      ctx.stroke();
      if (head && p >= 0.97) {
        const hs = 10 + lw * 3;
        const a = Math.atan2(cut.last[1] - cut.prev[1], cut.last[0] - cut.prev[0]);
        ctx.setLineDash([]);
        ctx.beginPath();
        ctx.moveTo(cut.last[0], cut.last[1]);
        ctx.lineTo(cut.last[0] - hs * Math.cos(a - 0.4), cut.last[1] - hs * Math.sin(a - 0.4));
        ctx.lineTo(cut.last[0] - hs * Math.cos(a + 0.4), cut.last[1] - hs * Math.sin(a + 0.4));
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();
    },

    /** Free polygon or polyline. o: closed, p (draw-on), stroke (token | null), fill (token | null), fillAlpha, lw, alpha, smooth. */
    poly(api, pts, o = {}) {
      const { p = 1, stroke = 'ink', fill = null, fillAlpha = 0.18, lw = 2.5, alpha = 1, closed = true, smooth = false } = o;
      if (p <= 0 || alpha <= 0 || pts.length < 2) { return; }
      const { ctx } = api;
      const src = smooth ? smoothPts(pts, closed) : pts;
      ctx.save();
      if (fill && closed) {
        api.alpha(alpha * fillAlpha * p);
        ctx.fillStyle = color(fill);
        tracePts(ctx, src);
        ctx.closePath();
        ctx.fill();
      }
      if (stroke) {
        api.alpha(alpha);
        ctx.strokeStyle = color(stroke);
        ctx.lineWidth = lw;
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        tracePts(ctx, trim(closed ? [...src, src[0]] : src, p).pts);
        ctx.stroke();
      }
      ctx.restore();
    },

    /** Single line of text. o: px, role (body|display|mono), weight, color, align, alpha. */
    text(api, str, x, y, o = {}) {
      const { px = 34, role = 'body', weight, color: c = 'ink', align = 'left', alpha = 1 } = o;
      if (alpha <= 0 || !str) { return; }
      const { ctx } = api;
      ctx.save();
      api.alpha(alpha);
      ctx.font = font(role, px, weight);
      ctx.fillStyle = color(c);
      ctx.textAlign = align;
      ctx.textBaseline = 'middle';
      ctx.fillText(str, x, y);
      ctx.restore();
    },

    /** Translucent marker block behind text or code. o: p, color, alpha. */
    highlight(api, rect, o = {}) {
      const { p = 1, color: c = 'warn', alpha = 1 } = o;
      if (p <= 0 || alpha <= 0) { return; }
      const { ctx } = api;
      ctx.save();
      api.alpha(0.2 * p * alpha);
      ctx.fillStyle = color(c);
      pathFor(ctx, 'round', rect, RADIUS);
      ctx.fill();
      ctx.restore();
      api.style.shape(api, rect, { kind: 'round', p, stroke: c, fill: null, lw: 2, alpha });
    },

    transitions: {
      /** A soft indigo band crossing the frame left to right. */
      sweep(api, p) {
        const { ctx, W, H } = api;
        const x = lerp(-300, W + 300, p * p * (3 - 2 * p));
        const g = ctx.createLinearGradient(x - 200, 0, x + 200, 0);
        g.addColorStop(0, 'rgba(79,70,229,0)');
        g.addColorStop(0.5, 'rgba(79,70,229,0.16)');
        g.addColorStop(1, 'rgba(79,70,229,0)');
        ctx.fillStyle = g;
        ctx.fillRect(x - 200, 0, 400, H);
      },
      /** A white wash, strongest mid-way. */
      glitch(api, p) {
        const { ctx, W, H } = api;
        ctx.fillStyle = '#ffffff';
        ctx.globalAlpha = 0.5 * Math.sin(Math.PI * clamp(p));
        ctx.fillRect(0, 0, W, H);
      },
      /** An indigo wash, strongest mid-way. */
      flash(api, p) {
        const { ctx, W, H } = api;
        ctx.fillStyle = palette.accent;
        ctx.globalAlpha = 0.14 * Math.sin(Math.PI * clamp(p)) ** 2;
        ctx.fillRect(0, 0, W, H);
      },
      /** A thin ring growing from the origin (the edge of an iris). */
      ring(api, p, _spec, origin) {
        if (p >= 1) { return; }
        const { ctx, W, H } = api;
        ctx.strokeStyle = palette.accent;
        ctx.lineWidth = 4;
        ctx.globalAlpha = 1 - p;
        ctx.beginPath();
        ctx.arc(origin[0], origin[1], Math.hypot(W, H) * (p * p * (3 - 2 * p)), 0, Math.PI * 2);
        ctx.stroke();
      },
      /** The edge of a wipe. */
      edge(api, p) {
        const { ctx, W, H } = api;
        ctx.fillStyle = palette.accent;
        ctx.globalAlpha = 1 - Math.abs(p - 0.5) * 0.6;
        ctx.fillRect(W * (p * p * (3 - 2 * p)) - 1.5, 0, 3, H);
      },
    },
  };
};
