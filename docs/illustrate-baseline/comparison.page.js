// Phase 0 baseline, topic 3 of 3 (a comparison): written the way an agent writes a page with the illustrate skill at 17b3995.
// Frozen on purpose: phase 5 rebuilds this topic with the kit and compares. Every fact here is invented.

const svg = (label, body, h = 290) => `<svg viewBox="0 0 360 ${h}" role="group" aria-label="${label}">${body}</svg>`;
const rect = (x, y, w, h, cls = 'box', r = 12) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" class="${cls}"/>`;
const text = (x, y, s, cls = '') => `<text x="${x}" y="${y}" class="${cls}">${s}</text>`;
const icon = (id, x, y, size, color = 'ink') => `<use href="#i-${id}" x="${x}" y="${y}" width="${size}" height="${size}" color="var(--${color})"/>`;

const OPTIONS = [
  { id: 'rest', name: 'REST', note: 'Simple, cached by the web', score: [5, 3, 4] },
  { id: 'graphql', name: 'GraphQL', note: 'Client picks the fields', score: [3, 5, 3] },
  { id: 'grpc', name: 'gRPC', note: 'Fast between services', score: [2, 4, 5] },
];
const AXES = ['Easy', 'Flexible', 'Fast'];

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
      steps: 2,
      draw: () => svg('A phone receives a large block of data but shows only a small part of it', `
        ${rect(20, 60, 90, 150)}${icon('person', 45, 100, 40, 'acc')}${text(65, 190, 'App', 's')}
        <g data-step="1">${rect(190, 40, 150, 190, 'soft')}${text(265, 130, '40 fields', 'big')}<path class="ln-acc" data-draw d="M190 135H110"/></g>
        <g data-step="2">${rect(200, 250, 130, 30, 'fill-ok', 8)}${text(265, 271, 'uses 3', 'b on-acc')}</g>`, 300),
    },
    {
      id: 'idea',
      role: 'idea',
      short: 'Three ways',
      eyebrow: 'Options',
      title: 'Three styles of asking for data',
      say: 'Pick one to read its idea.',
      bot: 'think of it as three ways to order food: the set menu, the custom order and the express counter',
      state: { pick: 'rest' },
      actions: { pick: (s, v) => { s.pick = v; } },
      controls: ctx => OPTIONS.map(o => ({ do: 'pick', value: o.id, label: o.name, pressed: ctx.state.pick === o.id })),
      draw: (ctx) => {
        const o = OPTIONS.find(x => x.id === ctx.state.pick);
        return svg('Three option cards with the selected one highlighted', `
          ${OPTIONS.map((x, i) => `${rect(15 + i * 115, 40, 100, 90, x.id === o.id ? 'soft' : 'box')}${text(65 + i * 115, 92, x.name, 'b')}`).join('')}
          <g data-anim="rise">${rect(40, 160, 280, 80, 'card-fill')}${text(180, 206, o.note, 'b')}</g>`);
      },
    },
    {
      id: 'proof',
      role: 'proof',
      short: 'The scores',
      eyebrow: 'Proof',
      title: 'No style wins on every axis',
      say: 'Bars show our rough scores out of five.',
      bot: ['each one is best at something', 'so the real question is which axis hurts you most'],
      steps: 3,
      draw: () => svg('Bars for ease, flexibility and speed for each of the three styles', AXES.map((a, ai) => `
        <g data-step="${ai + 1}">${text(60, 52 + ai * 86, a, 'b start')}${OPTIONS.map((o, oi) => `${rect(60, 62 + ai * 86 + oi * 20, o.score[ai] * 50, 14, oi === 0 ? 'fill-acc' : oi === 1 ? 'fill-ok' : 'fill-warn', 4)}${text(54, 74 + ai * 86 + oi * 20, o.name[0], 's end')}`).join('')}</g>`).join(''), 300),
      more: '<p>Scores are a judgment from one team. Replace them with your own measurements before deciding.</p>',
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
      draw: () => svg('GraphQL for the app and REST for public endpoints', `
        ${rect(20, 50, 140, 80, 'soft')}${text(90, 98, 'App: GraphQL', 'b')}
        ${rect(200, 50, 140, 80)}${text(270, 98, 'Public: REST', 'b')}
        ${rect(110, 170, 140, 80)}${text(180, 218, 'Internal: gRPC', 'b')}`, 280),
    },
  ],
};
