// Starting page of the `timeline` form (concept structure). Replace every text with your own, in one language, and set lang to match.
// Every fact here is invented. Contract: references/kit.md and references/page-js.md.
import { steps, timeline } from 'illustrate/kit';

export default {
  lang: 'en',
  preset: 'concept',
  look: 'editorial',
  title: 'A release week',
  source: 'Invented example: names and numbers describe no real system.',
  screens: [
    {
      id: 'week',
      role: 'metaphor',
      short: 'The week',
      eyebrow: 'Metaphor',
      title: 'A release is a week with five days',
      say: 'Left to right in time.',
      bot: ['think of a release as a week and not a button', 'each day has one job'],
      ...timeline({ label: 'A release week', events: [{ when: 'Mon', text: 'Plan the change' }, { when: 'Tue', text: 'Build it' }, { when: 'Wed', text: 'Test with a small group' }, { when: 'Thu', text: 'Ship to everyone' }, { when: 'Fri', text: 'Review how it went' }] }),
    },
    {
      id: 'rule',
      role: 'rule',
      short: 'The rule',
      eyebrow: 'Rule',
      title: 'Never ship on a Friday',
      say: 'Two quiet days follow.',
      bot: 'shipping late in the week leaves nobody to watch it',
      ...timeline({ label: 'Ship early, watch for two days', events: [{ when: 'Wed', text: 'Ship' }, { when: 'Thu', text: 'Watch' }, { when: 'Fri', text: 'Fix and rest' }] }),
    },
    {
      id: 'case',
      role: 'case',
      short: 'The case',
      eyebrow: 'Case',
      title: 'The Friday that went wrong',
      say: 'Minutes matter in an incident.',
      bot: ['this one really happened to a friend', 'the fix took until Sunday'],
      ...timeline({ label: 'An incident that started on a Friday', events: [{ when: '16:00', text: 'The release goes out' }, { when: '16:20', text: 'Errors start to climb' }, { when: '17:00', text: 'Nobody is online to roll back' }, { when: 'Sun', text: 'The fix is live' }] }),
    },
    {
      id: 'limit',
      role: 'limit',
      short: 'The limit',
      eyebrow: 'Limit',
      title: 'Small fixes can ship any day',
      say: 'Risk decides, not the calendar.',
      bot: 'a typo fix is not a release so use your head',
      ...steps({ label: 'How to decide', items: ['Is it a small, safe change?', 'Can you roll it back in minutes?', 'Then ship it'] }),
    },
  ],
};
