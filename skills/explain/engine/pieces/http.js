import { box, clipTo, fillRect, line, piece, resolveRect, textW } from '../kit.js';
// `http`: one or two HTTP exchanges (method, path, headers, body; status, headers, body), revealed line by line in
// automatically laid out cards, with the origin badge of ./origin.js always on top.
// s.http({ method: 'POST', path: '/v1/orders', request: { headers: { 'content-type': 'application/json' }, body: { sku: 'MUG-01' } },
//   response: { status: 201, reason: 'Created', body: { id: 'ord_10' } }, highlights: [{ target: 'response.body.id', at: 5 }] })
// Nothing is filled in for the author: no reason phrase, no header, and no line is ever cut to make it fit.
import { clamp, ease, hash, prog } from '../math.js';
import { badgeHeight, langOf, originBadge, pinOrigin } from './origin.js';
import { drawRuns, tokenize } from './screens.js';

const WORDS = { en: { request: 'request', response: 'response' }, es: { request: 'solicitud', response: 'respuesta' } };
const statusColor = n => (n >= 500 ? 'bad' : n >= 400 ? 'warn' : n >= 300 ? 'accent2' : n >= 200 ? 'good' : 'dim');

function headerRows(headers, what) {
  if (headers === undefined || headers === null) { return []; }
  const pairs = Array.isArray(headers)
    ? headers.map((h) => {
        const cut = String(h).indexOf(':');
        if (cut < 1) { throw new Error(`${what}: a header in a list is written "Name: value" (got "${h}")`); }
        return [String(h).slice(0, cut).trim(), String(h).slice(cut + 1).trim()];
      })
    : Object.entries(headers).map(([k, v]) => [k, String(v)]);
  return pairs.map(([name, value]) => ({ type: 'header', name, value }));
}

/** A string (split at newlines) or a list of strings is shown as written; anything else is printed as indented JSON. */
function printed(body, what) {
  let json;
  try {
    json = JSON.stringify(body, null, 2);
  }
  catch (error) {
    throw new Error(`${what}: body cannot be printed as JSON (${error.message})`);
  }
  if (json === undefined) { throw new Error(`${what}: body cannot be printed as JSON (got a ${typeof body}); pass a string, a list of strings or plain data`); }
  return json;
}

function bodyRows(body, what) {
  if (body === undefined || body === null || body === '') { return []; }
  const lines = typeof body === 'string'
    ? body.replace(/\n$/, '').split('\n')
    : Array.isArray(body) && body.every(l => typeof l === 'string') ? body : printed(body, what).split('\n');
  return lines.map((l, i) => ({ type: 'body', n: i + 1, text: l.replace(/\t/g, '  ') }));
}

function normalize(o, id) {
  const single = ['method', 'path', 'request', 'response'].some(k => o[k] !== undefined);
  if (o.exchanges && single) { throw new Error(`http "${id}": pass exchanges or method, path, request and response, not both`); }
  const list = o.exchanges ?? [{ method: o.method, path: o.path, request: o.request, response: o.response, title: o.title }];
  if (list.length < 1 || list.length > 2) { throw new Error(`http "${id}": a scene shows one or two exchanges (got ${list.length}); split the rest into another scene`); }
  return list.map((x, i) => {
    const what = `http "${id}" exchange ${i}`;
    if (!x.method || !x.path) { throw new Error(`${what}: method and path are required`); }
    const status = x.response?.status;
    if (!Number.isInteger(status) || status < 100 || status > 599) { throw new Error(`${what}: response.status must be a number from 100 to 599 (got ${JSON.stringify(status)})`); }
    const side = (name, part, head) => {
      const headers = headerRows(part?.headers, `${what} ${name}`);
      const body = bodyRows(part?.body, `${what} ${name}`);
      return { name, x: i, at: part?.at, ...head, rows: [...headers, ...(headers.length && body.length ? [{ type: 'gap' }] : []), ...body] };
    };
    return {
      request: side('request', x.request, { pill: String(x.method).toUpperCase(), main: String(x.path), mono: true, color: 'accent', title: x.title }),
      response: side('response', x.response, { pill: String(status), main: String(x.response.reason ?? ''), mono: false, color: statusColor(status) }),
    };
  });
}

