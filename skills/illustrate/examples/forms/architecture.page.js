// Starting page of the `architecture` form (system structure). Replace every text with your own, in one language, and set lang to match.
// Every fact here is invented. Contract: references/kit.md and references/page-js.md.
import { compare, contain, flow, layered, links, nodes, scene, sequence } from 'illustrate/kit';

export default {
  lang: 'en',
  preset: 'system',
  look: 'developer',
  title: 'The checkout architecture',
  source: 'Invented example: names and numbers describe no real system.',
  screens: [
    {
      id: 'overview',
      role: 'overview',
      short: 'The big picture',
      eyebrow: 'Overview',
      title: 'Two zones: public and private',
      say: 'Only the gateway is public.',
      bot: ['the dashed box is the private zone', 'nothing outside it can reach the store'],
      draw: (ctx) => {
        const L = layered(['browser', 'gateway', 'orders', 'store'], [['browser', 'gateway'], ['gateway', 'orders'], ['orders', 'store']], { w: 96, h: 68, gapRank: 52, maxW: ctx.narrow ? 336 : undefined });
        return scene('A browser reaches a private zone through one gateway', L.bounds, `${contain(L, ['orders', 'store'], { label: 'Private zone' })}${nodes(L, { browser: { text: 'Browser', icon: 'laptop' }, gateway: { text: 'Gateway', icon: 'gateway' }, orders: { text: 'Orders', icon: 'gear' }, store: { text: 'Store', icon: 'db' } })}${links(L, { cls: 'ln-acc' })}`, 28);
      },
    },
    {
      id: 'parts',
      role: 'parts',
      short: 'The parts',
      eyebrow: 'Parts',
      title: 'Each part has one owner',
      say: 'Who to call at night.',
      bot: 'when something breaks you want to know who owns it',
      ...flow({ label: 'Parts and their owners', walk: 'light', nodes: [{ id: 'gateway', sub: 'platform' }, { id: 'orders', sub: 'shop team' }, { id: 'store', sub: 'data team' }] }),
    },
    {
      id: 'flow',
      role: 'flow',
      short: 'The flow',
      eyebrow: 'Flow',
      title: 'One order, message by message',
      say: 'The store answers last.',
      bot: ['read it top to bottom', 'each arrow is one call'],
      ...sequence({ label: 'An order across the gateway, orders and store', actors: ['browser', 'gateway', 'orders', 'store'], messages: [{ from: 'browser', to: 'gateway', text: 'Place order' }, { from: 'gateway', to: 'orders', text: 'Check token' }, { from: 'orders', to: 'store', text: 'Save' }, { from: 'store', to: 'browser', text: 'Receipt', reply: true }] }),
    },
    {
      id: 'tradeoff',
      role: 'tradeoff',
      short: 'The trade-off',
      eyebrow: 'Trade-off',
      title: 'Private zones cost a hop',
      say: 'Safer, a little slower.',
      bot: 'one more hop adds a few milliseconds and removes a whole class of attacks',
      ...compare({ label: 'Open store and private store', options: [{ name: 'Open', points: ['Fewer hops', 'Exposed to the web'] }, { name: 'Private', points: ['One more hop', 'Reachable only inside'], pick: true }] }),
    },
  ],
};
