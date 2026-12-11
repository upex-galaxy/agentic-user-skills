// Starting page of the `steps` form (procedure structure). Replace every text with your own, in one language, and set lang to match.
// Every fact here is invented. Contract: references/kit.md and references/page-js.md.
import { evaluate, scene, steps } from 'illustrate/kit';

export default {
  lang: 'en',
  preset: 'procedure',
  look: 'executive',
  title: 'Rolling back a bad release',
  source: 'Invented example: names and numbers describe no real system.',
  screens: [
    {
      id: 'goal',
      role: 'goal',
      short: 'The goal',
      eyebrow: 'Goal',
      title: 'Get back to the last good build',
      say: 'Four moves, always in order.',
      bot: ['rollback is a fire drill so we practice it calm', 'same four moves every time'],
      ...steps({ label: 'Four rollback moves', items: ['Stop traffic', 'Pick the last good build', 'Redeploy it', 'Check health'] }),
    },
    {
      id: 'steps',
      role: 'steps',
      short: 'The steps',
      eyebrow: 'Steps',
      title: 'Walk the moves one by one',
      say: 'Left to right.',
      bot: 'press next and watch each move land',
      ...steps({ label: 'Three short moves in a row', dir: 'right', items: ['Pick', 'Deploy', 'Verify'] }),
    },
    {
      id: 'verify',
      role: 'verify',
      short: 'Verify',
      eyebrow: 'Verify',
      title: 'Healthy means three green lights',
      say: 'All three, not two.',
      bot: ['two out of three is not green', 'check errors speed and a real order'],
      steps: 3,
      draw: () => scene('Three health checks, all passing', { x: 0, y: 0, w: 336, h: 188 }, evaluate({ x: 0, y: 0, w: 336 }, { rows: [{ text: 'Errors under 1 percent', pass: true }, { text: 'Pages under 2 seconds', pass: true }], verdict: { text: 'Healthy', pass: true }, step: 1 })),
    },
    {
      id: 'pitfall',
      role: 'pitfall',
      short: 'The trap',
      eyebrow: 'Pitfall',
      title: 'A rollback can leave the data behind',
      say: 'Code goes back, data does not.',
      bot: 'old code on new data is the classic trap so check the migration first',
      check: {
        prompt: 'The release added a column. What do you check first?',
        options: [
          { label: 'That old code ignores the new column', ok: true, feedback: 'Yes: old code must survive the new schema.' },
          { label: 'That the new code is faster', ok: false, feedback: 'Speed can wait: first confirm the old code runs on today\'s data.' },
        ],
      },
      ...steps({ label: 'What to check before a rollback', items: ['Did the release change the database?', 'Does the old code run on the new tables?', 'If not, plan a data rollback too'] }),
    },
  ],
};
