// Starting page of the inverse preset (Inverse Explanation): problem, then solution, then trade-off, with no jargon
// before the reader feels the need for it. Every fact here is invented. Replace every text with your own.
// Contract: references/page-js.md and references/presets/inverse.md in the illustrate skill.
import { compare, flow } from 'illustrate/kit';

export default {
  lang: 'en',
  preset: 'inverse',
  look: 'mentor',
  title: 'Shipping a risky change without risking everyone',
  source: 'Invented example: the app, the numbers and the team describe no real system.',
  screens: [
    {
      id: 'problem',
      role: 'problem',
      short: 'The problem',
      eyebrow: 'The problem',
      title: 'One bad release reaches every user at once',
      bot: ['holaa! first the pain, the name of the fix comes later', 'picture a release that breaks the checkout for 10,000 people before lunch'],
      ...flow({ label: 'A release goes straight to every user', nodes: ['Change', 'Release', { id: 'all', text: 'Every user', accent: true }], edges: [['Change', 'Release'], ['Release', 'all']] }),
    },
    {
      id: 'solution',
      role: 'solution',
      short: 'The switch',
      eyebrow: 'The solution',
      title: 'Ship the change switched off, then turn it on for a few',
      bot: 'this is the whole trick, the code goes out but nobody sees it until you flip the switch',
      stage: true,
      ...flow({ label: 'The change ships off, then reaches a few users', nodes: ['Change', { id: 'switch', text: 'Switch', sub: 'off', icon: 'gateway' }, { id: 'few', text: '5% of users', accent: true }], edges: [['Change', 'switch'], ['switch', 'few']] }),
      quiz: {
        kind: 'scenario',
        situation: 'The new checkout is live but switched off. Support reports a bug in it two hours after you turned it on for 5% of users.',
        prompt: 'What is the fastest safe move?',
        options: [
          { label: 'Turn the switch off', ok: true, feedback: 'Exposure is a setting, so the bug stops reaching users in seconds, with no new release.' },
          { label: 'Roll back the whole release', feedback: 'It works, but it is slow and also removes every other change that shipped with it.' },
          { label: 'Wait for the fix and release it', feedback: 'Users keep hitting the bug for hours while the fix is built and shipped.' },
        ],
      },
      more: '<p>The name of this switch is a feature flag. It appears here, after the need for it, on purpose.</p>',
    },
    {
      id: 'tradeoff',
      role: 'tradeoff',
      short: 'The cost',
      eyebrow: 'The trade-off',
      title: 'Old switches pile up as code nobody dares to remove',
      bot: 'btw this is the part people skip, so put a date on every switch when you create it',
      ...compare({ label: 'Always on versus behind a switch', options: [{ name: 'Always on', points: ['Simple code', 'Risky release'] }, { name: 'Behind a switch', points: ['Safe release', 'Old switches pile up'], pick: true }] }),
    },
  ],
};
