// One script for every page of the release-demo example app: course data, the fake session and the shared header.
// Nothing here touches the network; state lives in localStorage so it works from file://.
const COURSES = [
  { id: 'pruebas-software', title: 'Pruebas de software desde cero', level: 'Principiante', hours: 24, price: 49, hue: 252, blurb: 'Aprende a diseñar casos de prueba, encontrar errores y reportarlos con claridad.', lessons: ['Qué es probar software', 'Casos de prueba y datos', 'Reportes de errores', 'Pruebas exploratorias', 'Proyecto final'] },
  { id: 'automatizacion-web', title: 'Automatización de pruebas web', level: 'Intermedio', hours: 32, price: 79, hue: 190, blurb: 'Automatiza flujos reales de un sitio web y mantenlos estables en el tiempo.', lessons: ['Selectores estables', 'Esperas y sincronización', 'Pruebas en paralelo', 'Integración continua'] },
  { id: 'api-testing', title: 'Pruebas de API paso a paso', level: 'Intermedio', hours: 18, price: 59, hue: 150, blurb: 'Verifica contratos, errores y seguridad básica de una API REST.', lessons: ['Métodos y códigos de estado', 'Contratos y esquemas', 'Autenticación', 'Datos de prueba'] },
  { id: 'calidad-agil', title: 'Calidad en equipos ágiles', level: 'Avanzado', hours: 12, price: 39, hue: 20, blurb: 'Lleva la calidad a cada etapa del ciclo de entrega junto a tu equipo.', lessons: ['Criterios de aceptación', 'Pruebas en cada sprint', 'Métricas útiles'] },
];

const STORE = { session: 'cursa.session', enrolled: 'cursa.enrolled' };
const PAYMENT_MS = 3000;

const read = (key, fallback) => {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  }
  catch {
    return fallback;
  }
};
const save = (key, value) => localStorage.setItem(key, JSON.stringify(value));
const courseById = id => COURSES.find(c => c.id === id);
const thumbStyle = c => (`background: linear-gradient(135deg, hsl(${c.hue}, 80%, 62%), hsl(${(c.hue + 40) % 360}, 75%, 42%));`);

function el(tag, props, ...children) {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(props || {})) {
    if (k === 'class') { node.className = v; }
    else if (k === 'text') { node.textContent = v; }
    else if (k.startsWith('on')) { node.addEventListener(k.slice(2), v); }
    else { node.setAttribute(k, v); }
  }
  for (const child of children) { node.append(child); }
  return node;
}

function renderHeader(active) {
  const header = document.getElementById('app-header');
  const session = read(STORE.session, null);
  const link = (href, text, testid, key) => el('a', { href, text, 'data-testid': testid, 'class': key === active ? 'active' : '' });
  const chip = session
    ? el('div', { 'class': 'user-chip', 'data-testid': 'user-chip' }, el('span', { class: 'avatar', text: session.name.charAt(0).toUpperCase() }), el('span', { text: `Hola, ${session.name}` }))
    : el('a', { 'href': 'login.html', 'class': 'user-chip', 'text': 'Iniciar sesión', 'data-testid': 'nav-login' });
  header.className = 'topbar';
  header.append(
    el('a', { href: 'courses.html', class: 'brand' }, el('span', { class: 'brand-mark' }), el('span', { text: 'Cursa' })),
    el('nav', { class: 'nav' }, link('courses.html', 'Cursos', 'nav-courses', 'courses'), link('mis-cursos.html', 'Mis cursos', 'nav-my-courses', 'mine')),
    chip,
  );
}

function courseCard(c) {
  return el('a', { 'class': 'card', 'href': `course.html?id=${c.id}`, 'data-testid': `course-card-${c.id}` }, el('div', { class: 'thumb', style: thumbStyle(c) }), el('div', { class: 'card-body' }, el('span', { class: 'tag', text: c.level }), el('h3', { text: c.title }), el('div', { class: 'meta' }, el('span', { text: `${c.hours} horas` }), el('span', { text: `${c.lessons.length} módulos` })), el('span', { class: 'price', text: `$${c.price}` })),
  );
}

function initLogin() {
  const form = document.querySelector('[data-testid="login-form"]');
  const error = document.querySelector('[data-testid="login-error"]');
  form.addEventListener('submit', (event) => {
    event.preventDefault();
    const email = form.elements.email.value.trim();
    const password = form.elements.password.value;
    if (!email || !password) {
      error.textContent = 'Escribe tu correo y tu contraseña.';
      error.hidden = false;
      return;
    }
    const name = email.split('@')[0].replace(/^./, ch => ch.toUpperCase());
    save(STORE.session, { email, name });
    location.href = 'courses.html';
  });
}

