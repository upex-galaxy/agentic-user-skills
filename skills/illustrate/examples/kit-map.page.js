// Example of the kit's `map` component, in four screens. Every fact here is invented.
// Contract: references/kit.md.
import { map } from 'illustrate/kit';

export default {
  lang: 'en',
  preset: 'concept',
  look: 'playful',
  title: 'Map: many parts, one whole',
  source: 'Invented example: names and numbers describe no real system.',
  screens: [
    {
      id: 'hub',
      role: 'metaphor',
      title: 'One platform, five areas',
      say: 'Each area has one owner.',
      bot: 'a quick note so the page feels like a chat',
      ...map({ label: 'A platform and its five areas', hub: { text: 'Platform', icon: 'layers' }, regions: [{ text: 'Auth', icon: 'key' }, { text: 'Billing', icon: 'db' }, { text: 'Search', icon: 'search' }, { text: 'Mail', icon: 'bell' }, { text: 'Reports', icon: 'file' }] }),
    },
    {
      id: 'three',
      role: 'rule',
      title: 'Three areas',
      say: 'A triangle around the hub.',
      bot: 'a quick note so the page feels like a chat',
      ...map({ label: 'A team and three areas', hub: 'Team', regions: ['Design', 'Build', 'Care'] }),
    },
    {
      id: 'six',
      role: 'case',
      title: 'Six areas with a small line',
      say: 'Subtitles stay short.',
      bot: 'a quick note so the page feels like a chat',
      ...map({ label: 'A product and six areas', hub: { text: 'Product', sub: 'one roadmap' }, regions: [{ text: 'Web', sub: 'public' }, { text: 'App', sub: 'phones' }, { text: 'API', sub: 'partners' }, { text: 'Data', sub: 'reports' }, { text: 'Ops', sub: 'servers' }, { text: 'Care', sub: 'support' }] }),
    },
    {
      id: 'two',
      role: 'limit',
      title: 'Two areas also work',
      say: 'Keep maps wide, not deep.',
      bot: 'a quick note so the page feels like a chat',
      ...map({ label: 'A shop and two areas', hub: 'Shop', regions: ['Online', 'In person'] }),
    },
  ],
};
