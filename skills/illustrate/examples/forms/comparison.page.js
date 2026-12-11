// Starting page of the `comparison` form (pitch structure). Replace every text with your own, in one language, and set lang to match.
// Every fact here is invented. Contract: references/kit.md and references/page-js.md.
import { compare, flow, steps } from 'illustrate/kit';

export default {
  lang: 'en',
  preset: 'pitch',
  look: 'executive',
  title: 'REST, GraphQL or gRPC?',
  source: 'Invented example: names and numbers describe no real system.',
  screens: [
    {
      id: 'problem',
      role: 'problem',
      short: 'The problem',
      eyebrow: 'Problem',
      title: 'The app asks for too much data',
      say: 'Every screen downloads unused fields.',
      bot: ['the app fetches a whole profile to show a name', 'that wastes battery and time'],
      ...flow({ label: 'The app asks for 40 fields and shows 3', nodes: [{ id: 'app', text: 'App', icon: 'phone' }, { id: 'api', text: '40 fields', icon: 'api', accent: true }], edges: [['app', 'api']] }),
    },
    {
      id: 'idea',
      role: 'idea',
      short: 'Three options',
      eyebrow: 'Options',
      title: 'Three ways to ask for data',
      say: 'Each is best at one thing.',
      bot: 'think of a set menu, a custom order and an express counter',
      ...compare({ label: 'REST, GraphQL and gRPC compared', options: [{ name: 'REST', points: ['Simple', 'Cached by the web'] }, { name: 'GraphQL', points: ['Client picks fields', 'More moving parts'] }, { name: 'gRPC', points: ['Fast', 'Needs tooling'] }] }),
    },
    {
      id: 'proof',
      role: 'proof',
      short: 'The proof',
      eyebrow: 'Proof',
      title: 'GraphQL fits our pain',
      say: 'We over-fetch on phones.',
      bot: ['each option is best at something', 'so the real question is which pain hurts most'],
      ...compare({ label: 'Pain and the option that fixes it', options: [{ name: 'Our pain', points: ['Too many fields', 'Slow on phones'] }, { name: 'GraphQL', points: ['Ask only for 3 fields'], pick: true }] }),
    },
    {
      id: 'decision',
      role: 'decision',
      short: 'The decision',
      eyebrow: 'Decision',
      title: 'Try it on one screen first',
      say: 'A small, reversible step.',
      bot: 'we are not rewriting everything just proving it on one screen',
      check: {
        prompt: 'Two backend services call each other thousands of times a second. What fits best?',
        options: [
          { label: 'gRPC, for speed between services', ok: true, feedback: 'Yes: speed matters most for internal, high-volume calls.' },
          { label: 'GraphQL, for flexible fields', ok: false, feedback: 'Flexibility helps clients, not two services that already agree.' },
        ],
      },
      ...steps({ label: 'The plan', items: ['Pick the profile screen', 'Build it with GraphQL', 'Measure data and speed', 'Decide with numbers'] }),
    },
  ],
};