/** Sizes of one card at text size `px`: what its head and its widest row need, and its natural height. */
function cardSize(s, card, px) {
  const pad = px * 0.8;
  const labelPx = Math.max(s.style.defaults.minPx, Math.round(px * 0.72));
  const cw = textW(s, 'M', px, 'mono');
  const pillW = textW(s, card.pill, px, 'mono', 700) + px * 0.9;
  const mainW = card.main ? textW(s, card.main, px, card.mono ? 'mono' : 'body', 600) : 0;
  const labelW = textW(s, card.label, labelPx, 'body', 600);
  const headW = pillW + (mainW ? px * 0.6 + mainW : 0) + px * 1.2 + labelW;
  const rowW = Math.max(0, ...card.rows.map(r => (r.type === 'header' ? (r.name.length + 2 + r.value.length) * cw : r.type === 'body' ? r.text.length * cw : 0)));
  const headH = px * 2.3;
  const rowH = px * 1.45;
  const rowsH = card.rows.reduce((n, r) => n + (r.type === 'gap' ? rowH * 0.5 : rowH), 0);
  return { px, pad, labelPx, cw, pillW, mainW, labelW, headH, rowH, w: Math.ceil(Math.max(headW, rowW, px * 12) + pad * 2), h: Math.ceil(headH + (card.rows.length ? rowsH + pad : 0)) };
}

const GAP = { side: 72, over: 22, pair: 34 };
const sum = list => list.reduce((n, v) => n + v, 0);

/**
 * The arrangements of one or two exchanges as a grid of cards: `cols` and `rows` hold card indexes, and every column and
 * row is as big as its biggest card. One exchange: request beside its response, or above it. Two: one row per exchange,
 * or one column per exchange.
 */
function arrangements(n) {
  return n === 1
    ? [{ name: 'sides', grid: [[0, 1]], gx: GAP.side, gy: 0 }, { name: 'stacked', grid: [[0], [1]], gx: 0, gy: GAP.over }]
    : [{ name: 'rows', grid: [[0, 1], [2, 3]], gx: GAP.side, gy: GAP.pair }, { name: 'columns', grid: [[0, 2], [1, 3]], gx: GAP.side * 0.7, gy: GAP.over }];
}

function measureGrid(s, cards, arr, px) {
  const sizes = cards.map(c => cardSize(s, c, px));
  const colW = arr.grid[0].map((_, c) => Math.max(...arr.grid.map(row => sizes[row[c]].w)));
  const rowH = arr.grid.map(row => Math.max(...row.map(i => sizes[i].h)));
  return { sizes, colW, rowH, w: sum(colW) + arr.gx * (colW.length - 1), h: sum(rowH) + arr.gy * (rowH.length - 1) };
}

/**
 * Pick the arrangement that allows the biggest text and place its cards inside `area`.
 * Returns { name, px, fits, cards: [{ rect, size }] }. Exported for tests.
 */
export function httpLayout(s, cards, area, { maxPx, minPx }) {
  const tries = arrangements(cards.length / 2).map((arr) => {
    let px = Math.max(minPx, maxPx);
    let m = measureGrid(s, cards, arr, px);
    while (px > minPx && (m.w > area.w || m.h > area.h)) {
      px -= 1;
      m = measureGrid(s, cards, arr, px);
    }
    const excess = Math.max(m.w / area.w, m.h / area.h);
    return { arr, px, m, fits: excess <= 1, excess };
  });
  const best = tries.reduce((a, b) => (b.fits !== a.fits ? (b.fits ? b : a) : a.fits ? (b.px > a.px ? b : a) : (b.excess < a.excess ? b : a)));
  const { arr, m } = best;
  // Spare room is shared in proportion, so a short exchange still fills a good part of the frame without ballooning.
  const w = clamp(m.w * 1.3, Math.min(area.w, area.w * 0.78), area.w);
  const h = clamp(m.h * 1.2, Math.min(area.h, 380), area.h);
  // Cards that do not fit even at the smallest size are squeezed into the area, and their rows report the overflow.
  const grow = (list, gaps, total) => list.map(v => (v * Math.max(0, total - gaps)) / (best.fits ? Math.min(sum(list), total - gaps) : sum(list)));
  const colW = grow(m.colW, arr.gx * (m.colW.length - 1), w);
  const rowH = grow(m.rowH, arr.gy * (m.rowH.length - 1), h);
  const width = sum(colW) + arr.gx * (colW.length - 1);
  const height = sum(rowH) + arr.gy * (rowH.length - 1);
  const x0 = area.x + Math.max(0, (area.w - width) / 2);
  const y0 = area.y + Math.max(0, (area.h - height) / 2);
  const out = [];
  arr.grid.forEach((row, r) => row.forEach((i, c) => {
    out[i] = {
      size: m.sizes[i],
      rect: { x: x0 + sum(colW.slice(0, c)) + arr.gx * c, y: y0 + sum(rowH.slice(0, r)) + arr.gy * r, w: colW[c], h: rowH[r] },
    };
  }));
  return { name: arr.name, px: best.px, fits: best.fits, cards: out, block: { x: x0, y: y0, w: width, h: height } };
}

