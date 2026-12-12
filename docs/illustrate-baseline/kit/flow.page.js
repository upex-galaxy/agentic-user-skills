// Phase 5 rebuild of the baseline topic with the upgraded skill: forms, kit components, the same screens and facts.
// Compare with ../flow.page.js (written with the skill as it was at 17b3995). Every fact here is invented.
import { compare, flow, map } from 'illustrate/kit';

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
      say: 'Follow the line from the browser to the receipt.',
      bot: ['hey! a checkout feels like one click but it is a relay race', 'watch the line because it never goes back, it only moves forward'],
      ...flow({ label: 'A request moves from the browser through a gateway and an order service to a store', nodes: [{ id: 'browser', icon: 'laptop' }, { id: 'gateway', icon: 'gateway' }, { id: 'orders', icon: 'gear' }, { id: 'store', icon: 'db' }] }),
    },
    {
      id: 'parts',
      role: 'parts',
      short: 'The parts',
      eyebrow: 'Parts',
      title: 'Each stop does exactly one job',
      say: 'Four stops, four jobs.',
      bot: 'nobody does two jobs here, so when something breaks you know which door to knock on',
      ...map({ label: 'The checkout and the job of each stop', hub: { text: 'Checkout', icon: 'rocket' }, regions: [{ text: 'Gateway', sub: 'checks token' }, { text: 'Orders', sub: 'prices cart' }, { text: 'Store', sub: 'saves order' }] }),
    },
    {
      id: 'flow',
      role: 'flow',
      short: 'The flow',
      eyebrow: 'Flow',
      title: 'The order is saved before the email is sent',
      say: 'Slow work waits in a queue.',
      bot: ['the email is slow so it does not block you', 'the queue is just a to-do list the mail worker reads later'],
      ...flow({ label: 'The order service saves to the store, then queues a message for the mail worker', nodes: ['orders', { id: 'store', icon: 'db' }, { id: 'queue', icon: 'queue', accent: true }, { id: 'mail', icon: 'bell' }], edges: [['orders', 'store'], ['orders', 'queue'], ['queue', 'mail']] }),
    },
    {
      id: 'tradeoff',
      role: 'tradeoff',
      short: 'The trade-off',
      eyebrow: 'Trade-off',
      title: 'A queue buys speed and costs certainty',
      say: 'What we gain, what it costs.',
      bot: 'the price of being fast is that the email can arrive a few seconds late, so tell the customer that',
      check: {
        prompt: 'The mail worker is down for an hour. What happens to new orders?',
        options: [
          { label: 'They fail at checkout', ok: false, feedback: 'No: the order is saved before the email step.' },
          { label: 'They succeed and the emails wait', ok: true, feedback: 'Right: the queue holds each message until the worker is back.' },
        ],
      },
      ...compare({ label: 'Checkout without and with a queue', options: [{ name: 'Gain', points: ['0.4 s instead of 2.5 s'], pick: true }, { name: 'Cost', points: ['Email up to 5 s later'] }] }),
    },
  ],
};
