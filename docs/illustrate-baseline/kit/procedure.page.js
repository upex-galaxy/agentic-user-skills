// Phase 5 rebuild of the baseline topic with the upgraded skill: forms, kit components, the same screens and facts.
// Compare with ../procedure.page.js (written with the skill as it was at 17b3995). Every fact here is invented.
import { compare, evaluate, scene, steps } from 'illustrate/kit';

export default {
  lang: 'en',
  preset: 'procedure',
  look: 'executive',
  title: 'Rolling back a bad release',
  source: 'Invented example: the build names and timings describe no real system.',
  screens: [
    {
      id: 'goal',
      role: 'goal',
      short: 'The goal',
      eyebrow: 'Goal',
      title: 'Get back to the last good state in minutes',
      say: 'Four moves, always in this order.',
      bot: ['rollback is a fire drill so we practice it calm', 'four moves, same order, no heroics'],
      ...steps({ label: 'Four numbered steps of a rollback', items: ['Stop traffic', 'Pick last good build', 'Redeploy it', 'Check health'] }),
    },
    {
      id: 'steps',
      role: 'steps',
      short: 'The steps',
      eyebrow: 'Steps',
      title: 'Walk the four moves one by one',
      say: 'Left to right.',
      bot: 'press next and watch each move land',
      ...steps({ label: 'Four moves in a row', dir: 'right', items: ['Stop', 'Pick', 'Deploy', 'Check'] }),
    },
    {
      id: 'verify',
      role: 'verify',
      short: 'Verify',
      eyebrow: 'Verify',
      title: 'Healthy means three green lights',
      say: 'All three, not two.',
      bot: ['two out of three is not green', 'check errors, speed and a real purchase'],
      steps: 3,
      draw: () => scene('Three health checks that turn green one after another', { x: 0, y: 0, w: 336, h: 132 }, evaluate({ x: 0, y: 0, w: 336 }, { rows: [{ text: 'Errors under 1 %', pass: true }, { text: 'Pages under 2 s', pass: true }, { text: 'Test order works', pass: true }], step: 1 })),
    },
    {
      id: 'pitfall',
      role: 'pitfall',
      short: 'The trap',
      eyebrow: 'Pitfall',
      title: 'A rollback can undo the database too',
      say: 'Code goes back. Data does not.',
      bot: 'old code on new data is the classic trap, so check the migration before you press the button',
      check: {
        prompt: 'The release added a column. What do you check first?',
        options: [
          { label: 'That the old code ignores the new column', ok: true, feedback: 'Yes: old code must survive the new schema, or you need a data rollback too.' },
          { label: 'That the new code is faster', ok: false, feedback: 'Speed can wait: first confirm the old code still runs on today\'s data.' },
        ],
      },
      ...compare({ label: 'Code moves back to version 41 while the database stays at version 42', options: [{ name: 'Code v41', points: ['Rolled back'] }, { name: 'Database v42', points: ['Stays as is'] }] }),
    },
  ],
};
