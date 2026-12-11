// Example of the kit's `steps` component, in four screens. Every fact here is invented.
// Contract: references/kit.md.
import { steps } from 'illustrate/kit';

export default {
  lang: 'en',
  preset: 'concept',
  look: 'executive',
  title: 'Steps: a procedure to follow',
  source: 'Invented example: names and numbers describe no real system.',
  screens: [
    {
      id: 'list',
      role: 'metaphor',
      title: 'Four moves, always in order',
      say: 'One after the other.',
      bot: 'a quick note so the page feels like a chat',
      ...steps({ label: 'Four rollback moves', items: ['Stop traffic', 'Pick the last good build', 'Redeploy it', 'Check health'] }),
    },
    {
      id: 'row',
      role: 'rule',
      title: 'Short steps fit in a row',
      say: 'Left to right on wide screens.',
      bot: 'a quick note so the page feels like a chat',
      ...steps({ label: 'Three short steps in a row', dir: 'right', items: ['Pick', 'Deploy', 'Verify'] }),
    },
    {
      id: 'long',
      role: 'case',
      title: 'Long steps wrap, never collide',
      say: 'Text wraps by width.',
      bot: 'a quick note so the page feels like a chat',
      ...steps({ label: 'Two long steps', items: ['Tell the team in the incident channel before touching anything', 'Roll back the release and keep the broken build for the review'] }),
    },
    {
      id: 'five',
      role: 'limit',
      title: 'Five is the most in a row',
      say: 'More than that stacks.',
      bot: 'a quick note so the page feels like a chat',
      ...steps({ label: 'Five steps in a row', dir: 'right', items: ['Plan', 'Code', 'Test', 'Ship', 'Watch'] }),
    },
  ],
};
