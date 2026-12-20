// The quiz of a motion graphic: pure state and markup, no DOM, so a test can run it.
// A question is authored in a fixed order; every attempt draws it in a fresh random order (crypto), so the right
// answer never sits where the author, or the model that wrote the page, tends to put it.

/** A uniform integer in [0, n) from crypto.getRandomValues, by rejection sampling (no modulo bias). */
export function randomInt(n) {
  if (n <= 1) { return 0; }
  const limit = Math.floor(0x100000000 / n) * n;
  const buf = new Uint32Array(1);
  let x;
  do { globalThis.crypto.getRandomValues(buf); x = buf[0]; } while (x >= limit);
  return x % n;
}

/** Fisher-Yates over a copy. `rand(n)` returns an integer in [0, n); tests inject one. */
export function shuffle(items, rand = randomInt) {
  const out = [...items];
  for (let i = out.length - 1; i > 0; i--) {
    const j = rand(i + 1);
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

const range = n => Array.from({ length: n }, (_, i) => i);

/** A shuffle that is never the identity (an ordering question must not start solved). */
function scrambled(n, rand) {
  const ids = range(n);
  if (n < 2) { return ids; }
  for (let tries = 0; tries < 12; tries++) {
    const s = shuffle(ids, rand);
    if (s.some((v, i) => v !== i)) { return s; }
  }
  return [...ids.slice(1), ids[0]];
}

export const asList = quiz => (quiz ? [].concat(quiz) : []);
export const kindOf = q => (q.kind === 'scenario' ? 'choice' : q.kind ?? 'choice');

/** The labels a `fill` question offers: the answers plus the distractors, in authored order. */
export const bankOf = q => [...Object.values(q.slots ?? {}), ...(q.distractors ?? [])];

/** Fresh runtime state for one attempt of one question. */
export function prepare(q, rand = randomInt) {
  const kind = kindOf(q);
  if (kind === 'choice') { return { kind, order: shuffle(range(q.options.length), rand), picked: -1, done: false, ok: false }; }
  if (kind === 'order') { return { kind, order: scrambled(q.items.length, rand), done: false, ok: false, marks: [] }; }
  if (kind === 'point') { return { kind, picked: null, done: false, ok: false }; }
  if (kind === 'fill') { return { kind, bank: shuffle(bankOf(q), rand), fills: {}, sel: null, done: false, ok: false, marks: {} }; }
  throw new Error(`unknown quiz kind "${q.kind}"`);
}

export function pickChoice(q, m, shown) {
  if (m.done) { return m; }
  const i = m.order[shown];
  m.picked = i;
  m.done = true;
  m.ok = Boolean(q.options[i]?.ok);
  return m;
}

export function moveItem(m, from, to) {
  if (m.done || to < 0 || to >= m.order.length || from === to) { return m; }
  const [x] = m.order.splice(from, 1);
  m.order.splice(to, 0, x);
  return m;
}

export function gradeOrder(q, m) {
  m.marks = m.order.map((id, pos) => id === pos);
  m.ok = m.marks.every(Boolean);
  m.done = true;
  return m;
}

export function pickHit(q, m, id) {
  if (m.done) { return m; }
  m.picked = id;
  m.done = true;
  m.ok = Boolean(q.hits?.[id]?.ok);
  return m;
}

/** Puts `label` into the selected slot, else the first empty one. Returns the slot id or null. */
export function fillSlot(q, m, label) {
  if (m.done) { return null; }
  const ids = Object.keys(q.slots);
  const target = (m.sel && !m.fills[m.sel] ? m.sel : null) ?? ids.find(id => !m.fills[id]);
  if (!target) { return null; }
  m.fills[target] = label;
  m.sel = ids.find(id => !m.fills[id]) ?? null;
  return target;
}

/** A click on a slot: a filled one empties (and is selected), an empty one is selected. */
export function toggleSlot(q, m, id) {
  if (m.done) { return m; }
  if (m.fills[id]) { delete m.fills[id]; }
  m.sel = id;
  return m;
}

export function gradeFill(q, m) {
  m.marks = Object.fromEntries(Object.entries(q.slots).map(([id, answer]) => [id, m.fills[id] === answer]));
  m.ok = Object.values(m.marks).every(Boolean);
  m.done = true;
  return m;
}

/** Labels of the bank not yet placed in a slot (a label may repeat; count occurrences). */
export function freeBank(m) {
  const placed = Object.values(m.fills);
  return m.bank.map((label, i) => ({ label, i })).filter(({ label }) => {
    const at = placed.indexOf(label);
    if (at >= 0) { placed.splice(at, 1); return false; }
    return true;
  });
}

const fill = (s, v) => s.replace(/\{(\w+)\}/g, (_, k) => v[k]);
const attr = s => String(s).replace(/&/g, '&amp;').replace(/"/g, '&quot;');

const KIND_KEY = { choice: 'quizKindChoice', scenario: 'quizKindScenario', order: 'quizKindOrder', point: 'quizKindPoint', fill: 'quizKindFill' };

function verdict(m, t) {
  return m.done ? `<div class="quiz-verdict" data-ok="${m.ok}" role="status"><i aria-hidden="true">${m.ok ? '✓' : '✗'}</i>${m.ok ? t.quizRight : t.quizWrong}</div>` : '';
}

function body(q, m, t) {
  const kind = m.kind;
  if (kind === 'choice') {
    const items = m.order.map((orig, shown) => {
      const o = q.options[orig];
      const state = m.done ? (o.ok ? 'ok' : (orig === m.picked ? 'no' : 'dim')) : '';
      const mine = m.done && orig === m.picked ? `<span class="quiz-mine">${t.quizYourPick}</span>` : '';
      const why = m.done ? `<p class="quiz-why" data-ok="${Boolean(o.ok)}"><i aria-hidden="true">${o.ok ? '✓' : '✗'}</i>${o.feedback}</p>` : '';
      return `<li><button type="button" class="quiz-opt" data-q-pick="${shown}" data-state="${state}"${m.done ? ' aria-disabled="true"' : ''}><b aria-hidden="true">${shown + 1}</b><span>${o.label}</span>${mine}</button>${why}</li>`;
    }).join('');
    return `<ol class="quiz-opts">${items}</ol>`;
  }
  if (kind === 'order') {
    const items = m.order.map((orig, pos) => {
      const it = q.items[orig];
      const state = m.done ? (m.marks[pos] ? 'ok' : 'no') : '';
      const label = typeof it === 'string' ? it : it.label;
      const buttons = m.done ? '' : `<span class="quiz-move"><button type="button" class="btn sm ghost" data-q-up="${pos}" aria-label="${t.quizUp}"${pos === 0 ? ' disabled' : ''}>↑</button><button type="button" class="btn sm ghost" data-q-down="${pos}" aria-label="${t.quizDown}"${pos === m.order.length - 1 ? ' disabled' : ''}>↓</button></span>`;
      return `<li class="quiz-item" data-q-item="${pos}" data-state="${state}"${m.done ? '' : ' draggable="true"'}><i class="quiz-grip" aria-hidden="true">⋮⋮</i><b>${pos + 1}</b><span>${label}</span>${buttons}</li>`;
    }).join('');
    const key = m.done
      ? `<div class="quiz-key"><p class="quiz-key-h">${t.quizCorrectOrder}</p><ol>${q.items.map(it => `<li>${typeof it === 'string' ? it : `${it.label}${it.feedback ? ` <small>${it.feedback}</small>` : ''}`}</li>`).join('')}</ol></div>`
      : `<button type="button" class="btn pri" data-q-check>${t.quizCheck}</button>`;
    return `<p class="quiz-hint">${t.quizOrderHint}</p><ol class="quiz-order">${items}</ol>${key}`;
  }
  if (kind === 'point') {
    const hits = Object.entries(q.hits ?? {});
    const why = m.done
      ? `<ul class="quiz-hits">${hits.map(([id, h]) => `<li data-ok="${Boolean(h.ok)}"${id === m.picked ? ' data-mine="true"' : ''}><i aria-hidden="true">${h.ok ? '✓' : '✗'}</i><span><b>${h.label ?? id}</b> ${h.feedback}</span></li>`).join('')}${m.picked === '' ? `<li data-ok="false" data-mine="true"><i aria-hidden="true">✗</i><span>${q.miss ?? t.quizMiss}</span></li>` : ''}</ul>`
      : `<p class="quiz-hint">${t.quizPointHint}</p>`;
    return why;
  }
  // fill
  const free = freeBank(m);
  const chips = m.done
    ? `<ul class="quiz-hits">${m.bank.map((label) => {
      const slot = Object.entries(q.slots).find(([, a]) => a === label);
      const why = q.feedback?.[label] ?? '';
      return `<li data-ok="${Boolean(slot)}"><i aria-hidden="true">${slot ? '✓' : '✗'}</i><span><b>${label}</b> ${why}</span></li>`;
    }).join('')}</ul>`
    : `<p class="quiz-hint">${t.quizFillHint}</p><div class="quiz-bank">${free.map(({ label, i }) => `<button type="button" class="btn quiz-chip" data-q-chip="${i}">${label}</button>`).join('')}</div>${free.length === m.bank.length - Object.keys(q.slots).length ? `<button type="button" class="btn pri" data-q-check>${t.quizCheck}</button>` : ''}`;
  return chips;
}

/** The card for one question in one state. `pos` is {n, total}; `last` says whether it is the final question. */
export function render(q, m, t, pos, last) {
  const kind = q.kind ?? 'choice';
  const situation = q.situation ? `<div class="quiz-situation">${q.situation}</div>` : '';
  const art = kindOf(q) === 'fill' ? '<div class="quiz-art"></div>' : '';
  const explain = m.done && q.explain ? `<p class="quiz-explain">${q.explain}</p>` : '';
  const actions = m.done
    ? `<div class="quiz-actions"><button type="button" class="btn pri" data-q-next>${last ? t.quizDone : t.quizNext} <kbd>↵</kbd></button>${m.ok ? '' : `<button type="button" class="btn" data-q-retry>${t.quizRetry}</button>`}</div>`
    : '';
  return `<div class="quiz-head"><span class="quiz-count">${fill(t.quizPos, { n: pos.n, total: pos.total })}</span><span class="quiz-kind">${t[KIND_KEY[kind]] ?? ''}</span></div>${situation}<p class="quiz-q" id="quiz-q">${q.prompt}</p>${art}${body(q, m, t)}${verdict(m, t)}${explain}${actions}`;
}

export const attrSafe = attr;
