// The same topic as docs/illustrate-baseline/flow.page.js, drawn with the kit: the page states data, the kit places and draws.
// Contract: references/kit.md. Every fact here is invented.
import { callout, chip, grid, label, layered, links, nodes, scene, textWidth } from 'illustrate/kit';

const W = 336; // widest drawing allowed on a phone, minus padding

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
      bot: ['hey! a checkout feels like one click but it is a relay race', 'watch the line because it never goes back, it only moves forward'],
      steps: 3,
      draw: (ctx) => {
        const L = layered(['browser', 'gateway', 'orders', 'store'], [['browser', 'gateway'], ['gateway', 'orders'], ['orders', 'store']], { w: 96, h: 76, gapRank: 64, maxW: ctx.narrow ? W : undefined });
        return scene('A request moves from the browser through a gateway and an order service to a store', L.bounds, `
          ${nodes(L, { browser: { text: 'Browser', icon: 'laptop' }, gateway: { text: 'Gateway', icon: 'gateway' }, orders: { text: 'Orders', icon: 'gear' }, store: { text: 'Store', icon: 'db' } })}
          ${links(L, { cls: 'ln-acc', draw: true, each: (_, i) => ({ step: i + 1 }) })}`);
      },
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
        const jobs = { gateway: 'Checks the token', orders: 'Prices the cart', store: 'Saves the order' };
        const L = grid(['gateway', 'orders', 'store'], { cols: ctx.narrow ? 1 : 3, w: 96, h: 72, gap: 24, x: 0, y: 0 });
        const pick = L.rects[ctx.state.pick];
        const note = { x: 0, y: L.bounds.h + 28, w: Math.max(L.bounds.w, textWidth(jobs[ctx.state.pick]) + 40), h: 44 };
        return scene('Three stops and the job of the selected one', { ...L.bounds, h: note.y + note.h }, `
          ${nodes(L, { gateway: { text: 'Gateway', icon: 'vpn' }, orders: { text: 'Orders', icon: 'gear' }, store: { text: 'Store', icon: 'db' } }, { cls: 'box' })}
          ${nodes({ rects: { [ctx.state.pick]: pick } }, { [ctx.state.pick]: { text: ctx.state.pick[0].toUpperCase() + ctx.state.pick.slice(1), cls: 'soft' } })}
          ${callout(note, jobs[ctx.state.pick], { tail: [pick.x + pick.w / 2, pick.y + pick.h], anim: 'rise' })}`);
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
      draw: (ctx) => {
        const L = layered(['orders', 'store', 'queue', 'mail'], [['orders', 'store'], ['orders', 'queue'], ['queue', 'mail']], { w: 96, h: 64, gapRank: 52, maxW: ctx.narrow ? W : undefined });
        return scene('The order service saves to the store, then puts a message in a queue that a mail worker reads', L.bounds, `
          ${nodes(L, { orders: 'Orders', store: { text: 'Store', icon: 'db' }, queue: { text: 'Queue', icon: 'queue', cls: 'soft', step: 1 }, mail: { text: 'Mail', icon: 'bell', step: 2 } })}
          ${links(L, { cls: 'ln-acc', draw: true, each: ([, b]) => (b === 'store' ? {} : { step: b === 'queue' ? 1 : 2 }) })}
          ${chip(L.bounds.x + L.bounds.w / 2, L.bounds.y + L.bounds.h + 24, 'Customer sees success first')}`);
      },
      more: '<p>If the mail worker is down, orders still succeed. The queue keeps the message until the worker returns.</p>',
    },
    {
      id: 'tradeoff',
      role: 'tradeoff',
      short: 'The trade-off',
      eyebrow: 'Trade-off',
      title: 'A queue buys speed and costs certainty',
      say: 'Pick the side you want to read.',
      bot: 'the price of being fast is that the email can arrive a few seconds late, so tell the customer that',
      state: { view: 'gain' },
      actions: { view: (s, v) => { s.view = v; } },
      controls: ctx => [{ do: 'view', value: 'gain', label: 'What we gain', pressed: ctx.state.view === 'gain' }, { do: 'view', value: 'cost', label: 'What it costs', pressed: ctx.state.view === 'cost' }],
      draw: ctx => scene('A note on what the queue gains or costs', { x: 0, y: 0, w: 300, h: 110 }, `
        ${callout({ x: 0, y: 0, w: 300, h: 70 }, ctx.state.view === 'gain' ? ['Checkout takes 0.4 s', 'instead of 2.5 s'] : ['The email can arrive', 'up to 5 s later'], { anim: 'pop', cls: ctx.state.view === 'gain' ? 'soft' : 'card-fill' })}
        ${label(150, 104, ctx.state.view === 'gain' ? 'Speed' : 'Certainty', { cls: 's' })}`),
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
