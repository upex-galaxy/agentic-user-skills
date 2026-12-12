// Starting page of the `flow` form (system structure). Replace every text with your own, in one language, and set lang to match.
// Every fact here is invented. Contract: references/kit.md and references/page-js.md.
import { compare, flow, map } from 'illustrate/kit';

export default {
  lang: 'en',
  preset: 'system',
  look: 'developer',
  title: 'The path of a checkout',
  source: 'Invented example: names and numbers describe no real system.',
  screens: [
    {
      id: 'overview',
      role: 'overview',
      short: 'The big picture',
      eyebrow: 'Overview',
      title: 'One click crosses four stops',
      say: 'Follow the request.',
      bot: ['hey! a checkout feels like one click but it is a relay race', 'watch where the line goes next'],
      ...flow({ label: 'A request goes from the browser to the store', nodes: [{ id: 'browser', icon: 'laptop' }, { id: 'gateway', icon: 'gateway' }, { id: 'orders', icon: 'gear' }, { id: 'store', icon: 'db' }] }),
    },
    {
      id: 'parts',
      role: 'parts',
      short: 'The parts',
      eyebrow: 'Parts',
      title: 'Each stop does one job',
      say: 'Four stops, four owners.',
      bot: 'nobody does two jobs here so you know which door to knock on',
      ...map({ label: 'The checkout and its four stops', hub: { text: 'Checkout', icon: 'rocket' }, regions: [{ text: 'Gateway', sub: 'who' }, { text: 'Orders', sub: 'what' }, { text: 'Store', sub: 'keep' }, { text: 'Mail', sub: 'tell' }] }),
    },
    {
      id: 'flow',
      role: 'flow',
      short: 'The flow',
      eyebrow: 'Flow',
      title: 'The order is saved before the mail',
      say: 'Slow work waits in a queue.',
      bot: ['the mail is slow so it does not block you', 'the queue is a to-do list the mail worker reads later'],
      ...flow({ label: 'Orders save to the store and queue a mail', walk: 'light', nodes: ['orders', { id: 'store', icon: 'db' }, { id: 'queue', icon: 'queue', accent: true }, { id: 'mail', icon: 'bell' }], edges: [['orders', 'store'], ['orders', 'queue'], ['queue', 'mail']] }),
    },
    {
      id: 'tradeoff',
      role: 'tradeoff',
      short: 'The trade-off',
      eyebrow: 'Trade-off',
      title: 'A queue buys speed and costs certainty',
      say: 'Two sides of one choice.',
      bot: 'the price of speed is a mail that can arrive a few seconds late',
      ...compare({ label: 'Checkout without and with a queue', options: [{ name: 'No queue', points: ['2.5 s checkout', 'Mail failure breaks orders'] }, { name: 'Queue', points: ['0.4 s checkout', 'Mail can be late'], pick: true }] }),
    },
  ],
};
