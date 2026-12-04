// The browser side of an illustrate page: screens, steps, the "read more" panel, the map, theme and keys.
// `page` is the default export of page.js; `t` is the strings table of its language.

const MIN_TEXT_PX = 12;

export function boot(page, t) {
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => [...el.querySelectorAll(s)];
  const fill = (s, v) => s.replace(/\{(\w+)\}/g, (_, k) => v[k]);
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const narrow = matchMedia('(max-width: 820px)');
  const screens = page.screens;
  const views = screens.map(s => ({ spec: s, el: document.getElementById(`s-${s.id}`), state: structuredClone(s.state ?? {}), step: 0, seen: false }));
  const trail = $('.trail');
  const back = $('#back');
  const next = $('#next');
  const panel = $('#panel');
  const map = $('#map');
  const below = $('#below');
  let cur = -1;
  let frames = [];

  const maxStep = v => v.spec.steps ?? 0;

  function reveal(v) {
    for (const el of $$('[data-step]', v.el)) { el.classList.toggle('wait', Number(el.dataset.step) > v.step); }
    const m = maxStep(v);
    $('.dots').innerHTML = m ? Array.from({ length: m + 1 }, (_, k) => `<i class="${k <= v.step ? 'on' : ''}"></i>`).join('') : '';
    back.disabled = cur === 0 && v.step === 0;
    next.disabled = cur === views.length - 1 && v.step >= m;
    next.textContent = v.step < m ? t.reveal : `${t.next} →`;
    next.setAttribute('aria-description', m ? fill(t.steps, { n: v.step + 1, total: m + 1 }) : '');
  }

  /** Moves every [data-travel] along its path; with reduced motion it is placed at the end. */
  function travel(v) {
    frames.forEach(cancelAnimationFrame);
    frames = [];
    $$('[data-travel]', v.el).forEach((el, i) => {
      const path = $(`#${CSS.escape(el.dataset.travel)}`, v.el);
      if (!path) { return; }
      const length = path.getTotalLength();
      const ms = Number(el.dataset.ms ?? 1800);
      const place = (k) => {
        const p = path.getPointAtLength(length * k);
        el.setAttribute('transform', `translate(${p.x} ${p.y})`);
      };
      if (reduced.matches) { place(1); return; }
      let start;
      const tick = (now) => {
        // A traveller inside a step that is still hidden waits for it.
        if (el.closest('.wait')) { start = undefined; place(0); }
        else {
          start ??= now;
          const k = (now - start) / ms;
          place(el.dataset.loop === undefined ? Math.min(1, k) : k % 1);
          if (k >= 1 && el.dataset.loop === undefined) { return; }
        }
        frames[i] = requestAnimationFrame(tick);
      };
      place(0);
      frames[i] = requestAnimationFrame(tick);
    });
  }

  /** SVG text never renders under MIN_TEXT_PX: a drawing that would shrink further keeps its width and scrolls. */
  function keepLegible(svg) {
    if (!svg) { return; }
    svg.style.minWidth = '';
    svg.style.minHeight = '';
    const sizes = $$('text', svg).map(e => Number.parseFloat(getComputedStyle(e).fontSize)).filter(Boolean);
    const box = svg.viewBox.baseVal;
    if (!sizes.length || !box?.width) { return; }
    // Both axes: a short window shrinks a drawing through its height.
    const scale = MIN_TEXT_PX / Math.min(...sizes);
    svg.style.minWidth = `${Math.ceil(box.width * scale)}px`;
    svg.style.minHeight = `${Math.ceil(box.height * scale)}px`;
  }

  function draw(v) {
    const ctx = { state: v.state, narrow: narrow.matches };
    const art = $('.art', v.el);
    const focused = document.activeElement;
    const had = v.el.contains(focused) && focused.dataset.do;
    const nth = had ? $$(`[data-do="${had}"]`, v.el).indexOf(focused) : -1;
    art.innerHTML = v.spec.draw(ctx);
    $('.controls', v.el).innerHTML = (v.spec.controls?.(ctx) ?? [])
      .map(c => `<button type="button" class="btn" data-do="${c.do}"${c.value === undefined ? '' : ` data-value="${c.value}"`}${c.pressed === undefined ? '' : ` aria-pressed="${Boolean(c.pressed)}"`}>${c.label}</button>`)
      .join('');
    const out = typeof v.spec.out === 'function' ? v.spec.out(ctx) : v.spec.out ?? '';
    const live = $('.out', v.el);
    if (live.innerHTML !== out) { live.innerHTML = out; }
    for (const el of $$('[data-do], [data-open]', art)) {
      el.setAttribute('tabindex', '0');
      el.setAttribute('role', 'button');
    }
    reveal(v);
    const svg = $('svg', art);
    svg?.classList.toggle('compact', svg.viewBox.baseVal?.width <= 360);
    keepLegible(svg);
    travel(v);
    if (had) { ($$(`[data-do="${had}"]`, v.el)[nth] ?? $('h2', v.el)).focus({ preventScroll: true }); }
    cue();
  }

  /** Shows the "more below" button while the current screen has content under the fold. */
  function cue() {
    const el = views[cur]?.el;
    if (!el) { return; }
    below.hidden = el.scrollHeight - el.clientHeight - el.scrollTop < 8;
  }

  function show(i, { step, push = true } = {}) {
    const to = Math.max(0, Math.min(views.length - 1, i));
    const old = views[cur];
    const focusWasInside = old?.el.contains(document.activeElement);
    if (old && old !== views[to]) {
      old.el.hidden = true;
      $('.art', old.el).innerHTML = ''; // one drawing in the document at a time keeps SVG ids unique
    }
    cur = to;
    const v = views[to];
    v.el.hidden = false;
    v.seen = true;
    v.step = reduced.matches ? maxStep(v) : step ?? 0;
    v.el.scrollTop = 0;
    draw(v);
    $$('button', trail).forEach((b, j) => {
      b.classList.toggle('seen', views[j].seen);
      if (j === cur) { b.setAttribute('aria-current', 'step'); }
      else { b.removeAttribute('aria-current'); }
    });
    $('.count').textContent = fill(t.position, { n: cur + 1, total: views.length });
    if (focusWasInside) { $('h2', v.el).focus({ preventScroll: true }); }
    if (push) { history.replaceState(null, '', `#${v.spec.id}`); }
  }

  function forward() {
    const v = views[cur];
    if (v.step < maxStep(v)) {
      v.step++;
      reveal(v);
      travel(v);
      cue();
    }
    else if (cur < views.length - 1) { show(cur + 1); }
  }

  function backward() {
    const v = views[cur];
    if (v.step > 0 && !reduced.matches) {
      v.step--;
      reveal(v);
      cue();
    }
    else if (cur > 0) { show(cur - 1, { step: maxStep(views[cur - 1]) }); }
  }

  let opener = null;
  function open(dialog) {
    opener = document.activeElement;
    dialog.showModal();
    dialog.scrollTop = 0;
    $('.shut', dialog).focus();
  }
  for (const dialog of [panel, map]) {
    dialog.addEventListener('close', () => { if (opener?.isConnected) { opener.focus({ preventScroll: true }); } });
    dialog.addEventListener('click', (e) => { if (e.target === dialog || e.target.closest('.shut')) { dialog.close(); } });
    // showModal() makes the rest inert; wrapping Tab also keeps focus from leaving for the browser chrome.
    dialog.addEventListener('keydown', (e) => {
      if (e.key !== 'Tab') { return; }
      const items = $$('button:not(:disabled), a[href], input, select, textarea, summary, [tabindex="0"]', dialog).filter(el => el.checkVisibility());
      const edge = e.shiftKey ? items[0] : items.at(-1);
      if (document.activeElement === edge || !items.includes(document.activeElement)) {
        e.preventDefault();
        (e.shiftKey ? items.at(-1) : items[0])?.focus();
      }
    });
  }

  function openPanel(v, key) {
    const html = key === undefined ? v.spec.more : v.spec.panels?.[key];
    if (!html) { return; }
    $('.body', panel).innerHTML = html;
    open(panel);
  }

  function openMap() {
    $('.route', map).innerHTML = views.map((v, i) => `<li><button type="button" data-go="${i}" class="${v.seen ? 'seen' : ''}"${i === cur ? ' aria-current="step"' : ''}><b>${i + 1}</b><span>${v.spec.short ?? v.spec.title}</span><small>${i === cur ? t.here : v.seen ? t.seen : ''}</small></button></li>`).join('');
    open(map);
  }

  map.addEventListener('click', (e) => {
    const go = e.target.closest('[data-go]');
    if (!go) { return; }
    opener = null;
    map.close();
    show(Number(go.dataset.go));
    $('h2', views[cur].el).focus({ preventScroll: true });
  });

  trail.innerHTML = views.map((v, i) => `<button type="button" aria-label="${i + 1}. ${(v.spec.short ?? v.spec.title).replace(/"/g, '&quot;')}"></button>`).join('');
  $$('button', trail).forEach((b, i) => b.addEventListener('click', () => show(i)));
  back.addEventListener('click', backward);
  next.addEventListener('click', forward);
  $('#open-map').addEventListener('click', openMap);
  below.addEventListener('click', () => views[cur].el.scrollBy({ top: views[cur].el.clientHeight * 0.8, behavior: reduced.matches ? 'auto' : 'smooth' }));
  for (const v of views) { v.el.addEventListener('scroll', cue, { passive: true }); }

  $('main').addEventListener('click', (e) => {
    const v = views[cur];
    if (e.target.closest('[data-more]')) { openPanel(v); return; }
    const opens = e.target.closest('[data-open]');
    if (opens) { openPanel(v, opens.dataset.open); return; }
    const act = e.target.closest('[data-do]');
    if (!act) { return; }
    const name = act.dataset.do;
    if (v.spec.actions?.[name]) { v.spec.actions[name](v.state, act.dataset.value); }
    else if (name === 'reset') { v.state = structuredClone(v.spec.state ?? {}); }
    draw(v);
  });

  document.addEventListener('keydown', (e) => {
    if (panel.open || map.open || e.metaKey || e.ctrlKey || e.altKey) { return; }
    if (e.target.matches('input, textarea, select')) { return; }
    const svgButton = e.target instanceof SVGElement && e.target.matches('[data-do], [data-open]');
    if (svgButton && (e.key === 'Enter' || e.key === ' ')) {
      e.preventDefault();
      e.target.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    }
    else if (e.key === 'ArrowRight' || e.key === 'PageDown') { e.preventDefault(); forward(); }
    else if (e.key === 'ArrowLeft' || e.key === 'PageUp') { e.preventDefault(); backward(); }
    else if (e.key === 'Home') { e.preventDefault(); show(0); }
    else if (e.key === 'End') { e.preventDefault(); show(views.length - 1); }
    else if (e.key.toLowerCase() === 'm') { openMap(); }
  });

  let touch = null;
  $('main').addEventListener('touchstart', (e) => { touch = [e.touches[0].clientX, e.touches[0].clientY]; }, { passive: true });
  $('main').addEventListener('touchend', (e) => {
    if (!touch) { return; }
    const dx = e.changedTouches[0].clientX - touch[0];
    const dy = e.changedTouches[0].clientY - touch[1];
    touch = null;
    if (Math.abs(dx) > 60 && Math.abs(dx) > 2 * Math.abs(dy)) { (dx < 0 ? forward : backward)(); }
  }, { passive: true });

  const root = document.documentElement;
  const remember = (v) => {
    try { localStorage.setItem('illustrate-theme', v); }
    catch {}
  };
  try {
    const saved = localStorage.getItem('illustrate-theme');
    if (saved) { root.dataset.theme = saved; }
  }
  catch {}
  $('#theme').addEventListener('click', () => {
    const dark = root.dataset.theme ? root.dataset.theme === 'dark' : matchMedia('(prefers-color-scheme: dark)').matches;
    root.dataset.theme = dark ? 'light' : 'dark';
    remember(root.dataset.theme);
  });

  const fromHash = () => views.findIndex(v => `#${v.spec.id}` === location.hash);
  addEventListener('hashchange', () => { const i = fromHash(); if (i >= 0 && i !== cur) { show(i, { push: false }); } });
  const redraw = () => { const v = views[cur]; if (reduced.matches) { v.step = maxStep(v); } draw(v); };
  narrow.addEventListener('change', redraw);
  reduced.addEventListener('change', redraw);
  new ResizeObserver(() => { keepLegible($('svg', views[cur].el)); cue(); }).observe($('main'));
  show(Math.max(0, fromHash()));
}
