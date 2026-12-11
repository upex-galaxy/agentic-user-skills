// Example of the kit's motion pieces: token, focus, morph (a persistent stage across screens), queue and evaluate.
// Every screen draws the same three keyed nodes in a 360 x 260 drawing, so moving from one screen to the next slides the
// same nodes to their new places. Every fact here is invented. Contract: references/kit.md.
import { connect, createRegistry, edge, evaluate, focus, morph, node, queue, scene, token } from 'illustrate/kit';

const BOX = { x: 0, y: 0, w: 336, h: 236 };
const spot = (y) => {
  const rects = { client: { x: 0, y, w: 96, h: 60 }, api: { x: 120, y, w: 96, h: 60 }, store: { x: 240, y, w: 96, h: 60 } };
  const reg = createRegistry();
  reg.addAll(rects);
  const wire = (a, b) => edge(connect(reg, a, b, { gap: 4 }).pts, { cls: 'ln-acc' });
  return { rects, wire };
};
const NAMES = { client: 'Client', api: 'API', store: 'Store' };
const nodesAt = (rects, wrap = (_id, html) => html) => Object.entries(rects).map(([id, r]) => wrap(id, morph(id, node(r, { text: NAMES[id], icon: { client: 'laptop', api: 'gateway', store: 'db' }[id], cls: id === 'api' ? 'soft' : 'box' })))).join('');

export default {
  lang: 'en',
  preset: 'concept',
  look: 'developer',
  title: 'Motion with the kit',
  source: 'Invented example: names and numbers describe no real system.',
  screens: [
    {
      id: 'token',
      role: 'metaphor',
      short: 'A packet travels',
      eyebrow: 'Token',
      title: 'One request crosses all three',
      say: 'Watch the packet.',
      bot: 'the packet is the request itself and it goes over the top so you can see it pass the api',
      draw: () => {
        const { rects, wire } = spot(120);
        return scene('A request packet travels from the client over the API to the store', BOX, `${wire('client', 'api')}${wire('api', 'store')}${nodesAt(rects)}${token([[48, 120], [48, 60], [288, 60], [288, 120]], { id: 'route', label: 'A-17', ms: 2400, delay: 300 })}`);
      },
    },
    {
      id: 'queue',
      role: 'rule',
      short: 'The queue fills',
      eyebrow: 'Queue and morph',
      title: 'Slow work waits in line',
      say: 'The nodes slid up. Jobs queue.',
      bot: 'same three boxes as before but they moved up to make room for the queue',
      steps: 3,
      draw: () => {
        const { rects, wire } = spot(0);
        return scene('The three nodes moved up and a queue of three jobs fills below', BOX, `${wire('client', 'api')}${wire('api', 'store')}${nodesAt(rects)}${queue({ x: 0, y: 110, w: 336, h: 40 }, { items: ['J1', 'J2', 'J3'], slots: 6, step: 1, label: 'waiting' })}`);
      },
    },
    {
      id: 'rules',
      role: 'case',
      short: 'Rules run',
      eyebrow: 'Evaluate',
      title: 'Each rule runs in order',
      say: 'Two pass, one stops it.',
      bot: 'rules are checked top to bottom and the last row is the verdict',
      steps: 3,
      draw: () => {
        const { rects } = spot(0);
        return scene('Three rules are checked in order and the request is refused', BOX, `${nodesAt(rects)}${evaluate({ x: 0, y: 96, w: 336 }, { step: 1, rows: [{ text: 'Token is valid', pass: true }, { text: 'Under the rate limit', pass: true }], verdict: { text: 'Refused: no payment key', pass: false } })}`);
      },
    },
    {
      id: 'focus',
      role: 'limit',
      short: 'A spotlight',
      eyebrow: 'Focus',
      title: 'Look at one stop at a time',
      say: 'The light walks left to right.',
      bot: 'the dim ones are still there but the spotlight shows you the one that matters now',
      steps: 2,
      draw: () => {
        const { rects, wire } = spot(120);
        return scene('A spotlight moves across the client, the API and the store', BOX, `${wire('client', 'api')}${wire('api', 'store')}${nodesAt(rects, (id, html) => focus({ client: 0, api: 1, store: 2 }[id], html))}`);
      },
    },
  ],
};
