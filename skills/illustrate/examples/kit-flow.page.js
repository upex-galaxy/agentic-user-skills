// Example of the kit's `flow` component, in four screens. Every fact here is invented.
// Contract: references/kit.md.
import { flow } from 'illustrate/kit';
import { layeredDagre } from 'illustrate/kit/dagre';

export default {
  lang: 'en',
  preset: 'concept',
  look: 'developer',
  title: 'Flow: things moving through parts',
  source: 'Invented example: names and numbers describe no real system.',
  screens: [
    {
      id: 'line',
      role: 'metaphor',
      title: 'A request crosses four stops',
      say: 'Follow it to the store.',
      bot: 'a quick note so the page feels like a chat',
      ...flow({ label: 'A request goes from the browser to the store', nodes: [{ id: 'browser', icon: 'laptop' }, { id: 'gateway', icon: 'gateway' }, { id: 'orders', icon: 'gear' }, { id: 'store', icon: 'db' }] }),
    },
    {
      id: 'branch',
      role: 'rule',
      title: 'The slow work waits in a queue',
      say: 'The mail leaves later.',
      bot: 'a quick note so the page feels like a chat',
      ...flow({ label: 'Orders save to the store and queue a mail', nodes: ['orders', { id: 'store', icon: 'db' }, { id: 'queue', icon: 'queue', accent: true }, { id: 'mail', icon: 'bell' }], edges: [['orders', 'store'], ['orders', 'queue'], ['queue', 'mail']] }),
    },
    {
      id: 'down',
      role: 'case',
      title: 'Top to bottom reads like a list',
      say: 'Same data, other direction.',
      bot: 'a quick note so the page feels like a chat',
      ...flow({ label: 'Three stops from top to bottom', dir: 'down', nodes: ['plan', 'build', 'ship'] }),
    },
    {
      id: 'big',
      role: 'limit',
      title: 'Bigger graphs go to dagre',
      say: 'Nine nodes, crossing edges.',
      bot: 'a quick note so the page feels like a chat',
      ...flow({ label: 'A graph of nine services', layout: layeredDagre, w: 80, h: 48, nodes: ['web', 'api', 'auth', 'cart', 'pay', 'mail', 'db', 'queue', 'bank'], edges: [['web', 'api'], ['api', 'auth'], ['api', 'cart'], ['cart', 'pay'], ['pay', 'bank'], ['pay', 'queue'], ['queue', 'mail'], ['cart', 'db'], ['auth', 'db']] }),
    },
  ],
};
