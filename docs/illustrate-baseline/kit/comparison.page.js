// Phase 5 rebuild of the baseline topic with the upgraded skill: forms, kit components, the same screens and facts.
// Compare with ../comparison.page.js (written with the skill as it was at 17b3995). Every fact here is invented.
import { compare, flow } from 'illustrate/kit';

export default {
  lang: 'en',
  preset: 'pitch',
  look: 'mentor',
  title: 'REST, GraphQL or gRPC?',
  source: 'Invented example: the scores are illustrative, not a benchmark.',
  screens: [
    {
      id: 'problem',
      role: 'problem',
      short: 'The problem',
      eyebrow: 'Problem',
      title: 'Our mobile app asks for too much data',
      say: 'Every screen downloads fields it never shows.',
      bot: ['the app fetches a whole profile just to show a name', 'that wastes battery and time, so we need a better way to ask'],
      ...flow({ label: 'A phone receives 40 fields but shows only 3', nodes: [{ id: 'app', text: 'App', icon: 'phone' }, { id: 'data', text: '40 fields', icon: 'api', accent: true }], edges: [['data', 'app']] }),
    },
    {
      id: 'idea',
      role: 'idea',
      short: 'Three ways',
      eyebrow: 'Options',
      title: 'Three styles of asking for data',
      say: 'Each is best at one thing.',
      bot: 'think of it as three ways to order food: the set menu, the custom order and the express counter',
      ...compare({ label: 'REST, GraphQL and gRPC compared', options: [{ name: 'REST', points: ['Simple, cached by the web'] }, { name: 'GraphQL', points: ['Client picks the fields'] }, { name: 'gRPC', points: ['Fast between services'] }] }),
    },
    {
      id: 'proof',
      role: 'proof',
      short: 'The scores',
      eyebrow: 'Proof',
      title: 'No style wins on every axis',
      say: 'Rough scores out of five.',
      bot: ['each one is best at something', 'so the real question is which axis hurts you most'],
      ...compare({ label: 'Ease, flexibility and speed for the three styles', options: [{ name: 'REST', points: ['Easy 5, flexible 3', 'Fast 4'] }, { name: 'GraphQL', points: ['Easy 3, flexible 5', 'Fast 3'] }, { name: 'gRPC', points: ['Easy 2, flexible 4', 'Fast 5'] }] }),
    },
    {
      id: 'decision',
      role: 'decision',
      short: 'The decision',
      eyebrow: 'Decision',
      title: 'Choose by the pain you feel today',
      say: 'Our pain is over-fetching.',
      bot: 'we are hurting on flexible reads so GraphQL on the app side and REST everywhere else is the calm choice',
      check: {
        prompt: 'Two backend services call each other thousands of times a second. What fits best?',
        options: [
          { label: 'gRPC, for speed between services', ok: true, feedback: 'Yes: the speed axis matters most for internal, high-volume calls.' },
          { label: 'GraphQL, for flexible fields', ok: false, feedback: 'Flexibility helps clients, not two services that already agree on fields.' },
        ],
      },
      ...compare({ label: 'GraphQL for the app, REST for public endpoints, gRPC inside', options: [{ name: 'App', points: ['GraphQL'], pick: true }, { name: 'Public', points: ['REST'] }, { name: 'Internal', points: ['gRPC'] }] }),
    },
  ],
};