function initCourses() {
  const grid = document.querySelector('[data-testid="course-grid"]');
  const search = document.querySelector('[data-testid="course-search"]');
  const draw = () => {
    const q = search.value.trim().toLowerCase();
    grid.replaceChildren(...COURSES.filter(c => !q || c.title.toLowerCase().includes(q)).map(courseCard));
  };
  search.addEventListener('input', draw);
  draw();
}

function initCourse() {
  const course = courseById(new URLSearchParams(location.search).get('id')) || COURSES[0];
  const enrolled = () => read(STORE.enrolled, []).includes(course.id);
  document.title = `${course.title} - Cursa`;
  document.querySelector('[data-testid="course-title"]').textContent = course.title;
  document.querySelector('[data-testid="course-blurb"]').textContent = course.blurb;
  document.querySelector('[data-testid="course-lessons"]').replaceChildren(...course.lessons.map(l => el('li', { text: l })));
  document.querySelector('[data-testid="course-price"]').textContent = `$${course.price}`;
  document.querySelector('[data-testid="course-meta"]').textContent = `${course.level} · ${course.hours} horas`;
  const button = document.querySelector('[data-testid="enroll-button"]');
  const banner = document.querySelector('[data-testid="enroll-success"]');
  const refresh = () => {
    button.disabled = enrolled();
    button.textContent = enrolled() ? 'Ya estás matriculado' : 'Matricularme';
  };
  refresh();

  const close = () => document.querySelector('[data-testid="enroll-modal"]')?.closest('.scrim').remove();
  const open = () => {
    const confirm = el('button', { 'class': 'btn', 'type': 'button', 'text': 'Confirmar matrícula', 'data-testid': 'enroll-confirm' });
    const cancel = el('button', { 'class': 'btn ghost', 'type': 'button', 'text': 'Cancelar', 'data-testid': 'enroll-cancel', 'onclick': close });
    const body = el('div', { 'class': 'modal', 'role': 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'modal-title', 'data-testid': 'enroll-modal' }, el('h2', { id: 'modal-title', text: 'Confirma tu matrícula' }), el('p', { text: course.title }), el('div', { class: 'summary' }, el('span', { text: 'Total a pagar' }), el('span', { text: `$${course.price}` })), el('div', { class: 'actions' }, cancel, confirm));
    const scrim = el('div', { class: 'scrim' }, body);
    document.body.append(scrim);
    requestAnimationFrame(() => scrim.classList.add('open'));
    confirm.addEventListener('click', () => {
      body.replaceChildren(
        el('h2', { text: 'Un momento' }),
        el('div', { 'class': 'processing', 'data-testid': 'payment-processing' }, el('span', { class: 'spinner' }), el('span', { text: 'Procesando pago...' })),
        el('p', { text: 'No cierres esta ventana.' }),
      );
      setTimeout(() => {
        save(STORE.enrolled, [...read(STORE.enrolled, []), course.id]);
        close();
        banner.hidden = false;
        refresh();
      }, PAYMENT_MS);
    });
  };
  button.addEventListener('click', open);
}

function initMine() {
  const list = document.querySelector('[data-testid="my-courses"]');
  const mine = read(STORE.enrolled, []).map(courseById).filter(Boolean);
  if (!mine.length) {
    list.replaceChildren(el('div', { 'class': 'empty', 'data-testid': 'my-courses-empty', 'text': 'Aún no estás matriculado en ningún curso.' }));
    return;
  }
  list.replaceChildren(...mine.map(c => el('div', { 'class': 'row', 'data-testid': `my-course-${c.id}` }, el('div', { class: 'thumb', style: thumbStyle(c) }), el('div', { class: 'grow' }, el('h3', { text: c.title }), el('div', { class: 'meta' }, el('span', { text: c.level }), el('span', { text: `${c.hours} horas` })), el('div', { class: 'progress' }, el('i'))), el('a', { 'class': 'btn', 'href': `course.html?id=${c.id}`, 'text': 'Empezar curso', 'data-testid': `start-${c.id}` }))));
}

const page = document.body.dataset.page;
renderHeader(page);
({ login: initLogin, courses: initCourses, course: initCourse, mine: initMine })[page]?.();
