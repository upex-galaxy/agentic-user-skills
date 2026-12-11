// Example of the kit's `timeline` component, in four screens. Every fact here is invented.
// Contract: references/kit.md.
import { timeline } from 'illustrate/kit';

export default {
  lang: 'en',
  preset: 'concept',
  look: 'editorial',
  title: 'Timeline: events over time',
  source: 'Invented example: names and numbers describe no real system.',
  screens: [
    {
      id: 'five',
      role: 'metaphor',
      title: 'A release in five moments',
      say: 'Left to right in time.',
      bot: 'a quick note so the page feels like a chat',
      ...timeline({ label: 'A release timeline', events: [{ when: 'Mon', text: 'Plan the change' }, { when: 'Tue', text: 'Build it' }, { when: 'Wed', text: 'Test with a small group' }, { when: 'Thu', text: 'Ship to everyone' }, { when: 'Fri', text: 'Review how it went' }] }),
    },
    {
      id: 'three',
      role: 'rule',
      title: 'Three phases',
      say: 'Short and clear.',
      bot: 'a quick note so the page feels like a chat',
      ...timeline({ label: 'Three phases', events: [{ when: 'Q1', text: 'Discover' }, { when: 'Q2', text: 'Build' }, { when: 'Q3', text: 'Launch' }] }),
    },
    {
      id: 'long',
      role: 'case',
      title: 'Long text wraps on every event',
      say: 'Alternating above and below.',
      bot: 'a quick note so the page feels like a chat',
      ...timeline({ label: 'Events with long text', events: [{ when: '09:00', text: 'The alert fires and the on-call engineer wakes up' }, { when: '09:12', text: 'The rollback starts after the team agrees on the plan' }, { when: '09:30', text: 'Traffic is healthy again' }] }),
    },
    {
      id: 'icons',
      role: 'limit',
      title: 'Years work as labels too',
      say: 'Any short text fits.',
      bot: 'a quick note so the page feels like a chat',
      ...timeline({ label: 'Company years', events: [{ when: '2021', text: 'Founded' }, { when: '2023', text: 'First big client' }, { when: '2025', text: 'Ten people' }, { when: '2026', text: 'New product' }] }),
    },
  ],
};
