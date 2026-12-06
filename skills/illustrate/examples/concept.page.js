// Starting page of the concept preset, and its worked example. Every fact here is invented.
// Replace every text with your own, in one language, and set lang to match.
// Contract: references/page-js.md in the illustrate skill.

const svg = (ctx, label, body, h = 290) => `<svg viewBox="0 0 360 ${h}" role="group" aria-label="${label}">${body}</svg>`;
const rect = (x, y, w, h, cls = 'box', r = 12) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" class="${cls}"/>`;
const text = (x, y, s, cls = '') => `<text x="${x}" y="${y}" class="${cls}">${s}</text>`;
const icon = (id, x, y, size, color = 'ink') => `<use href="#i-${id}" x="${x}" y="${y}" width="${size}" height="${size}" color="var(--${color})"/>`;
const dot = (x, y, r, cls) => `<circle cx="${x}" cy="${y}" r="${r}" class="${cls}"/>`;

/** The character of the page: the lift, with its call button. Every screen reuses it. */
const lift = (x, y, lit) => `${rect(x, y, 110, 190)}${rect(x + 14, y + 24, 82, 166, lit ? 'soft' : 'box', 4)}<path class="ln" d="M${x + 55} ${y + 24}v166"/>${dot(x + 55, y + 12, 5, lit ? 'fill-acc' : 'box')}`;
const button = (x, y, lit, act) => `<g${act ? ` data-do="${act}" aria-label="Botón del ascensor"` : ''}>${dot(x, y, 34, lit ? 'soft' : 'box')}${dot(x, y, 13, 'fill-acc')}</g>`;

