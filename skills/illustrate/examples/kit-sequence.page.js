// Example of the kit's `sequence` component, in four screens. Every fact here is invented.
// Contract: references/kit.md.
import { sequence } from 'illustrate/kit';

export default {
  lang: 'en',
  preset: 'concept',
  look: 'developer',
  title: 'Sequence: who says what, in order',
  source: 'Invented example: names and numbers describe no real system.',
  screens: [
    {
      id: 'pay',
      role: 'metaphor',
      title: 'A payment, message by message',
      say: 'The bank answers last.',
      bot: 'a quick note so the page feels like a chat',
      ...sequence({ label: 'A payment between the app, the server and the bank', actors: ['app', 'server', 'bank'], messages: [{ from: 'app', to: 'server', text: 'Pay with key A-17' }, { from: 'server', to: 'bank', text: 'Charge 10' }, { from: 'bank', to: 'server', text: 'Done', reply: true }, { from: 'server', to: 'app', text: 'Receipt', reply: true }] }),
    },
    {
      id: 'four',
      role: 'rule',
      title: 'Four actors share the width',
      say: 'Labels wrap between lanes.',
      bot: 'a quick note so the page feels like a chat',
      ...sequence({ label: 'An order across four services', actors: ['web', 'orders', 'store', 'mail'], messages: [{ from: 'web', to: 'orders', text: 'Place the order' }, { from: 'orders', to: 'store', text: 'Save it' }, { from: 'orders', to: 'mail', text: 'Send the receipt later' }] }),
    },
    {
      id: 'two',
      role: 'case',
      title: 'Two actors, a short chat',
      say: 'Ask and answer.',
      bot: 'a quick note so the page feels like a chat',
      ...sequence({ label: 'A question and an answer', actors: ['you', 'bot'], messages: [{ from: 'you', to: 'bot', text: 'What time is it?' }, { from: 'bot', to: 'you', text: 'Noon', reply: true }] }),
    },
    {
      id: 'skip',
      role: 'limit',
      title: 'A message can skip a lane',
      say: 'The label sits in the middle.',
      bot: 'a quick note so the page feels like a chat',
      ...sequence({ label: 'A message that skips the middle actor', actors: ['client', 'proxy', 'server'], messages: [{ from: 'client', to: 'server', text: 'Direct call when the proxy is off' }, { from: 'server', to: 'client', text: 'Answer', reply: true }] }),
    },
  ],
};
