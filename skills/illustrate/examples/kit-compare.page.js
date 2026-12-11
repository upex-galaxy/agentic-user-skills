// Example of the kit's `compare` component, in four screens. Every fact here is invented.
// Contract: references/kit.md.
import { compare } from 'illustrate/kit';

export default {
  lang: 'en',
  preset: 'concept',
  look: 'mentor',
  title: 'Compare: a choice between options',
  source: 'Invented example: names and numbers describe no real system.',
  screens: [
    {
      id: 'three',
      role: 'metaphor',
      title: 'Three ways to ask for data',
      say: 'Each is best at one thing.',
      bot: 'a quick note so the page feels like a chat',
      ...compare({ label: 'REST, GraphQL and gRPC compared', options: [{ name: 'REST', points: ['Simple', 'Cached by the web'] }, { name: 'GraphQL', points: ['Client picks fields', 'More moving parts'], pick: true }, { name: 'gRPC', points: ['Fast', 'Needs tooling'] }] }),
    },
    {
      id: 'two',
      role: 'rule',
      title: 'Two options get wider cards',
      say: 'Before and after.',
      bot: 'a quick note so the page feels like a chat',
      ...compare({ label: 'Before and after the queue', options: [{ name: 'Before', points: ['Checkout takes 2.5 s', 'Mail failure breaks orders'] }, { name: 'After', points: ['Checkout takes 0.4 s', 'Mail waits in a queue'], pick: true }] }),
    },
    {
      id: 'long',
      role: 'case',
      title: 'Long points wrap inside the card',
      say: 'No text leaves its card.',
      bot: 'a quick note so the page feels like a chat',
      ...compare({ label: 'Two options with long points', options: [{ name: 'Build it', points: ['We control every detail of the product'] }, { name: 'Buy it', points: ['We ship this quarter instead of next year'], pick: true }] }),
    },
    {
      id: 'icons',
      role: 'limit',
      title: 'An icon can mark an option',
      say: 'Pick wins over icon.',
      bot: 'a quick note so the page feels like a chat',
      ...compare({ label: 'Cloud or office server', options: [{ name: 'Cloud', icon: 'cloud', points: ['Scales fast'] }, { name: 'Office', icon: 'server', points: ['Full control'] }] }),
    },
  ],
};