export default {
  lang: 'es',
  preset: 'concept',
  look: 'mentor',
  title: 'Idempotencia',
  source: 'Ejemplo inventado: el ascensor, el recibo y sus números no describen ningún sistema real.',
  screens: [
    {
      id: 'ascensor',
      role: 'metaphor',
      short: 'El ascensor',
      eyebrow: 'Con manzanas',
      title: 'Pulsar cinco veces llama un solo ascensor',
      say: 'Pulsa el botón y mira los contadores.',
      bot: [
        'Todos hacemos esto cuando tenemos apuro: apretamos el botón mil veces.',
        'Fíjate a la derecha: las pulsaciones suben, pero llamadas siempre queda en 1.',
      ],
      state: { presses: 0 },
      actions: { press: (s) => { s.presses++; } },
      controls: () => [{ do: 'press', label: 'Pulsar botón' }, { do: 'reset', label: 'Reiniciar' }],
      draw: ctx => svg(ctx, 'Un ascensor y su botón, con dos contadores', `
        ${lift(20, 50, ctx.state.presses > 0)}
        <g data-anim="${ctx.state.presses ? 'pulse' : 'none'}">${button(205, 140, ctx.state.presses > 0, 'press')}</g>
        ${text(300, 90, ctx.state.presses, 'big')}${text(300, 122, 'pulsaciones', 's')}
        ${text(300, 190, ctx.state.presses ? 1 : 0, 'big ok')}${text(300, 222, 'llamadas', 's')}
        ${ctx.state.presses ? `<g data-anim="slide-r"><path class="ln-acc" data-draw data-ms="450" d="M168 140h-32"/>${text(205, 204, 'ya viene', 'acc b')}</g>` : ''}`),
      out: ctx => (ctx.state.presses > 1 ? 'Repetir no cambia nada.' : ''),
    },
    {
      id: 'regla',
      role: 'rule',
      short: 'La regla',
      eyebrow: 'La regla',
      title: 'Una vez o muchas, el mismo resultado',
      bot: 'Esa es toda la idea de la idempotencia: da igual si pasa una vez o tres, el resultado final no se mueve.',
      steps: 2,
      draw: ctx => svg(ctx, 'Una petición y tres peticiones repetidas terminan en el mismo estado', `
        <g data-anim="pop">${icon('hand', 20, 30, 56, 'acc')}${text(48, 112, '1 vez', 's')}</g>
        <path class="ln-acc" data-draw data-ms="650" d="M96 60h130"/>
        <g data-anim="zoom" data-delay="350">${icon('check', 250, 30, 60, 'ok')}${text(280, 112, 'llamado', 'b')}</g>
        <g data-step="1">${icon('hand', 8, 160, 40, 'acc')}${icon('hand', 30, 176, 40, 'acc')}${icon('hand', 52, 192, 40, 'acc')}${text(52, 262, '3 veces', 's')}<path class="ln-acc" data-draw data-ms="650" d="M108 196h118"/></g>
        <g data-step="2">${icon('check', 250, 166, 60, 'ok')}${text(280, 250, 'llamado', 'b')}${text(280, 274, 'igual', 'ok')}</g>`),
      more: '<p>Una operación es <b>idempotente</b> cuando repetirla deja el sistema igual que hacerla una vez.</p><p>Habla del estado que queda, no de la respuesta: la segunda vez puede contestar «ya estaba».</p>',
    },
    {
      id: 'cobro',
      role: 'case',
      short: 'El caso real',
      eyebrow: 'Software',
      title: 'Reintentar sin cobrar dos veces',
      say: 'Cada intento lleva llave.',
      bot: [
        'Si se corta el Wi-Fi justo al pagar, tu app reintenta mandar el cobro.',
        'Como viaja con la misma llave A-17, el banco ve que ya pasó y no te cobra doble.',
      ],
      state: { sent: 1 },
      actions: { send: (s) => { s.sent++; } },
      controls: () => [{ do: 'send', label: 'Reintentar' }, { do: 'reset', label: 'Reiniciar' }],
      draw: ctx => svg(ctx, 'Un teléfono envía un cobro con una llave a un servidor que guarda un solo recibo', `
        ${rect(16, 40, 84, 130)}${icon('person', 36, 62, 44, 'acc')}${text(58, 148, 'tú', 's')}
        <path id="wire" class="ln dash flow" d="M104 105H246"/>
        ${rect(250, 40, 94, 130, ctx.state.sent ? 'soft' : 'box')}${icon('db', 275, 62, 44)}${text(297, 148, 'banco', 's')}
        <g data-travel="wire" data-ms="950">${rect(-30, -15, 60, 30, 'soft', 8)}${text(0, 5, 'A-17', 'b mono')}</g>
        <g data-open="llave" aria-label="Qué es la llave">${rect(104, 190, 152, 46, 'box', 23)}${icon('key', 116, 199, 28, 'acc')}${text(196, 219, 'llave A-17', 'b')}</g>
        ${text(94, 274, `envíos: ${ctx.state.sent}`, 'b')}${text(266, 274, 'cobros: 1', 'b ok')}`),
      out: ctx => (ctx.state.sent > 1 ? 'Ya existe: no cobra.' : ''),
      panels: { llave: '<h2>La llave de idempotencia</h2><p>Un código que el cliente crea <b>una vez por intento de compra</b> y repite en cada reintento.</p><p>El servidor la guarda junto al resultado. Si vuelve, devuelve ese resultado sin cobrar.</p>' },
      more: '<h2>El orden importa</h2><ol><li>Guardar la llave y el cobro en la misma transacción.</li><li>Si la llave ya existe, contestar con el recibo guardado.</li><li>Dos compras distintas usan dos llaves distintas.</li></ol>',
    },
    {
      id: 'limite',
      role: 'limit',
      short: 'La excepción',
      eyebrow: 'Cuidado',
      title: 'Sumar no es idempotente',
      say: 'Compara las dos órdenes.',
      bot: 'Aquí está la trampa clásica: «ir al 5» siempre te deja en el 5, pero «subir uno» te manda cada vez más arriba.',
      state: { floor: 2, times: 0, mode: '' },
      actions: {
        goto: (s) => { s.floor = 5; s.times++; s.mode = 'goto'; },
        up: (s) => { s.floor++; s.times++; s.mode = 'up'; },
      },
      controls: () => [{ do: 'goto', label: 'Ir al 5' }, { do: 'up', label: 'Subir uno' }, { do: 'reset', label: 'Reiniciar' }],
      draw: ctx => svg(ctx, 'El indicador de piso del ascensor', `
        ${lift(40, 50, ctx.state.times > 0)}
        <g data-anim="${ctx.state.mode === 'up' ? 'shake' : 'pop'}">${rect(200, 70, 130, 130, 'soft')}${text(265, 150, ctx.state.floor, 'big')}${text(265, 232, 'piso', 's')}</g>
        ${text(180, 272, `órdenes: ${ctx.state.times}`, 's')}`),
      out: 'Repite cada una.',
      check: {
        prompt: 'Si la red reintenta «transferir +10» tres veces sin llave, qué pasa?',
        options: [
          { label: 'Transfiere 10 una sola vez', ok: false, feedback: 'Sumar cambia el saldo en cada intento: saldrían 30.' },
          { label: 'Transfiere 30 en total', ok: true, feedback: 'Sumar no es idempotente; por eso cada intento necesita su llave.' },
        ],
      },
      more: '<p>«Ir al 5» nombra el destino: repetirla no mueve nada. «Subir uno» nombra un cambio: cada repetición suma.</p><p>Al diseñar una petición, di el estado que quieres, o manda una llave.</p>',
    },
    {
      id: 'resumen',
      short: 'Para llevar',
      eyebrow: 'Para llevar',
      title: 'Antes de reintentar, hazte una pregunta',
      bot: 'Regla de bolsillo para llevarte: si repetir cambia el estado, ponle una llave antes de reintentar.',
      steps: 1,
      draw: ctx => svg(ctx, 'La pregunta y sus dos caminos', `
        <g data-anim="pop">${rect(60, 16, 240, 62, 'soft')}${text(180, 53, 'Repetir cambia algo?', 'b')}</g>
        <path class="ln" data-draw data-ms="600" d="M140 78 90 130M220 78l50 52"/>
        <g data-anim="rise" data-delay="250">${icon('check', 66, 136, 48, 'ok')}${text(90, 214, 'no', 'b')}${text(90, 240, 'reintenta', 's')}</g>
        <g data-step="1">${icon('cross', 246, 136, 48, 'bad')}${text(270, 214, 'sí', 'b')}${text(270, 240, 'pon una llave', 's')}</g>`),
    },
  ],
};
