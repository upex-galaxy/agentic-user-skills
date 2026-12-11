// Starting page of the `map` form (system structure). Replace every text with your own, in one language, and set lang to match.
// Every fact here is invented. Contract: references/kit.md and references/page-js.md.
import { compare, flow, map } from 'illustrate/kit';

export default {
  lang: 'en',
  preset: 'system',
  look: 'mentor',
  title: 'A platform and its areas',
  source: 'Invented example: names and numbers describe no real system.',
  screens: [
    {
      id: 'overview',
      role: 'overview',
      short: 'The territory',
      eyebrow: 'Overview',
      title: 'One platform, five areas',
      say: 'Each area has one owner.',
      bot: ['think of it as a city with five districts', 'you can visit any one without the others'],
      ...map({ label: 'A platform and its five areas', hub: { text: 'Platform', icon: 'layers' }, regions: [{ text: 'Auth', icon: 'key' }, { text: 'Billing', icon: 'db' }, { text: 'Search', icon: 'search' }, { text: 'Mail', icon: 'bell' }, { text: 'Reports', icon: 'file' }] }),
    },
    {
      id: 'parts',
      role: 'parts',
      short: 'The areas',
      eyebrow: 'Parts',
      title: 'Each area has a promise',
      say: 'What it gives the others.',
      bot: 'a short promise per area is easier to remember than a long list',
      ...map({ label: 'The same areas with their promise', hub: 'Platform', regions: [{ text: 'Auth', sub: 'who you are' }, { text: 'Billing', sub: 'who pays' }, { text: 'Search', sub: 'find it' }] }),
    },
    {
      id: 'flow',
      role: 'flow',
      short: 'How they talk',
      eyebrow: 'Flow',
      title: 'Areas talk in one direction',
      say: 'Follow the arrows.',
      bot: 'arrows only go one way so a change in billing never breaks search',
      ...flow({ label: 'Auth feeds billing and search', nodes: ['auth', 'billing', 'search', 'reports'], edges: [['auth', 'billing'], ['auth', 'search'], ['billing', 'reports'], ['search', 'reports']] }),
    },
    {
      id: 'tradeoff',
      role: 'tradeoff',
      short: 'The cost',
      eyebrow: 'Trade-off',
      title: 'Many areas cost coordination',
      say: 'Small teams, more talking.',
      bot: 'more areas means more handoffs and that is the price',
      ...compare({ label: 'One big team and five small teams', options: [{ name: 'One team', points: ['Easy to talk', 'Slow to grow'] }, { name: 'Five teams', points: ['Fast to grow', 'More handoffs'], pick: true }] }),
    },
  ],
};
