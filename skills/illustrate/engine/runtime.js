// Browser runtime for an illustrate v2 page:
// scroll-first flow, full keyboard control, smart progressive reveal, rock-solid map,
// active check widget, and intentional motion graphics (draw, travel, count, semantic anims).

import * as Q from './quiz.js';

const MIN_TEXT_PX = 12;

function ease(kind, k) {
  const t = Math.max(0, Math.min(1, k));
  if (kind === 'linear') { return t; }
  if (kind === 'out') { return 1 - (1 - t) ** 3; }
  return t < 0.5 ? 4 * t * t * t : 1 - ((-2 * t + 2) ** 3) / 2;
}

/** Scopes internal SVG ids per screen so all screens can live in the DOM simultaneously. */
function scopeSvg(svg, idx) {
  const ids = [...svg.matchAll(/\sid="([^"]+)"/g)].map(m => m[1]);
  if (!ids.length) { return svg; }
  const prefix = `s${idx}__`;
  const map = new Map(ids.map(id => [id, `${prefix}${id}`]));
  let out = svg;
  for (const [oldId, newId] of map) {
    const esc = oldId.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    out = out
      .replace(new RegExp(`(\\sid=")${esc}(")`, 'g'), `$1${newId}$2`)
      .replace(new RegExp(`(\\sdata-travel=")${esc}(")`, 'g'), `$1${newId}$2`)
      .replace(new RegExp(`(url\\(#)${esc}(\\))`, 'g'), `$1${newId}$2`)
      .replace(new RegExp(`(\\s(?:xlink:)?href="#)${esc}(")`, 'g'), `$1${newId}$2`)
      .replace(/(\saria-(?:labelledby|describedby)=")([^"]*)(")/g, (_, a, list, b) => `${a}${list.split(' ').map(x => (x === oldId ? newId : x)).join(' ')}${b}`);
  }
  return out;
}

export function boot(page, t) {
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => [...el.querySelectorAll(s)];
  const fill = (s, v) => s.replace(/\{(\w+)\}/g, (_, k) => v[k]);
  const heading = el => $(':is(h1, h2)', el);
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const narrow = matchMedia('(max-width: 820px)');

  const views = page.screens.map((s, idx) => ({
    idx,
    spec: s,
    el: document.getElementById(`s-${s.id}`),
    state: structuredClone(s.state ?? {}),
    step: 0,
    seen: false,
    autoPlayed: false,
    autoTimers: [],
    rafs: [],
    checkPicked: -1,
    // The check options are shuffled once per page load: the answer's place never follows the author's habit.
    checkOrder: s.check ? (s.check.fixed ? s.check.options.map((_, i) => i) : Q.shuffle(s.check.options.map((_, i) => i))) : [],
    quiz: { open: false, qi: 0, model: null, firstTry: [], finished: false },
  }));

  const trail = $('.trail');
  const countEl = $('.count');
  const back = $('#back');
  const next = $('#next');
  const dotsEl = $('.dots');
  const panel = $('#panel');
  const map = $('#map');
  const keysDialog = $('#keys');
  let cur = 0;
  let scrollLock = false;
  let scrollUnlockTimer = null;
  let opener = null;
  // The stage: the staged graphic (null when closed), the element to refocus on close, and the graphics Shift+arrows walk.
  const stageViews = views.filter(v => v.spec.stage);
  let staged = null;
  let stageOpener = null;
  const rootEl = document.documentElement;

  const maxStep = v => v.spec.steps ?? 0;

  function clearAuto(v) {
    v.autoTimers.forEach(clearTimeout);
    v.autoTimers = [];
  }

  function clearRafs(v) {
    v.rafs.forEach(cancelAnimationFrame);
    v.rafs = [];
  }

  function updateChrome() {
    const v = views[cur];
    if (!v) { return; }
    const m = maxStep(v);
    if (countEl) { countEl.textContent = fill(t.position, { n: cur + 1, total: views.length }); }
    if (dotsEl) {
      dotsEl.innerHTML = m ? Array.from({ length: m + 1 }, (_, k) => `<i class="${k <= v.step ? 'on' : ''}"></i>`).join('') : '';
    }
    if (back) { back.disabled = cur === 0 && v.step === 0; }
    if (next) {
      next.disabled = cur === views.length - 1 && v.step >= m;
      next.textContent = v.step < m ? `${t.reveal} →` : `${t.next} →`;
      next.setAttribute('aria-description', m ? fill(t.steps, { n: v.step + 1, total: m + 1 }) : '');
    }
    $$('button', trail).forEach((b, j) => {
      b.classList.toggle('seen', views[j].seen);
      if (j === cur) { b.setAttribute('aria-current', 'step'); }
      else { b.removeAttribute('aria-current'); }
    });
    views.forEach((vw, j) => vw.el.classList.toggle('active', j === cur));
  }

  function applySteps(v) {
    for (const el of $$('[data-step]', v.el)) {
      el.classList.toggle('wait', Number(el.dataset.step) > v.step);
    }
    // data-lit="n": dim until step n, marked `now` at step n, normal after. data-focus="n m": dim except at those steps.
    for (const el of $$('[data-lit]', v.el)) {
      const n = Number(el.dataset.lit);
      el.classList.toggle('dim', v.step < n);
      el.classList.toggle('now', v.step === n && maxStep(v) > 0);
    }
    for (const el of $$('[data-focus]', v.el)) {
      el.classList.toggle('dim', !el.dataset.focus.split(' ').map(Number).includes(v.step));
    }
    if (v.idx === cur) { updateChrome(); }
  }

  /** Keeps SVG text legible by enforcing MIN_TEXT_PX minimum computed size. */
  function keepLegible(svg) {
    if (!svg) { return; }
    svg.style.minWidth = '';
    svg.style.minHeight = '';
    const sizes = $$('text', svg).map(e => Number.parseFloat(getComputedStyle(e).fontSize)).filter(Boolean);
    const box = svg.viewBox.baseVal;
    if (!sizes.length || !box?.width) { return; }
    const scale = MIN_TEXT_PX / Math.min(...sizes);
    if (scale > 1) {
      svg.style.minWidth = `${Math.ceil(box.width * scale)}px`;
      svg.style.minHeight = `${Math.ceil(box.height * scale)}px`;
    }
  }

  /** Runs intentional motion graphics for a screen: CSS anims, data-draw, data-travel, data-count. */
  function animate(v) {
    clearRafs(v);
    const art = $('.art', v.el);
    if (!art) { return; }

    for (const el of $$('[data-delay]', art)) {
      el.style.setProperty('--d', `${Number(el.dataset.delay) || 0}ms`);
    }

    art.classList.remove('play');
    void art.offsetWidth;
    art.classList.add('play');

    // 1. Stroke draw-on: [data-draw]
    $$('[data-draw]', art).forEach((el) => {
      let len = 0;
      try { len = el.getTotalLength(); }
      catch { return; }
      if (!len) { return; }
      if (reduced.matches) {
        el.style.strokeDasharray = '';
        el.style.strokeDashoffset = '';
        return;
      }
      const ms = Number(el.dataset.ms ?? 750);
      const delay = Number(el.dataset.delay ?? 0);
      el.style.strokeDasharray = `${len}`;
      el.style.strokeDashoffset = `${len}`;
      let start;
      const tick = (now) => {
        if (el.closest('.wait')) {
          start = undefined;
          el.style.strokeDashoffset = `${len}`;
        }
        else {
          start ??= now + delay;
          if (now >= start) {
            const p = ease('out', (now - start) / ms);
            el.style.strokeDashoffset = `${len * (1 - p)}`;
            if (p >= 1) {
              el.style.strokeDasharray = '';
              el.style.strokeDashoffset = '';
              return;
            }
          }
        }
        v.rafs.push(requestAnimationFrame(tick));
      };
      v.rafs.push(requestAnimationFrame(tick));
    });

    // 2. Path traveller: [data-travel="pathId"] with easing + optional tangent rotation
    $$('[data-travel]', art).forEach((el) => {
      const path = $(`#${CSS.escape(el.dataset.travel)}`, art);
      if (!path) { return; }
      let length = 0;
      try { length = path.getTotalLength(); }
      catch { return; }
      const ms = Number(el.dataset.ms ?? 1400);
      const delay = Number(el.dataset.delay ?? 0);
      const easeKind = el.dataset.ease ?? 'in-out';
      const orient = el.dataset.orient === 'auto';
      const loop = el.dataset.loop !== undefined;

      const place = (k) => {
        const dist = length * k;
        const p = path.getPointAtLength(dist);
        if (orient && length > 1) {
          const p2 = path.getPointAtLength(Math.min(length, dist + 1));
          const p1 = path.getPointAtLength(Math.max(0, dist - 1));
          const deg = Math.atan2(p2.y - p1.y, p2.x - p1.x) * (180 / Math.PI);
          el.setAttribute('transform', `translate(${p.x} ${p.y}) rotate(${deg.toFixed(1)})`);
        }
        else {
          el.setAttribute('transform', `translate(${p.x} ${p.y})`);
        }
      };

      if (reduced.matches) { place(1); return; }
      let start;
      const tick = (now) => {
        if (el.closest('.wait')) {
          start = undefined;
          place(0);
        }
        else {
          start ??= now + delay;
          if (now >= start) {
            const raw = (now - start) / ms;
            const k = loop ? ease(easeKind, raw % 1) : ease(easeKind, raw);
            place(k);
            if (!loop && raw >= 1) { return; }
          }
        }
        v.rafs.push(requestAnimationFrame(tick));
      };
      place(0);
      v.rafs.push(requestAnimationFrame(tick));
    });

    // 3. Number counter: [data-count="target"]
    $$('[data-count]', art).forEach((el) => {
      const target = Number(el.dataset.count);
      if (!Number.isFinite(target)) { return; }
      const from = Number(el.dataset.from ?? 0);
      const ms = Number(el.dataset.ms ?? 900);
      const delay = Number(el.dataset.delay ?? 0);
      const prefix = el.dataset.prefix ?? '';
      const suffix = el.dataset.suffix ?? '';
      const sep = el.dataset.sep ?? '';
      const format = (n) => {
        const rounded = Math.round(n);
        const str = sep ? String(rounded).replace(/\B(?=(\d{3})+(?!\d))/g, sep) : String(rounded);
        return `${prefix}${str}${suffix}`;
      };
      if (reduced.matches) { el.textContent = format(target); return; }
      let start;
      const tick = (now) => {
        if (el.closest('.wait')) {
          start = undefined;
          el.textContent = format(from);
        }
        else {
          start ??= now + delay;
          if (now >= start) {
            const p = ease('out', (now - start) / ms);
            el.textContent = format(from + (target - from) * p);
            if (p >= 1) { return; }
          }
        }
        v.rafs.push(requestAnimationFrame(tick));
      };
      el.textContent = format(from);
      v.rafs.push(requestAnimationFrame(tick));
    });
  }

  /**
   * Continuity (the persistent stage): elements with data-key keep their identity across redraws and across screens.
   * snapshot() records where each keyed element is and how its shapes are classed; morphIn() then moves the same-keyed
   * elements of the new drawing from the old position to the new one and fades their shape classes (FLIP in SVG user
   * units, only when both drawings share a viewBox size). Reduced motion skips it: the end state is the drawing as is.
   */
  function snapshot(art) {
    const svg = $('svg', art);
    const box = svg?.viewBox.baseVal;
    if (!svg || !box?.width) { return null; }
    const map = new Map();
    for (const el of $$('[data-key]', svg)) {
      try {
        const b = el.getBBox();
        map.set(el.dataset.key, { x: b.x, y: b.y, classes: $$('rect, circle, ellipse, path', el).map(s => s.getAttribute('class')) });
      }
      catch {}
    }
    return { map, w: box.width, h: box.height };
  }

  function morphIn(v, prev) {
    if (!prev || reduced.matches) { return; }
    const svg = $('svg', $('.art', v.el));
    const box = svg?.viewBox.baseVal;
    if (!svg || !box || box.width !== prev.w || box.height !== prev.h) { return; }
    const setClass = (node, value) => (value === null ? node.removeAttribute('class') : node.setAttribute('class', value));
    for (const el of $$('[data-key]', svg)) {
      const from = prev.map.get(el.dataset.key);
      if (!from) { continue; }
      let b;
      try { b = el.getBBox(); }
      catch { continue; }
      const shapes = $$('rect, circle, ellipse, path', el);
      if (shapes.length === from.classes.length) {
        shapes.forEach((shape, i) => {
          const own = shape.getAttribute('class');
          if (from.classes[i] === own) { return; }
          setClass(shape, from.classes[i]);
          requestAnimationFrame(() => requestAnimationFrame(() => setClass(shape, own)));
        });
      }
      const dx = from.x - b.x;
      const dy = from.y - b.y;
      if (Math.abs(dx) + Math.abs(dy) < 0.5) { continue; }
      el.setAttribute('transform', `translate(${dx} ${dy})`);
      let start;
      const tick = (now) => {
        start ??= now;
        const p = ease('out', (now - start) / 650);
        if (p >= 1) { el.removeAttribute('transform'); return; }
        el.setAttribute('transform', `translate(${dx * (1 - p)} ${dy * (1 - p)})`);
        v.rafs.push(requestAnimationFrame(tick));
      };
      v.rafs.push(requestAnimationFrame(tick));
    }
  }

  function renderCheck(v) {
    const box = $('.check', v.el);
    if (!box || !v.spec.check) { return; }
    const { prompt, options } = v.spec.check;
    const picked = v.checkPicked;
    const optHtml = v.checkOrder.map((i) => {
      const o = options[i];
      const state = picked === i ? (o.ok ? 'ok' : 'no') : '';
      return `<button type="button" class="btn check-opt" data-check="${i}"${state ? ` data-picked="${state}"` : ''} aria-pressed="${picked === i}">${o.label}</button>`;
    }).join('');
    const fb = picked >= 0 && options[picked]
      ? `<strong>${options[picked].ok ? t.checkRight : t.checkTry}:</strong> ${options[picked].feedback}`
      : '';
    box.innerHTML = `<div class="check-q">${prompt}</div><div class="check-opts">${optHtml}</div><div class="check-fb" aria-live="polite">${fb}</div>`;
  }

  function hasMotion(v) {
    const art = $('.art', v.el);
    return maxStep(v) > 0 || Boolean($('[data-draw], [data-travel], [data-count], [data-anim]', art));
  }

  function draw(v, { play = false } = {}) {
    const ctx = { state: v.state, narrow: narrow.matches };
    const art = $('.art', v.el);
    const focused = document.activeElement;
    const hadDo = v.el.contains(focused) && focused?.dataset?.do;
    const hadVal = hadDo ? focused.dataset.value : undefined;
    const nth = hadDo ? $$(`[data-do="${hadDo}"]`, v.el).indexOf(focused) : -1;

    const before = art.firstElementChild && !reduced.matches ? snapshot(art) : null;
    art.innerHTML = scopeSvg(v.spec.draw(ctx), v.idx);

    const ctrlList = [...(v.spec.controls?.(ctx) ?? [])];
    const hasReplayBtn = hasMotion(v) && !ctrlList.some(c => c.do === 'replay' || c.do === 'reset');
    if (hasReplayBtn) { ctrlList.push({ do: 'replay', label: `↻ ${t.replay}` }); }

    $('.controls', v.el).innerHTML = ctrlList
      .map(c => `<button type="button" class="btn" data-do="${c.do}"${c.value === undefined ? '' : ` data-value="${c.value}"`}${c.pressed === undefined ? '' : ` aria-pressed="${Boolean(c.pressed)}"`}>${c.label}</button>`)
      .join('');

    const out = typeof v.spec.out === 'function' ? v.spec.out(ctx) : v.spec.out ?? '';
    const live = $('.out', v.el);
    if (live.innerHTML !== out) { live.innerHTML = out; }

    for (const el of $$('[data-do], [data-open], [data-jump]', art)) {
      el.setAttribute('tabindex', '0');
      el.setAttribute('role', 'button');
    }

    renderCheck(v);
    applySteps(v);

    const svg = $('svg', art);
    svg?.classList.toggle('compact', svg.viewBox.baseVal?.width <= 360);
    keepLegible(svg);
    if (play) { animate(v); }
    morphIn(v, before);
    markHits(v);

    if (hadDo) {
      const target = (hadVal !== undefined ? $(`[data-do="${hadDo}"][data-value="${CSS.escape(hadVal)}"]`, v.el) : null)
        ?? $$(`[data-do="${hadDo}"]`, v.el)[nth]
        ?? heading(v.el);
      target?.focus({ preventScroll: true });
    }
  }

  /** Schedules smooth auto-reveal of steps when a screen first enters view (zero-click scrolling). */
  function startAutoReveal(v) {
    clearAuto(v);
    const m = maxStep(v);
    if (m <= 0 || v.step >= m) { return; }
    if (reduced.matches) {
      v.step = m;
      applySteps(v);
      return;
    }
    // The guided tour (Lumen HUD) steps on its own clock.
    if (document.documentElement.dataset.tour === 'on') { return; }
    const base = 550;
    const gap = 750;
    for (let s = v.step + 1; s <= m; s++) {
      const id = setTimeout(() => {
        if (v.step < s) {
          v.step = s;
          applySteps(v);
        }
      }, base + (s - v.step - 1) * gap);
      v.autoTimers.push(id);
    }
  }

  function activate(i, { push = true } = {}) {
    const to = Math.max(0, Math.min(views.length - 1, i));
    const changed = to !== cur;
    const left = changed && !reduced.matches ? snapshot($('.art', views[cur].el)) : null;
    cur = to;
    const v = views[to];
    // A button left focused on another screen would take the next Space or Enter out of sight.
    const focused = document.activeElement;
    const owner = focused?.closest?.('.screen');
    if (owner && owner !== v.el) { focused.blur(); }
    v.seen = true;
    if (!v.autoPlayed) {
      v.autoPlayed = true;
      if (reduced.matches) { v.step = maxStep(v); }
      applySteps(v);
      animate(v);
      startAutoReveal(v);
    }
    else if (changed) {
      animate(v);
      startAutoReveal(v); // finishes a reveal the keys interrupted
    }
    morphIn(v, left);
    updateChrome();
    if (push && location.hash !== `#${v.spec.id}`) {
      history.replaceState(null, '', `#${v.spec.id}`);
    }
  }

  function closeDialogs() {
    for (const d of [panel, map, keysDialog]) {
      if (d?.open) { d.close(); }
    }
  }

  function goTo(i, { focus = false, step, instant = false, push = true } = {}) {
    const to = Math.max(0, Math.min(views.length - 1, i));
    closeDialogs();
    if (staged) { closeStage(); }
    const v = views[to];
    if (step !== undefined) {
      clearAuto(v);
      v.step = reduced.matches ? maxStep(v) : Math.max(0, Math.min(maxStep(v), step));
      applySteps(v);
    }
    scrollLock = true;
    clearTimeout(scrollUnlockTimer);
    scrollUnlockTimer = setTimeout(() => { scrollLock = false; }, instant || reduced.matches ? 80 : 620);

    activate(to, { push });
    // 'instant', since 'auto' would follow the stylesheet's smooth scrolling.
    v.el.scrollIntoView({ behavior: instant || reduced.matches ? 'instant' : 'smooth', block: 'start' });
    if (focus) { heading(v.el)?.focus({ preventScroll: true }); }
  }

  function replayScreen(v) {
    clearAuto(v);
    v.state = structuredClone(v.spec.state ?? {});
    v.step = reduced.matches ? maxStep(v) : 0;
    v.autoPlayed = true;
    draw(v, { play: true });
    startAutoReveal(v);
  }

  function forward() {
    const v = views[cur];
    clearAuto(v);
    if (v.step < maxStep(v)) {
      v.step++;
      applySteps(v);
    }
    else if (cur < views.length - 1) {
      goTo(cur + 1, { focus: false });
    }
  }

  function backward() {
    const v = views[cur];
    clearAuto(v);
    if (v.step > 0 && !reduced.matches) {
      v.step--;
      applySteps(v);
    }
    else if (cur > 0) {
      goTo(cur - 1, { step: maxStep(views[cur - 1]) });
    }
  }

  function openDialog(dialog) {
    closeDialogs();
    opener = document.activeElement;
    dialog.showModal();
    dialog.scrollTop = 0;
    $('.shut', dialog)?.focus();
  }

  for (const dialog of [panel, map, keysDialog].filter(Boolean)) {
    dialog.addEventListener('close', () => {
      if (opener?.isConnected) { opener.focus({ preventScroll: true }); }
      opener = null;
    });
    dialog.addEventListener('click', (e) => {
      if (e.target === dialog || e.target.closest('.shut')) { dialog.close(); }
    });
    dialog.addEventListener('keydown', (e) => {
      if (e.key === 'Tab') {
        const items = $$('button:not(:disabled), a[href], input, select, textarea, summary, [tabindex="0"]', dialog).filter(el => el.checkVisibility());
        if (!items.length) { return; }
        const edge = e.shiftKey ? items[0] : items.at(-1);
        if (document.activeElement === edge || !items.includes(document.activeElement)) {
          e.preventDefault();
          (e.shiftKey ? items.at(-1) : items[0])?.focus();
        }
      }
    });
  }

  function openPanel(v, key) {
    const html = key === undefined ? v.spec.more : v.spec.panels?.[key];
    if (!html) { return; }
    $('.sheet-body', panel).innerHTML = html;
    openDialog(panel);
  }

  function toggleMore() {
    if (panel.open) { panel.close(); return; }
    const v = views[cur];
    if (v?.spec.more) { openPanel(v); }
  }

  function openMap() {
    if (map.open) { map.close(); return; }
    const seenCount = views.filter(v => v.seen).length;
    const pct = Math.round((seenCount / views.length) * 100);
    const meta = $('.map-meta', map);
    const fillBar = $('.map-fill', map);
    if (meta) { meta.innerHTML = `<span>${fill(t.progress, { seen: seenCount, total: views.length })}</span><span>${pct}%</span>`; }
    if (fillBar) { fillBar.style.width = `${pct}%`; }

    $('.route', map).innerHTML = views.map((v, i) => {
      const tags = [
        i === cur ? t.here : v.seen ? t.seen : '',
        v.spec.more ? t.hasMore : '',
        (v.spec.actions || v.spec.check) ? t.interactive : '',
        v.spec.quiz ? t.quizTag : '',
      ].filter(Boolean).join(' · ');
      return `<li><button type="button" data-go="${i}" class="${v.seen ? 'seen' : ''}"${i === cur ? ' aria-current="step"' : ''}><b>${i + 1}</b><span class="r-eye">${v.spec.eyebrow ?? ''}</span><span class="r-title">${v.spec.short ?? v.spec.title}</span><small>${tags}</small></button></li>`;
    }).join('');
    openDialog(map);
    const currentBtn = $(`[data-go="${cur}"]`, map);
    (currentBtn ?? $('[data-go="0"]', map))?.focus();
  }

  function openKeys() {
    if (!keysDialog) { return; }
    if (keysDialog.open) { keysDialog.close(); return; }
    openDialog(keysDialog);
  }

  // ---------- Quiz: optional, per graphic, always dismissible ----------
  const quizList = v => Q.asList(v.spec.quiz);
  const quizOpen = v => Boolean(v?.quiz.open);
  const currentQ = v => quizList(v)[v.quiz.qi];
  const stageOf = v => $('.stage', v.el);

  function markHits(v) {
    const art = $('.art', v.el);
    if (!art) { return; }
    const q = quizOpen(v) && !v.quiz.finished ? currentQ(v) : null;
    const m = v.quiz.model;
    const picking = Boolean(q && Q.kindOf(q) === 'point' && m && !m.done);
    art.classList.toggle('picking', picking);
    for (const el of $$('[data-hit]', art)) {
      const id = el.dataset.hit;
      el.removeAttribute('data-q-state');
      if (picking) {
        el.setAttribute('tabindex', '0');
        el.setAttribute('role', 'button');
        el.setAttribute('aria-label', q.hits?.[id]?.label ?? id);
      }
      else if (q && Q.kindOf(q) === 'point' && m?.done) {
        el.removeAttribute('tabindex');
        if (q.hits?.[id]?.ok) { el.setAttribute('data-q-state', 'ok'); }
        else if (id === m.picked) { el.setAttribute('data-q-state', 'no'); }
      }
      else {
        el.removeAttribute('tabindex');
        el.removeAttribute('role');
        el.removeAttribute('aria-label');
      }
    }
  }

  function renderQuiz(v, { focus = '' } = {}) {
    const box = $('.quiz', v.el);
    const btn = $('[data-quiz-open]', v.el);
    if (!box) { return; }
    btn?.setAttribute('aria-expanded', String(v.quiz.open));
    if (!v.quiz.open) { box.hidden = true; box.innerHTML = ''; markHits(v); return; }
    const list = quizList(v);
    const closeBtn = `<button type="button" class="btn sm ghost quiz-x" data-q-close aria-label="${t.quizClose}" title="${t.quizClose}">✕ <kbd>Esc</kbd></button>`;
    if (v.quiz.finished) {
      const ok = v.quiz.firstTry.filter(Boolean).length;
      const nextG = staged ? stageViews[stageViews.indexOf(v) + 1] : null;
      box.innerHTML = `<div class="quiz-card quiz-final">${closeBtn}<p class="quiz-score" role="status">${fill(t.quizScore, { ok, total: list.length })}</p><div class="quiz-actions">${nextG ? `<button type="button" class="btn pri" data-stage-next>${t.quizNextGraphic} <kbd>⇧ →</kbd></button>` : ''}<button type="button" class="btn" data-q-again>${t.quizRetry}</button><button type="button" class="btn ghost" data-q-close>${t.quizClose}</button></div></div>`;
      box.hidden = false;
      markHits(v);
      return;
    }
    const q = currentQ(v);
    const m = v.quiz.model;
    box.innerHTML = `<div class="quiz-card" data-kind="${Q.kindOf(q)}" data-done="${m.done}">${closeBtn}${Q.render(q, m, t, { n: v.quiz.qi + 1, total: list.length }, v.quiz.qi === list.length - 1)}</div>`;
    box.hidden = false;
    if (Q.kindOf(q) === 'fill') {
      const holder = $('.quiz-art', box);
      if (holder) {
        holder.innerHTML = scopeSvg(q.draw({ fills: m.fills, marks: m.marks ?? {}, sel: m.sel, narrow: narrow.matches }), 100 + v.idx);
        for (const el of $$('[data-slot]', holder)) {
          el.setAttribute('tabindex', '0');
          el.setAttribute('role', 'button');
          el.toggleAttribute('data-sel', m.sel === el.dataset.slot);
        }
      }
    }
    markHits(v);
    const target = focus ? $(focus, box) : (m.done ? $('[data-q-next]', box) : null);
    target?.focus({ preventScroll: true });
    if (!staged) { box.scrollIntoView({ block: 'nearest', behavior: reduced.matches ? 'instant' : 'smooth' }); }
  }

  function startQuestion(v) {
    v.quiz.model = Q.prepare(currentQ(v));
    v.quiz.finished = false;
  }

  function openQuiz(v) {
    if (!quizList(v).length) { return; }
    v.quiz = { open: true, qi: 0, model: null, firstTry: [], finished: false };
    startQuestion(v);
    renderQuiz(v);
  }

  function closeQuiz(v) {
    if (!v) { return; }
    v.quiz.open = false;
    renderQuiz(v);
    $('[data-quiz-open]', v.el)?.focus({ preventScroll: true });
  }

  function toggleQuiz(v) {
    if (quizOpen(v)) { closeQuiz(v); }
    else { openQuiz(v); }
  }

  function settle(v) {
    const m = v.quiz.model;
    if (m.done && v.quiz.firstTry[v.quiz.qi] === undefined) { v.quiz.firstTry[v.quiz.qi] = m.ok; }
  }

  function quizDigit(v, shown) {
    const q = v.quiz.finished ? null : currentQ(v);
    const m = v.quiz.model;
    if (!q || Q.kindOf(q) !== 'choice' || m.done || shown >= q.options.length) { return false; }
    Q.pickChoice(q, m, shown);
    settle(v);
    renderQuiz(v);
    return true;
  }

  /** Quiz and stage clicks. Returns true when the click was one of theirs. */
  function quizClick(e, v) {
    const d = e.target.closest('[data-stage-open], [data-stage-close], [data-stage-prev], [data-stage-next], [data-quiz-open], [data-q-close], [data-q-again], [data-q-pick], [data-q-up], [data-q-down], [data-q-check], [data-q-chip], [data-q-next], [data-q-retry], [data-slot], [data-hit]');
    const live = quizOpen(v) && !v.quiz.finished;
    const q = live ? currentQ(v) : null;
    const m = v.quiz.model;
    // Point questions: a click anywhere in the drawing answers.
    if (q && Q.kindOf(q) === 'point' && !m.done && e.target.closest('.art svg') && !e.target.closest('[data-do], [data-open], [data-jump]')) {
      const hit = e.target.closest('[data-hit]');
      Q.pickHit(q, m, hit?.dataset.hit ?? '');
      settle(v);
      renderQuiz(v);
      return true;
    }
    if (!d) { return false; }
    const a = d.dataset;
    if ('stageOpen' in a) { openStage(v); return true; }
    if ('stageClose' in a) { closeStage(); return true; }
    if ('stagePrev' in a) { stepStage(-1); return true; }
    if ('stageNext' in a) { stepStage(1); return true; }
    if ('quizOpen' in a) { toggleQuiz(v); return true; }
    if ('qClose' in a) { closeQuiz(v); return true; }
    if ('qAgain' in a) { openQuiz(v); return true; }
    if (!q) { return false; }
    if ('qPick' in a) { Q.pickChoice(q, m, Number(a.qPick)); settle(v); renderQuiz(v); return true; }
    if ('qUp' in a || 'qDown' in a) {
      const from = Number('qUp' in a ? a.qUp : a.qDown);
      const to = 'qUp' in a ? from - 1 : from + 1;
      Q.moveItem(m, from, to);
      renderQuiz(v, { focus: `[data-q-${'qUp' in a ? 'up' : 'down'}="${Math.max(0, Math.min(m.order.length - 1, to))}"]` });
      return true;
    }
    if ('qCheck' in a) {
      if (Q.kindOf(q) === 'order') { Q.gradeOrder(q, m); }
      else if (Q.kindOf(q) === 'fill') { Q.gradeFill(q, m); }
      settle(v);
      renderQuiz(v);
      return true;
    }
    if ('qChip' in a) {
      const free = Q.freeBank(m).find(x => x.i === Number(a.qChip));
      if (free) { Q.fillSlot(q, m, free.label); renderQuiz(v); }
      return true;
    }
    if ('slot' in a) { Q.toggleSlot(q, m, a.slot); renderQuiz(v); return true; }
    return false;
  }

  function nextQuestion(v) {
    if (v.quiz.qi >= quizList(v).length - 1) { v.quiz.finished = true; }
    else { v.quiz.qi++; startQuestion(v); }
    renderQuiz(v);
  }

  // Next, retry (a fresh shuffle) and drag-and-drop ordering, delegated on main.
  $('main').addEventListener('click', (e) => {
    const sec = e.target.closest('.screen');
    const v = sec && views[Number(sec.dataset.index)];
    if (!v || !quizOpen(v)) { return; }
    if (e.target.closest('[data-q-next]')) { nextQuestion(v); }
    else if (e.target.closest('[data-q-retry]')) { startQuestion(v); renderQuiz(v); }
  });
  let dragFrom = -1;
  $('main').addEventListener('dragstart', (e) => {
    const item = e.target.closest?.('[data-q-item]');
    if (!item) { return; }
    dragFrom = Number(item.dataset.qItem);
    e.dataTransfer.effectAllowed = 'move';
    e.dataTransfer.setData('text/plain', String(dragFrom));
  });
  $('main').addEventListener('dragover', (e) => {
    if (e.target.closest?.('[data-q-item]') && dragFrom >= 0) { e.preventDefault(); }
  });
  $('main').addEventListener('drop', (e) => {
    const item = e.target.closest?.('[data-q-item]');
    const sec = e.target.closest?.('.screen');
    const v = sec && views[Number(sec.dataset.index)];
    if (!item || !v || dragFrom < 0 || !quizOpen(v)) { return; }
    e.preventDefault();
    const q = currentQ(v);
    if (q && Q.kindOf(q) === 'order') {
      Q.moveItem(v.quiz.model, dragFrom, Number(item.dataset.qItem));
      renderQuiz(v);
    }
    dragFrom = -1;
  });

  // ---------- Stage: one graphic, full screen, distraction free ----------
  function setInert(v) {
    const on = Boolean(v);
    for (const el of [$('.top'), $('.dock')]) { el?.toggleAttribute('inert', on); }
    for (const w of views) {
      w.el.toggleAttribute('inert', on && w !== v);
      $('.words', w.el)?.toggleAttribute('inert', on && w === v);
    }
  }

  function paintStage(v) {
    const st = stageOf(v);
    const list = stageViews;
    const i = list.indexOf(v);
    $('.stage-pos', st).textContent = fill(t.stagePos, { n: i + 1, total: list.length });
    $('[data-stage-prev]', st).disabled = i <= 0;
    $('[data-stage-next]', st).disabled = i >= list.length - 1;
  }

  function enterStage(v) {
    const st = stageOf(v);
    staged = v;
    st.classList.add('full');
    st.setAttribute('role', 'dialog');
    st.setAttribute('aria-modal', 'true');
    st.setAttribute('aria-label', `${t.stageLabel}: ${v.spec.title}`);
    st.tabIndex = -1;
    $('.stage-bar', st).hidden = false;
    rootEl.dataset.stage = 'on';
    v.el.scrollIntoView({ behavior: 'instant', block: 'start' });
    activate(v.idx);
    setInert(v);
    paintStage(v);
    // The graphic plays from its first beat, like a clip started on purpose.
    clearAuto(v);
    v.step = reduced.matches ? maxStep(v) : 0;
    draw(v, { play: true });
    startAutoReveal(v);
    requestAnimationFrame(() => { keepLegible($('svg', $('.art', v.el))); st.focus({ preventScroll: true }); });
  }

  function leaveStage(v) {
    const st = stageOf(v);
    if (quizOpen(v)) { v.quiz.open = false; renderQuiz(v); }
    st.classList.remove('full');
    st.removeAttribute('role');
    st.removeAttribute('aria-modal');
    st.removeAttribute('aria-label');
    st.removeAttribute('tabindex');
    $('.stage-bar', st).hidden = true;
    keepLegible($('svg', $('.art', v.el)));
  }

  function openStage(v) {
    if (!v?.spec.stage || staged) { return; }
    closeDialogs();
    stageOpener = document.activeElement;
    enterStage(v);
  }

  function closeStage() {
    if (!staged) { return; }
    const v = staged;
    leaveStage(v);
    staged = null;
    delete rootEl.dataset.stage;
    setInert(null);
    v.el.scrollIntoView({ behavior: 'instant', block: 'start' });
    (stageOpener?.isConnected ? stageOpener : $('[data-stage-open]', v.el))?.focus({ preventScroll: true });
    stageOpener = null;
  }

  /** Shift+Right / Shift+Left: the next or previous staged graphic, without closing the stage. */
  function stepStage(dir) {
    if (!staged) { return; }
    const list = stageViews;
    const to = list[list.indexOf(staged) + dir];
    if (!to) { return; }
    leaveStage(staged);
    enterStage(to);
  }

  function stageForward() {
    const v = staged;
    clearAuto(v);
    if (v.step < maxStep(v)) { v.step++; applySteps(v); }
  }

  function stageBackward() {
    const v = staged;
    clearAuto(v);
    if (v.step > 0 && !reduced.matches) { v.step--; applySteps(v); }
  }

  /** Keys inside the stage. Returns true when handled (the page behind never sees them). */
  function stageKey(e) {
    const v = staged;
    const k = e.key.toLowerCase();
    const onButton = e.target instanceof Element && e.target.matches('button, a[href]');
    if (e.key === 'Escape') {
      e.preventDefault();
      if (quizOpen(v)) { closeQuiz(v); }
      else { closeStage(); }
      return true;
    }
    if (e.shiftKey && (e.key === 'ArrowRight' || k === 'n')) { e.preventDefault(); stepStage(1); return true; }
    if (e.shiftKey && (e.key === 'ArrowLeft' || k === 'p')) { e.preventDefault(); stepStage(-1); return true; }
    if (e.key === 'Tab') {
      const st = stageOf(v);
      const items = $$('button:not(:disabled), [tabindex="0"], a[href]', st).filter(el => el.checkVisibility());
      if (!items.length) { return true; }
      const edge = e.shiftKey ? items[0] : items.at(-1);
      if (document.activeElement === edge || !st.contains(document.activeElement) || document.activeElement === st) {
        e.preventDefault();
        (e.shiftKey ? items.at(-1) : items[0]).focus();
      }
      return true;
    }
    if (quizOpen(v) && /^[1-5]$/.test(e.key)) { e.preventDefault(); quizDigit(v, Number(e.key) - 1); return true; }
    if (e.key === 'ArrowRight' || (e.key === ' ' && !onButton)) { e.preventDefault(); stageForward(); return true; }
    if (e.key === 'ArrowLeft') { e.preventDefault(); stageBackward(); return true; }
    if (k === 'r') { e.preventDefault(); v.state = structuredClone(v.spec.state ?? {}); clearAuto(v); v.step = reduced.matches ? maxStep(v) : 0; draw(v, { play: true }); startAutoReveal(v); return true; }
    if (k === 'q' && v.spec.quiz) { e.preventDefault(); toggleQuiz(v); return true; }
    if (k === 't') { return false; }
    if (e.key === 'Enter' && onButton) { return false; }
    // Everything that would move the page behind the stage is swallowed.
    if (['ArrowUp', 'ArrowDown', 'PageUp', 'PageDown', 'Home', 'End'].includes(e.key) || ['j', 'k', 'm', 'b', 'd', 'f'].includes(k) || /^[1-9]$/.test(e.key) || (e.key === 'Enter' && !onButton)) {
      if (e.key === '?') { return false; }
      e.preventDefault();
      return true;
    }
    return false;
  }

  // Map click + arrow-key navigation inside the map
  map.addEventListener('click', (e) => {
    const go = e.target.closest('[data-go]');
    if (!go) { return; }
    opener = null;
    goTo(Number(go.dataset.go), { focus: true });
  });
  map.addEventListener('keydown', (e) => {
    const cards = $$('[data-go]', map);
    if (!cards.length) { return; }
    const idx = cards.indexOf(document.activeElement);
    if (e.key === 'ArrowRight' || e.key === 'ArrowDown') {
      e.preventDefault();
      cards[(idx + 1 + cards.length) % cards.length]?.focus();
    }
    else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') {
      e.preventDefault();
      cards[(idx - 1 + cards.length) % cards.length]?.focus();
    }
    else if (e.key === 'Home') { e.preventDefault(); cards[0]?.focus(); }
    else if (e.key === 'End') { e.preventDefault(); cards.at(-1)?.focus(); }
    else if (/^[1-9]$/.test(e.key)) {
      const n = Number(e.key) - 1;
      if (n < views.length) {
        e.preventDefault();
        opener = null;
        goTo(n, { focus: true });
      }
    }
  });

  // Top progress trail
  trail.innerHTML = views.map((v, i) => `<button type="button" title="${i + 1}. ${(v.spec.short ?? v.spec.title).replace(/"/g, '&quot;')}" aria-label="${i + 1}. ${(v.spec.short ?? v.spec.title).replace(/"/g, '&quot;')}"></button>`).join('');
  $$('button', trail).forEach((b, i) => b.addEventListener('click', () => goTo(i, { focus: true })));

  back?.addEventListener('click', backward);
  next?.addEventListener('click', forward);
  $('#open-map')?.addEventListener('click', openMap);
  $('#open-keys')?.addEventListener('click', openKeys);

  // Main screen interaction delegation (works on ANY screen in the flow!)
  $('main').addEventListener('click', (e) => {
    const sec = e.target.closest('.screen');
    if (!sec) { return; }
    const v = views[Number(sec.dataset.index)];
    if (!v) { return; }

    if (quizClick(e, v)) { return; }

    const jumpEl = e.target.closest('[data-jump]');
    if (jumpEl) {
      const targetIdx = views.findIndex(x => x.spec.id === jumpEl.dataset.jump);
      if (targetIdx >= 0) { goTo(targetIdx, { focus: true }); }
      return;
    }

    if (e.target.closest('[data-more]')) { openPanel(v); return; }
    const opens = e.target.closest('[data-open]');
    if (opens) { openPanel(v, opens.dataset.open); return; }

    const checkBtn = e.target.closest('[data-check]');
    if (checkBtn) {
      v.checkPicked = Number(checkBtn.dataset.check);
      renderCheck(v);
      return;
    }

    const act = e.target.closest('[data-do]');
    if (!act) { return; }
    const name = act.dataset.do;
    if (name === 'jump') {
      const targetIdx = views.findIndex(x => x.spec.id === act.dataset.value);
      if (targetIdx >= 0) { goTo(targetIdx, { focus: true }); }
      return;
    }
    if (name === 'replay') {
      replayScreen(v);
      return;
    }
    if (v.spec.actions?.[name]) {
      const beforeHash = location.hash;
      v.spec.actions[name](v.state, act.dataset.value);
      // If a legacy action changed location.hash to jump screens, let hashchange handle it.
      if (location.hash !== beforeHash) { return; }
    }
    else if (name === 'reset') {
      v.state = structuredClone(v.spec.state ?? {});
    }
    draw(v, { play: true });
  });

  // Theme toggle
  const root = document.documentElement;
  function toggleTheme() {
    const dark = root.dataset.theme ? root.dataset.theme === 'dark' : matchMedia('(prefers-color-scheme: dark)').matches;
    root.dataset.theme = dark ? 'light' : 'dark';
    try { localStorage.setItem('illustrate-theme', root.dataset.theme); }
    catch {}
  }
  try {
    const saved = localStorage.getItem('illustrate-theme');
    if (saved === 'light' || saved === 'dark') { root.dataset.theme = saved; }
  }
  catch {}
  $('#theme')?.addEventListener('click', toggleTheme);

  // Robot companion toggle (B key or header/avatar button)
  const botBtn = $('#toggle-bot');
  function syncBotBtn() {
    if (!botBtn) { return; }
    const on = root.dataset.bot !== 'off';
    botBtn.setAttribute('aria-pressed', String(on));
  }
  function toggleBot() {
    root.dataset.bot = root.dataset.bot === 'off' ? 'on' : 'off';
    syncBotBtn();
    try { localStorage.setItem('illustrate-bot', root.dataset.bot); }
    catch {}
  }
  try {
    const savedBot = localStorage.getItem('illustrate-bot');
    if (savedBot === 'off' || savedBot === 'on') { root.dataset.bot = savedBot; }
  }
  catch {}
  syncBotBtn();
  botBtn?.addEventListener('click', toggleBot);
  $('main').addEventListener('click', (e) => {
    if (e.target.closest('[data-bot-toggle]')) { toggleBot(); }
  });

  // Comprehensive keyboard navigation
  document.addEventListener('keydown', (e) => {
    if (e.metaKey || e.ctrlKey || e.altKey) { return; }
    if (e.target instanceof Element && e.target.matches('input, textarea, select')) { return; }

    // Allow toggling keys/map/panel closed even when open
    if (e.key === '?') { e.preventDefault(); openKeys(); return; }
    if (e.key.toLowerCase() === 'm' && !staged && !panel.open && !keysDialog?.open) { e.preventDefault(); openMap(); return; }
    if (panel.open && e.key.toLowerCase() === 'd') { e.preventDefault(); panel.close(); return; }
    if (panel.open || map.open || keysDialog?.open) { return; }
    if (staged && stageKey(e)) { return; }

    if (e.key === 'Escape' && quizOpen(views[cur])) { e.preventDefault(); closeQuiz(views[cur]); return; }
    if (!staged && quizOpen(views[cur]) && /^[1-5]$/.test(e.key) && quizDigit(views[cur], Number(e.key) - 1)) { e.preventDefault(); return; }

    const svgButton = e.target instanceof SVGElement && e.target.matches('[data-do], [data-open], [data-jump]');
    if (svgButton && (e.key === 'Enter' || e.key === ' ')) {
      e.preventDefault();
      e.target.dispatchEvent(new MouseEvent('click', { bubbles: true }));
      return;
    }

    const onButton = e.target instanceof Element && e.target.matches('button, a[href]');
    const k = e.key.toLowerCase();

    if (e.key === 'ArrowDown' || k === 'j' || e.key === 'PageDown') {
      e.preventDefault();
      goTo(cur + 1);
    }
    else if (e.key === 'ArrowUp' || k === 'k' || e.key === 'PageUp') {
      e.preventDefault();
      goTo(cur - 1);
    }
    else if (e.key === 'ArrowRight' || (e.key === ' ' && !onButton)) {
      e.preventDefault();
      forward();
    }
    else if (e.key === 'ArrowLeft') {
      e.preventDefault();
      backward();
    }
    else if (e.key === 'Home') { e.preventDefault(); goTo(0); }
    else if (e.key === 'End') { e.preventDefault(); goTo(views.length - 1); }
    else if ((e.key === 'Enter' && !onButton) || k === 'd') {
      if (views[cur]?.spec.more) { e.preventDefault(); toggleMore(); }
    }
    else if (k === 'f' && views[cur]?.spec.stage) {
      e.preventDefault();
      openStage(views[cur]);
    }
    else if (k === 'q' && views[cur]?.spec.quiz) {
      e.preventDefault();
      toggleQuiz(views[cur]);
    }
    else if (k === 'r') {
      e.preventDefault();
      replayScreen(views[cur]);
    }
    else if (k === 'b' && botBtn) {
      e.preventDefault();
      toggleBot();
    }
    else if (k === 't') {
      e.preventDefault();
      toggleTheme();
    }
    else if (/^[1-9]$/.test(e.key)) {
      const n = Number(e.key) - 1;
      if (n < views.length) { e.preventDefault(); goTo(n); }
    }
  });

  // IntersectionObserver for scroll-driven active screen tracking
  const ratios = new Map();
  const io = new IntersectionObserver((entries) => {
    for (const entry of entries) {
      ratios.set(Number(entry.target.dataset.index), entry.intersectionRatio);
    }
    if (scrollLock || staged) { return; }
    let bestIdx = cur;
    let bestRatio = -1;
    for (const [idx, r] of ratios) {
      if (r > bestRatio) { bestRatio = r; bestIdx = idx; }
    }
    if (bestRatio > 0.15 && bestIdx !== cur) {
      activate(bestIdx);
    }
  }, { threshold: [0, 0.2, 0.4, 0.6, 0.8] });

  // Render all screens initially so scrolling shows visuals immediately
  for (const v of views) {
    draw(v, { play: false });
    io.observe(v.el);
  }

  const fromHash = () => views.findIndex(v => `#${v.spec.id}` === location.hash);
  addEventListener('hashchange', () => {
    const i = fromHash();
    if (i >= 0 && i !== cur) { goTo(i, { push: false }); }
  });

  const redrawAll = () => {
    for (const v of views) {
      if (reduced.matches) { v.step = maxStep(v); }
      draw(v, { play: v.idx === cur });
    }
  };
  narrow.addEventListener('change', redrawAll);
  reduced.addEventListener('change', redrawAll);
  new ResizeObserver(() => {
    const v = views[cur];
    if (v) { keepLegible($('svg', v.el)); }
  }).observe($('main'));

  const initial = Math.max(0, fromHash());
  if (initial > 0) { goTo(initial, { instant: true, push: false }); }
  else { activate(0, { push: false }); }
}
