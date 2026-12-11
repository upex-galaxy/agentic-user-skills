// Phase 0 baseline, topic 2 of 3 (a procedure): written the way an agent writes a page with the illustrate skill at 17b3995.
// Frozen on purpose: phase 5 rebuilds this topic with the kit and compares. Every fact here is invented.

const svg = (label, body, h = 290) => `<svg viewBox="0 0 360 ${h}" role="group" aria-label="${label}">${body}</svg>`;
const rect = (x, y, w, h, cls = 'box', r = 12) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" class="${cls}"/>`;
const text = (x, y, s, cls = '') => `<text x="${x}" y="${y}" class="${cls}">${s}</text>`;
const icon = (id, x, y, size, color = 'ink') => `<use href="#i-${id}" x="${x}" y="${y}" width="${size}" height="${size}" color="var(--${color})"/>`;
const dot = (x, y, r, cls) => `<circle cx="${x}" cy="${y}" r="${r}" class="${cls}"/>`;

const STEPS = ['Stop traffic', 'Pick last good build', 'Redeploy it', 'Check health'];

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
      steps: 4,
      draw: () => svg('Four numbered steps of a rollback in a column', STEPS.map((s, i) => `
        <g data-step="${i + 1}">${rect(30, 20 + i * 62, 300, 48, 'box', 10)}${dot(56, 44 + i * 62, 15, 'fill-acc')}${text(56, 50 + i * 62, i + 1, 'b on-acc')}${text(86, 50 + i * 62, s, 'b start')}</g>`).join(''), 280),
      more: '<p>The goal is <b>time to recover</b>, not finding the bug. Fix the cause after users are safe.</p>',
    },
    {
      id: 'steps',
      role: 'steps',
      short: 'The steps',
      eyebrow: 'Steps',
      title: 'Walk the four moves one by one',
      say: 'Press next to advance the release.',
      bot: 'press the button and watch the bad build leave and the good one come back',
      state: { n: 0 },
      actions: { next: (s) => { s.n = Math.min(4, s.n + 1); } },
      controls: () => [{ do: 'next', label: 'Next move' }, { do: 'reset', label: 'Start over' }],
      draw: ctx => svg('A timeline of four moves with the finished ones filled', `
        <path class="ln" d="M40 90H320"/>
        ${STEPS.map((s, i) => `${dot(40 + i * 93, 90, 14, ctx.state.n > i ? 'fill-ok' : 'box')}${text(40 + i * 93, 96, i + 1, ctx.state.n > i ? 'b on-acc' : 'b')}`).join('')}
        ${STEPS.map((s, i) => text(40 + i * 93, 140 + (i % 2) * 28, s, ctx.state.n > i ? 'b' : 's')).join('')}
        ${ctx.state.n === 4 ? `<g data-anim="pop">${icon('check', 150, 200, 60, 'ok')}</g>` : `<g data-anim="pulse">${icon('rocket', 150, 200, 60, 'acc')}</g>`}`),
      out: ctx => `Move ${ctx.state.n} of 4`,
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
      draw: () => svg('Three health checks that turn green one after another', ['Errors under 1 %', 'Pages under 2 s', 'Test order works'].map((s, i) => `
        <g data-step="${i + 1}">${rect(30, 30 + i * 80, 300, 60)}${icon('check', 44, 42 + i * 80, 34, 'ok')}${text(96, 68 + i * 80, s, 'b start')}</g>`).join(''), 270),
    },
    {
      id: 'pitfall',
      role: 'pitfall',
      short: 'The trap',
      eyebrow: 'Pitfall',
      title: 'A rollback can undo the database too',
      say: 'Code goes back. Data does not.',
      bot: 'old code on new data is the classic trap, so check the migration before you press the button',
      steps: 2,
      draw: () => svg('Code moves back to version 41 while the database stays at version 42', `
        ${rect(20, 40, 140, 90)}${text(90, 80, 'Code', 's')}${text(90, 112, 'v41', 'big')}
        ${rect(200, 40, 140, 90, 'soft')}${text(270, 80, 'Database', 's')}${text(270, 112, 'v42', 'big')}
        <g data-step="1"><path class="ln-bad" data-draw d="M160 85H200"/>${icon('cross', 165, 150, 30, 'bad')}</g>
        <g data-step="2">${text(180, 230, 'Old code meets new tables', 'b bad')}</g>`),
      check: {
        prompt: 'The release added a column. What do you check first?',
        options: [
          { label: 'That the old code ignores the new column', ok: true, feedback: 'Yes: old code must survive the new schema, or you need a data rollback too.' },
          { label: 'That the new code is faster', ok: false, feedback: 'Speed can wait: first confirm the old code still runs on today\'s data.' },
        ],
      },
    },
  ],
};