/** Positions and QA boxes of everything one card writes. */
function placeCard(s, card, { rect, size }) {
  const { px, pad, labelPx, cw, pillW, mainW, labelW, headH, rowH } = size;
  const right = rect.x + rect.w - pad * 0.5;
  const bottom = rect.y + rect.h;
  const text = (str, x, y, p, w) => ({ text: str, px: p, rect: { x, y: y - p * 0.6, w, h: p * 1.2 }, overflow: x + w > right + 1 || y + p * 0.6 > bottom + 1 });
  const cy = rect.y + headH / 2;
  const pill = { x: rect.x + pad, y: cy - px * 0.8, w: pillW, h: px * 1.6 };
  const mainX = pill.x + pillW + px * 0.6;
  const head = [text(card.pill, pill.x + px * 0.45, cy, px, pillW - px * 0.9)];
  if (card.main) { head.push(text(card.main, mainX, cy, px, mainW)); }
  const label = text(card.label, rect.x + rect.w - pad - labelW, cy, labelPx, labelW);
  label.overflow = label.rect.x < (card.main ? mainX + mainW : pill.x + pillW) + px * 0.3;
  let y = rect.y + headH + pad * 0.2;
  const rows = [];
  for (const r of card.rows) {
    if (r.type === 'gap') {
      y += rowH * 0.5;
      continue;
    }
    const mid = y + rowH / 2;
    const x = rect.x + pad;
    const row = { ...r, y: mid, x, band: { x: rect.x + pad * 0.4, y: y + 1, w: rect.w - pad * 0.8, h: rowH - 2 } };
    if (r.type === 'header') {
      row.valueX = x + (r.name.length + 2) * cw;
      row.texts = [text(`${r.name}:`, x, mid, px, (r.name.length + 1) * cw), ...(r.value ? [text(r.value, row.valueX, mid, px, r.value.length * cw)] : [])];
    }
    else {
      row.runs = tokenize(r.text);
      row.texts = r.text.trim() ? [text(r.text, x, mid, px, r.text.length * cw)] : [];
    }
    rows.push(row);
    y += rowH;
  }
  return { ...card, rect, size, cy, pillRect: pill, mainX, head, labelText: label, rows };
}

const union = rows => ({ x: rows[0].band.x, y: rows[0].band.y, w: rows[0].band.w, h: rows.at(-1).band.y + rows.at(-1).band.h - rows[0].band.y });
const keyRe = key => new RegExp(`^\\s*"?${key.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}"?\\s*[:=]`, 'i');

/** The body rows of a key: its line, and when that line opens an object or a list, everything up to its closing line. */
function keyRows(body, key) {
  const i = body.findIndex(r => keyRe(key).test(r.text));
  if (i < 0) { return []; }
  if (!/[{[]\s*$/.test(body[i].text)) { return [body[i]]; }
  const indent = body[i].text.length - body[i].text.trimStart().length;
  const j = body.findIndex((r, k) => k > i && r.text.length - r.text.trimStart().length === indent && /^\s*[}\]]/.test(r.text));
  return body.slice(i, j < 0 ? i + 1 : j + 1);
}

/** The rect a highlight target names inside the cards of one exchange, or null. */
function targetRect(request, response, target) {
  const [first, ...rest] = String(target).split('.');
  if (first === 'method') { return { card: request, rect: request.pillRect }; }
  if (first === 'status') { return { card: response, rect: response.pillRect }; }
  if (first === 'path') { return { card: request, rect: { x: request.mainX - 8, y: request.pillRect.y, w: request.size.mainW + 16, h: request.pillRect.h } }; }
  const card = first === 'request' ? request : first === 'response' ? response : null;
  if (!card || !rest.length) { return null; }
  const body = card.rows.filter(r => r.type === 'body');
  if (rest[0] === 'body') {
    const key = rest.slice(1).join('.');
    const rows = !key ? body : /^\d+$/.test(key) ? body.filter(r => r.n === Number(key)) : keyRows(body, key);
    return rows.length ? { card, rect: union(rows) } : null;
  }
  const name = rest.join('.').toLowerCase();
  const row = card.rows.find(r => r.type === 'header' && r.name.toLowerCase() === name);
  return row ? { card, rect: row.band } : null;
}

