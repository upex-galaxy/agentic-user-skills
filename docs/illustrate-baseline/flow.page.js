// Phase 0 baseline, topic 1 of 3 (a flow): written the way an agent writes a page with the illustrate skill at 17b3995.
// Frozen on purpose: phase 5 rebuilds this topic with the kit and compares. Every fact here is invented.

const svg = (label, body, h = 290) => `<svg viewBox="0 0 360 ${h}" role="group" aria-label="${label}">${body}</svg>`;
const rect = (x, y, w, h, cls = 'box', r = 12) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" class="${cls}"/>`;
const text = (x, y, s, cls = '') => `<text x="${x}" y="${y}" class="${cls}">${s}</text>`;
const icon = (id, x, y, size, color = 'ink') => `<use href="#i-${id}" x="${x}" y="${y}" width="${size}" height="${size}" color="var(--${color})"/>`;
const dot = (x, y, r, cls) => `<circle cx="${x}" cy="${y}" r="${r}" class="${cls}"/>`;

export default {
  lang: 'en',
  preset: 'system',
  look: 'developer',
  title: 'The path of a checkout',
  source: 'Invented example: the services, queue and numbers describe no real system.',
  screens: [
    {
      id: 'overview',
      role: 'overview',
      short: 'The big picture',
      eyebrow: 'Overview',
      title: 'One click crosses four stops',
      say: 'Follow the dot from the browser to the receipt.',
      bot: ['hey! a checkout feels like one click but it is a relay race', 'watch the dot because it never goes back, it only moves forward'],
      steps: 3,
      draw: () => svg('A request moves from the browser through a gateway and an order service to a database', `
        ${rect(8, 110, 70, 70)}${icon('person', 24, 120, 38, 'acc')}${text(43, 168, 'Browser', 's')}
        ${rect(98, 110, 70, 70)}${icon('shield', 114, 120, 38)}${text(133, 168, 'Gateway', 's')}
        ${rect(188, 110, 70, 70)}${icon('gear', 204, 120, 38)}${text(223, 168, 'Orders', 's')}
        ${rect(278, 110, 70, 70)}${icon('db', 294, 120, 38)}${text(313, 168, 'Store', 's')}
        <path id="route" class="ln dash flow" d="M78 145H98M168 145H188M258 145H278"/>
        <g data-step="1"><path class="ln-acc" data-draw data-ms="500" d="M78 145H98"/></g>
        <g data-step="2"><path class="ln-acc" data-draw data-ms="500" d="M168 145H188"/></g>
        <g data-step="3"><path class="ln-acc" data-draw data-ms="500" d="M258 145H278"/>${icon('check', 300, 70, 26, 'ok')}</g>
        <g data-travel="route" data-ms="1800">${dot(0, 0, 8, 'fill-acc')}</g>`),
      more: '<p>This is a <b>request path</b>: every stop owns one job. The browser asks, the gateway checks who you are, the order service decides, the store remembers.</p>',
    },
    {
      id: 'parts',
      role: 'parts',
      short: 'The parts',
      eyebrow: 'Parts',
      title: 'Each stop does exactly one job',
      say: 'Tap a stop to see its job.',
      bot: 'nobody does two jobs here, so when something breaks you know which door to knock on',
      state: { pick: 'gateway' },
      actions: { pick: (s, v) => { s.pick = v; } },
      controls: ctx => ['gateway', 'orders', 'store'].map(k => ({ do: 'pick', value: k, label: k, pressed: ctx.state.pick === k })),
      draw: (ctx) => {
        const jobs = { gateway: ['Checks the token', 'Rejects strangers'], orders: ['Prices the cart', 'Creates the order'], store: ['Saves the order', 'Never decides'] };
        const [a, b] = jobs[ctx.state.pick];
        const at = { gateway: 40, orders: 140, store: 240 }[ctx.state.pick];
        return svg('Three stops and the job of the selected one', `
          ${rect(20, 40, 90, 80, ctx.state.pick === 'gateway' ? 'soft' : 'box')}${icon('shield', 48, 52, 34)}${text(65, 108, 'Gateway', 's')}
          ${rect(135, 40, 90, 80, ctx.state.pick === 'orders' ? 'soft' : 'box')}${icon('gear', 163, 52, 34)}${text(180, 108, 'Orders', 's')}
          ${rect(250, 40, 90, 80, ctx.state.pick === 'store' ? 'soft' : 'box')}${icon('db', 278, 52, 34)}${text(295, 108, 'Store', 's')}
          <g data-anim="rise">${rect(at - 20 + 30, 150, 150, 90, 'card-fill')}${text(at + 85, 190, a, 'b')}${text(at + 85, 216, b, 's')}</g>`);
      },
      out: ctx => `Job of ${ctx.state.pick}`,
    },
    {
      id: 'flow',
      role: 'flow',
      short: 'The flow',
      eyebrow: 'Flow',
      title: 'The order is saved before the email is sent',
      say: 'Slow work waits in a queue.',
      bot: ['the email is slow so it does not block you', 'the queue is just a to-do list the mail worker reads later'],
      steps: 2,
      draw: () => svg('The order service saves to the store, then puts a message in a queue that a mail worker reads', `
        ${rect(16, 30, 100, 56)}${text(66, 64, 'Orders', 'b')}
        ${rect(244, 30, 100, 56)}${text(294, 64, 'Store', 'b')}
        <path id="save" class="ln-acc" data-draw data-ms="600" d="M116 58H244"/>
        <g data-step="1">${rect(16, 150, 100, 56, 'soft')}${text(66, 184, 'Queue', 'b')}<path class="ln" data-draw data-ms="500" d="M66 86V150"/><g data-travel="save" data-ms="900">${dot(0, 0, 7, 'fill-acc')}</g></g>
        <g data-step="2">${rect(244, 150, 100, 56)}${icon('bell', 270, 156, 22, 'acc')}${text(294, 196, 'Mail', 'b')}<path class="ln" data-draw data-ms="500" d="M116 178H244"/></g>
        ${text(180, 262, 'Customer sees success first', 's')}`),
      more: '<p>If the mail worker is down, orders still succeed. The queue keeps the message until the worker returns.</p>',
    },
    {
      id: 'tradeoff',
      role: 'tradeoff',
      short: 'The trade-off',
      eyebrow: 'Trade-off',
      title: 'A queue buys speed and costs certainty',
      say: 'Pick what you want to learn first.',
      bot: 'the price of being fast is that the email can arrive a few seconds late, so tell the customer that',
      state: { view: 'gain' },
      actions: { view: (s, v) => { s.view = v; } },
      controls: ctx => [{ do: 'view', value: 'gain', label: 'What we gain', pressed: ctx.state.view === 'gain' }, { do: 'view', value: 'cost', label: 'What it costs', pressed: ctx.state.view === 'cost' }],
      draw: ctx => svg('Two bars comparing what the queue gains and what it costs', `
        ${text(180, 40, ctx.state.view === 'gain' ? 'Checkout time' : 'Email delay', 'b')}
        ${rect(40, 70, 280, 34, 'box', 8)}${rect(40, 70, ctx.state.view === 'gain' ? 70 : 250, 34, 'fill-acc', 8)}
        ${text(180, 130, ctx.state.view === 'gain' ? '0.4 s instead of 2.5 s' : 'up to 5 s later', 's')}
        <g data-anim="pop">${icon(ctx.state.view === 'gain' ? 'rocket' : 'clock', 150, 160, 60, ctx.state.view === 'gain' ? 'ok' : 'warn')}</g>`),
      check: {
        prompt: 'The mail worker is down for an hour. What happens to new orders?',
        options: [
          { label: 'They fail at checkout', ok: false, feedback: 'No: the order is saved before the email step.' },
          { label: 'They succeed and the emails wait', ok: true, feedback: 'Right: the queue holds each message until the worker is back.' },
        ],
      },
    },
  ],
};
