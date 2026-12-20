// HUD layer of the Lumen look: everything it adds is decoration or a second way to drive what the engine already does.
// It reads the engine's DOM (the active screen, the steps that are revealed) and presses the engine's own buttons.

const SVG_NS = 'http://www.w3.org/2000/svg';
const FLOWING = '.ln-acc, .ln-ok, .ln-bad, .ln';
/** Keys that leave the guided tour and the voice running. */
const PASSIVE_KEYS = new Set(['p', 'v', 't', 'b', 'shift', 'control', 'alt', 'meta', 'tab']);

export function hud(t, lang) {
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => [...el.querySelectorAll(s)];
  const make = (tag, cls, html = '') => {
    const el = document.createElement(tag);
    el.className = cls;
    el.innerHTML = html;
    return el;
  };
  const root = document.documentElement;
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const narrow = matchMedia('(max-width: 820px)');
  const screens = $$('.screen');
  const title = sec => $(':is(h1, h2)', sec)?.textContent ?? '';
  const two = n => String(n).padStart(2, '0');
  let active = $('.screen.active') ?? screens[0];
  let touring = false;

  // ---------- room ----------
  const room = make('div', 'lumen-room', '<canvas></canvas><div class="lumen-floor"></div>');
  room.setAttribute('aria-hidden', 'true');
  document.body.prepend(room);
  const scan = make('div', 'lumen-scan');
  scan.setAttribute('aria-hidden', 'true');
  const telemetry = make('div', 'lumen-telemetry');
  telemetry.setAttribute('aria-hidden', 'true');
  document.body.append(scan, telemetry);

  const canvas = $('canvas', room);
  const pen = canvas.getContext('2d');
  const pointer = { x: 0, y: 0 };
  const dust = Array.from({ length: 70 }, () => ({ x: Math.random(), y: Math.random(), z: 0.25 + Math.random() * 0.75 }));

  function paintDust(now) {
    const w = canvas.clientWidth;
    const h = canvas.clientHeight;
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
    }
    pen.clearRect(0, 0, w, h);
    pen.fillStyle = getComputedStyle(root).getPropertyValue('--acc').trim().startsWith('#') ? getComputedStyle(root).getPropertyValue('--acc') : getComputedStyle(telemetry).color;
    for (const d of dust) {
      const x = ((d.x + now * 0.000006 * d.z) % 1) * w + pointer.x * 18 * d.z;
      const y = (((d.y - now * 0.000009 * d.z) % 1) + 1) % 1 * h + pointer.y * 18 * d.z;
      pen.globalAlpha = 0.16 + d.z * 0.34;
      pen.fillRect(x, y, d.z * 2.4, d.z * 2.4);
    }
  }

  // ---------- projection frame around every stage ----------
  screens.forEach((sec, i) => {
    const stage = $('.stage', sec);
    const caption = make('div', 'lumen-caption', `<span><i></i>${t.hudProjection} <b>${two(i + 1)}</b></span><span></span>`);
    caption.lastElementChild.textContent = $('.eyebrow', sec)?.lastChild?.textContent?.trim() || title(sec);
    const parts = [caption, ...['tl', 'tr', 'bl', 'br'].map(c => make('span', `lumen-corner ${c}`)), make('div', 'lumen-sweep'), make('div', 'lumen-base'), make('div', 'lumen-reticle')];
    parts.forEach(p => p.setAttribute('aria-hidden', 'true'));
    stage.prepend(...parts);
    const log = make('ol', 'lumen-log');
    log.setAttribute('aria-hidden', 'true');
    log.hidden = !$('.art [data-step], .art [data-lit]', sec);
    $('.art', sec).after(log);

    stage.addEventListener('pointermove', (e) => {
      if (reduced.matches || narrow.matches || stage.classList.contains('full')) { return; }
      const r = stage.getBoundingClientRect();
      stage.style.setProperty('--ry', `${((e.clientX - r.left) / r.width - 0.5) * 3.2}deg`);
      stage.style.setProperty('--rx', `${(0.5 - (e.clientY - r.top) / r.height) * 2.6}deg`);
    });
    stage.addEventListener('pointerleave', () => {
      stage.style.removeProperty('--rx');
      stage.style.removeProperty('--ry');
    });
  });
  addEventListener('pointermove', (e) => {
    pointer.x = e.clientX / innerWidth - 0.5;
    pointer.y = e.clientY / innerHeight - 0.5;
  }, { passive: true });

  // ---------- energy along the wires ----------
  let sparks = [];
  function wireSparks() {
    sparks = [];
    const svg = $('.art svg', active);
    if (!svg || reduced.matches) { return; }
    $$('.lumen-spark', svg).forEach(s => s.remove());
    const travelled = new Set($$('[data-travel]', svg).map(e => e.dataset.travel));
    $$(FLOWING, svg).forEach((path, i) => {
      if (path.classList.contains('dash') || travelled.has(path.id) || !path.getTotalLength) { return; }
      const length = path.getTotalLength();
      if (length < 24) { return; }
      const dot = document.createElementNS(SVG_NS, 'circle');
      dot.setAttribute('class', 'lumen-spark');
      dot.setAttribute('r', '3');
      dot.setAttribute('aria-hidden', 'true');
      path.after(dot);
      sparks.push({ path, dot, length, phase: (i * 0.23) % 1 });
    });
  }

  function frame(now) {
    if (!document.hidden && !reduced.matches) {
      paintDust(now);
      for (const s of sparks) {
        const p = s.path.getPointAtLength(((now / (s.length * 9) + s.phase) % 1) * s.length);
        s.dot.setAttribute('cx', p.x);
        s.dot.setAttribute('cy', p.y);
      }
    }
    requestAnimationFrame(frame);
  }

  // ---------- reticle and log: what the last step revealed ----------
  let fresh = [];
  let lockTimer = 0;
  let hideTimer = 0;

  function lockOn() {
    const els = fresh.filter(e => e.isConnected && active.contains(e));
    fresh = [];
    if (!els.length) { return; }
    const log = $('.lumen-log', active);
    for (const el of els) {
      const words = $$('text', el).map(x => x.textContent.trim()).filter(Boolean).slice(0, 3).join(' · ');
      if (words && log.lastElementChild?.textContent !== words) {
        const li = document.createElement('li');
        li.textContent = words;
        log.append(li);
      }
    }
    while (log.children.length > 2) { log.firstElementChild.remove(); }

    const stage = $('.stage', active);
    const reticle = $('.lumen-reticle', stage);
    const boxes = els.filter(e => $('rect, text', e)).map(e => e.getBoundingClientRect()).filter(r => r.width > 4 && r.height > 4);
    if (!boxes.length || reduced.matches) { return; }
    const s = stage.getBoundingClientRect();
    const left = Math.min(...boxes.map(r => r.left)) - s.left;
    const top = Math.min(...boxes.map(r => r.top)) - s.top;
    reticle.style.transform = `translate(${left}px, ${top}px)`;
    reticle.style.width = `${Math.max(...boxes.map(r => r.right)) - s.left - left}px`;
    reticle.style.height = `${Math.max(...boxes.map(r => r.bottom)) - s.top - top}px`;
    reticle.classList.add('on');
    clearTimeout(hideTimer);
    hideTimer = setTimeout(() => reticle.classList.remove('on'), 1500);
  }

  function report() {
    const i = screens.indexOf(active);
    const steps = new Set($$('.art [data-step]', active).map(e => Number(e.dataset.step)));
    const done = new Set($$('.art [data-step]:not(.wait)', active).map(e => Number(e.dataset.step)));
    const stepLine = steps.size ? `${t.hudStep} <b>${two(done.size)}/${two(steps.size)}</b><br>` : '';
    telemetry.innerHTML = `${t.hudScreen} <b>${two(i + 1)}/${two(screens.length)}</b><br>${stepLine}${touring ? t.hudTouring : t.hudManual}`;
  }

  // ---------- the guide types, and speaks when asked ----------
  let typing = 0;
  function type(sec) {
    cancelAnimationFrame(typing);
    for (const done of $$('.bot-bubble[data-full]')) { done.textContent = done.dataset.full; }
    const bubbles = $$('.bot-bubble', sec).filter(b => !b.childElementCount);
    if (reduced.matches || !bubbles.length) { return; }
    for (const b of bubbles) { b.dataset.full = b.textContent; }
    const total = bubbles.reduce((n, b) => n + b.dataset.full.length, 0);
    let start;
    const tick = (now) => {
      start ??= now;
      let left = Math.floor((now - start) / 14);
      for (const b of bubbles) {
        const shown = Math.max(0, Math.min(b.dataset.full.length, left));
        left -= b.dataset.full.length;
        const rest = document.createElement('span');
        rest.className = 'lumen-rest';
        rest.textContent = b.dataset.full.slice(shown);
        b.replaceChildren(b.dataset.full.slice(0, shown), rest);
      }
      if ((now - start) / 14 < total) { typing = requestAnimationFrame(tick); }
      else {
        for (const b of bubbles) { b.textContent = b.dataset.full; }
      }
    };
    typing = requestAnimationFrame(tick);
  }

  const voice = globalThis.speechSynthesis;
  let speaking = false;
  let talking = false;
  function hush() {
    talking = false;
    voice?.cancel();
    $$('.bot-avatar').forEach(a => a.classList.remove('talking'));
  }
  function say(sec) {
    hush();
    if (!speaking || !voice) { return; }
    const lines = [title(sec), ...$$('.bot-bubble', sec).map(b => b.dataset.full ?? b.textContent)];
    const u = new SpeechSynthesisUtterance(lines.join('. '));
    u.lang = lang === 'es' ? 'es-US' : 'en-US';
    u.voice = voice.getVoices().find(v => v.lang.startsWith(u.lang)) ?? voice.getVoices().find(v => v.lang.startsWith(lang)) ?? null;
    const avatar = $('.bot-avatar', sec);
    talking = true;
    avatar?.classList.add('talking');
    u.onend = u.onerror = () => {
      talking = false;
      avatar?.classList.remove('talking');
    };
    voice.speak(u);
  }

  // ---------- guided tour: presses Next on a clock ----------
  let tourTimer = 0;
  const next = $('#next');
  const tourLabel = (mark, word) => `${mark} <span class="lumen-word">${word}</span> <kbd>P</kbd>`;
  const tourBtn = make('button', 'btn sm', tourLabel('▶', t.hudTour));
  tourBtn.setAttribute('aria-label', t.hudTourKey);
  tourBtn.type = 'button';
  const voiceBtn = make('button', 'btn sm ghost lumen-hide-narrow', `${t.hudVoice} <kbd>V</kbd>`);
  voiceBtn.type = 'button';
  voiceBtn.setAttribute('aria-pressed', 'false');
  voiceBtn.hidden = !voice;
  $('#open-map').before(tourBtn, voiceBtn);

  function stopTour() {
    if (!touring) { return; }
    touring = false;
    clearTimeout(tourTimer);
    delete root.dataset.tour;
    tourBtn.innerHTML = tourLabel('▶', t.hudTour);
    tourBtn.setAttribute('aria-pressed', 'false');
    report();
  }
  function advance() {
    if (!touring) { return; }
    if (talking) {
      tourTimer = setTimeout(advance, 500);
      return;
    }
    if (next.disabled) {
      stopTour();
      return;
    }
    const before = active;
    next.click();
    setTimeout(() => {
      if (touring) { tourTimer = setTimeout(advance, active === before ? 1700 : 3600); }
    }, 0);
  }
  function toggleTour() {
    if (touring) {
      stopTour();
      return;
    }
    touring = true;
    root.dataset.tour = 'on';
    tourBtn.innerHTML = tourLabel('❚❚', t.hudStop);
    tourBtn.setAttribute('aria-pressed', 'true');
    tourBtn.blur();
    if (next.disabled) { $('.trail button')?.click(); }
    else { $('[data-do="replay"]', active)?.click(); }
    report();
    say(active);
    tourTimer = setTimeout(advance, 2200);
  }
  function toggleVoice() {
    if (!voice) { return; }
    speaking = !speaking;
    voiceBtn.setAttribute('aria-pressed', String(speaking));
    say(active);
  }
  tourBtn.addEventListener('click', toggleTour);
  voiceBtn.addEventListener('click', toggleVoice);
  document.addEventListener('keydown', (e) => {
    if (e.metaKey || e.ctrlKey || e.altKey) { return; }
    const k = e.key.toLowerCase();
    if (k === 'p') { toggleTour(); }
    else if (k === 'v') { toggleVoice(); }
    else if (!PASSIVE_KEYS.has(k)) { stopTour(); }
  });
  for (const type_ of ['wheel', 'touchstart']) { addEventListener(type_, stopTour, { passive: true }); }
  $('main').addEventListener('pointerdown', stopTour);
  $('.dock-hint')?.prepend(`P ${t.hudTour.toLowerCase()} · `);
  $('.key-list')?.insertAdjacentHTML('afterbegin', [['P', t.hudTourKey], ['V', t.hudVoiceKey]].map(([k, d]) => `<div class="key-row"><span>${d}</span><span class="key-combo"><kbd>${k}</kbd></span></div>`).join(''));

  // ---------- follow the engine ----------
  function enter(sec) {
    active = sec;
    const log = $('.lumen-log', sec);
    log.replaceChildren();
    $('.lumen-reticle', sec).classList.remove('on');
    wireSparks();
    type(sec);
    say(sec);
    report();
  }

  const had = (value, name) => (value ?? '').split(' ').includes(name);
  new MutationObserver((records) => {
    let stepped = false;
    for (const r of records) {
      const el = r.target;
      if (r.type === 'childList') {
        if (el.classList?.contains('art') && active.contains(el)) { wireSparks(); }
        continue;
      }
      if (el.classList.contains('screen')) {
        if (el.classList.contains('active') && el !== active) { enter(el); }
        continue;
      }
      const revealed = (el.dataset.step !== undefined && had(r.oldValue, 'wait') && !el.classList.contains('wait'))
        || (el.dataset.lit !== undefined && !had(r.oldValue, 'now') && el.classList.contains('now'));
      if (revealed) {
        fresh.push(el);
        stepped = true;
      }
    }
    if (stepped) {
      clearTimeout(lockTimer);
      lockTimer = setTimeout(() => {
        lockOn();
        report();
      }, 460);
    }
  }).observe($('main'), { subtree: true, childList: true, attributes: true, attributeFilter: ['class'], attributeOldValue: true });

  // ---------- boot ----------
  if (!reduced.matches) {
    const boot = make('div', 'lumen-boot', '<div class="rings"><i></i><i></i><i></i></div><p></p>');
    boot.setAttribute('aria-hidden', 'true');
    $('p', boot).textContent = t.hudBoot;
    document.body.append(boot);
    const drop = () => boot.remove();
    setTimeout(drop, 1400);
    addEventListener('keydown', drop, { once: true });
    addEventListener('pointerdown', drop, { once: true });
  }

  enter(active);
  requestAnimationFrame(frame);
}