/**
 * opts: id, area | rect | in, method, path, request { headers, body, at }, response { status, reason, headers, body, at },
 * or exchanges [{ title, method, path, request, response }] (two at most), source, lang, at (0), lineStep (0.09),
 * wait (0.6, request to response), pause (0.9, between exchanges), px, until,
 * highlights [{ target, exchange (0), at, until, color }]. Exposes `end`, `marks` { request, response, request2,
 * response2 } (when each side finished), `layout`, `px`.
 */
export function http(s, o) {
  const id = o.id ?? s.uid('http');
  const area = o.area ?? (o.rect || o.in || Number.isFinite(o.x) ? resolveRect(s, o, 'http') : s.area);
  const at = o.at ?? 0;
  const words = WORDS[langOf(s, o)];
  const exchanges = normalize(o, id);
  const cards = exchanges.flatMap(x => [x.request, x.response]).map(c => ({ ...c, label: c.title ? `${c.title} · ${words[c.name]}` : words[c.name] }));
  const d = s.style.defaults;

  const badgePx = Math.max(d.minPx, Math.round(d.codePx * 0.8));
  const strip = badgeHeight(badgePx) + 16;
  const room = { x: area.x, y: area.y + strip, w: area.w, h: area.h - strip };
  const L = httpLayout(s, cards, room, { maxPx: Math.round(o.px ?? d.codePx * 1.2), minPx: d.minPx });
  // The badge sits on top of the cards, and the two are centered in the area together.
  const lift = (L.block.y - room.y) / 2;
  const placed = cards.map((c, i) => {
    const slot = L.cards[i];
    return placeCard(s, c, { size: slot.size, rect: { ...slot.rect, y: slot.rect.y - lift } });
  });
  const top = L.block.y - lift - strip;
  const rect = { x: L.block.x, y: top, w: L.block.w, h: L.block.h + strip };
  const badge = originBadge(s, o, { what: `http "${id}"`, right: rect.x + rect.w, cy: top + badgeHeight(badgePx) / 2, maxW: rect.w, px: badgePx });
  if (!s.reg.has(id)) { s.reg.add(id, rect); }

  // Timeline: each side draws its card, then its lines; the response waits for the request, exchange two for exchange one.
  const lineStep = o.lineStep ?? 0.09;
  const marks = {};
  let cursor = at + 0.3;
  placed.forEach((c, i) => {
    const second = c.x === 1 ? '2' : '';
    if (i) { cursor += c.name === 'response' ? o.wait ?? 0.6 : o.pause ?? 0.9; }
    c.at = c.at ?? cursor;
    c.rows.forEach((r, k) => { r.at = c.at + 0.35 + k * lineStep; });
    c.done = c.rows.length ? c.rows.at(-1).at + 0.3 : c.at + 0.55;
    cursor = c.done;
    marks[`${c.name}${second}`] = c.done;
    c.id = `${id}.${c.name}${second}`;
    s.reg.add(c.id, c.rect);
    s.reg.add(`${id}.${c.name === 'request' ? 'path' : 'status'}${second}`, c.name === 'request' ? targetRect(c, c, 'path').rect : c.pillRect);
    for (const r of c.rows) {
      const keys = r.type === 'header' ? [r.name.toLowerCase()] : [`body.${r.n}`, ...(/^\s*"([\w-]+)"\s*:/.exec(r.text)?.slice(1).map(k => `body.${k}`) ?? [])];
      for (const k of keys) { if (!s.reg.has(`${c.id}.${k}`)) { s.reg.add(`${c.id}.${k}`, r.band); } }
    }
  });

  const highlights = (o.highlights ?? []).map((h, i) => {
    const x = h.exchange ?? 0;
    const pair = [placed[x * 2], placed[x * 2 + 1]];
    const hit = pair[0] ? targetRect(pair[0], pair[1], h.target) : null;
    if (!hit) { throw new Error(`http "${id}" highlight ${i}: unknown target "${h.target}" in exchange ${x} (use method, path, status, request.<header>, response.<header>, request.body.<key or line> or response.body.<key or line>)`); }
    return { ...h, ...hit, at: h.at ?? hit.card.done + 0.3, color: h.color ?? 'warn' };
  });
  const end = Math.max(...placed.map(c => c.done), ...highlights.map(h => h.at + 0.4));

  const vis = t => (t < at ? 0 : o.until === undefined ? 1 : 1 - prog(t, o.until, 0.35));
  const frame = (c, t) => ease.out(prog(t, c.at, 0.5));
  pinOrigin(s, id, badge, vis);

  return piece(s, { ...o, id }, {
    kind: 'http',
    rect,
    vis,
    texts: [badge.text, ...placed.flatMap(c => [c.pill, c.main, c.label, ...c.rows.flatMap(r => r.texts.map(x => x.text))])],
    end,
    marks,
    cues: placed.filter(c => c.name === 'response').map(c => ({ t: c.at, kind: 'pop', gain: 0.6 })),
    extra: { layout: L.name, px: L.px },
    qa(_api, t) {
      const texts = t >= at ? [badge.entry] : [];
      for (const c of placed) {
        if (frame(c, t) <= 0.6) { continue; }
        texts.push(...c.head, c.labelText);
        for (const r of c.rows) { if (prog(t, r.at, 0.25) > 0.1) { texts.push(...r.texts); } }
      }
      return { rect, alpha: vis(t), container: true, host: o.in, texts };
    },
    draw(api, t) {
      badge.draw(api, ease.out(prog(t, at, 0.3)));
      for (const c of placed) {
        const p = frame(c, t);
        if (p <= 0) { continue; }
        box(api, c.rect, { p, stroke: c.color, fill: 'panel', seed: hash(c.id) });
        const a = clamp((p - 0.4) / 0.6);
        if (a <= 0) { continue; }
        const { px, labelPx, headH, pad } = c.size;
        clipTo(api, { x: c.rect.x + 2, y: c.rect.y + 2, w: c.rect.w - 4, h: c.rect.h - 4 }, () => {
          for (const h of highlights) {
            if (h.card !== c || t < h.at) { continue; }
            const fade = 1 - (h.until === undefined ? 0 : prog(t, h.until, 0.3));
            if (fade > 0) { api.style.highlight(api, h.rect, { p: prog(t, h.at, 0.4), color: h.color, alpha: a * fade, seed: hash(`${c.id}${h.target}`) }); }
          }
          fillRect(api, c.pillRect, c.color, 0.2 * a, c.pillRect.h / 2);
          api.style.shape(api, c.pillRect, { kind: 'pill', p: 1, stroke: c.color, fill: null, lw: 2.5, alpha: a, still: true, seed: hash(c.id) + 1 });
          api.style.text(api, c.pill, c.pillRect.x + c.pillRect.w / 2, c.cy, { px, role: 'mono', weight: 700, color: 'ink', align: 'center', alpha: a });
          if (c.main) { api.style.text(api, c.main, c.mainX, c.cy, { px, role: c.mono ? 'mono' : 'body', weight: 600, color: 'ink', alpha: a }); }
          api.style.text(api, c.label, c.labelText.rect.x, c.cy, { px: labelPx, weight: 600, color: 'dim', alpha: a });
          if (c.rows.length) { line(api, [[c.rect.x + pad * 0.5, c.rect.y + headH - 2], [c.rect.x + c.rect.w - pad * 0.5, c.rect.y + headH - 2]], { color: 'dim', lw: 1.5, glow: 0, alpha: a * 0.6 }); }
          for (const r of c.rows) {
            const k = ease.out(prog(t, r.at, 0.25));
            if (k <= 0) { continue; }
            const dx = (1 - k) * 18;
            if (r.type === 'header') {
              api.style.text(api, `${r.name}:`, r.x + dx, r.y, { px, role: 'mono', color: 'dim', alpha: a * k });
              if (r.value) { api.style.text(api, r.value, r.valueX + dx, r.y, { px, role: 'mono', color: 'ink', alpha: a * k }); }
            }
            else { drawRuns(api, r.runs, r.text.length, r.x + dx, r.y, px, c.size.cw, a * k); }
          }
        });
      }
      // Request to response: an arrow in the gap when they sit side by side.
      if (L.name === 'sides' || L.name === 'rows') {
        for (let i = 0; i < placed.length; i += 2) {
          const [q, r] = [placed[i], placed[i + 1]];
          const y = q.rect.y + q.size.headH / 2;
          line(api, [[q.rect.x + q.rect.w + 12, y], [r.rect.x - 12, y]], { p: ease.inOut(prog(t, r.at - 0.35, 0.35)), color: r.color, lw: 3.5, head: true });
        }
      }
    },
  });
}

export const pieces = { http };
