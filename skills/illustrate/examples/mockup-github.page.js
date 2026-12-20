// Starting page of the Inverse Explanation with a mockup: a faithful imitation of a pull-request page, and what runs under it.
// The repository, people and numbers are invented; the layout and the merge steps follow how a code host works.
// Shows the stage (full screen) and every quiz format. Contract: references/mockups.md and references/stage-and-quiz.md.
import { apiCallHeight, cardHeight, chip, compare, edge, scene, textWidth, uiApiCall, uiBadge, uiBody, uiButton, uiCard, uiClick, uiCursor, uiHit, uiRow, uiSlot, uiTabs, uiWindow } from 'illustrate/kit';

const mk = (x, y, s, cls = '') => `<text x="${x}" y="${y}" class="mk start${cls ? ` ${cls}` : ''}">${s}</text>`;

/** The pull-request page of a code host: title, status, tabs, the checks box and the merge button. */
function prPage({ x, y, w, fail, narrow }) {
  const r = { x, y, w, h: 322 };
  const b = uiBody(r, { kind: 'browser' });
  const tabs = narrow
    ? [{ text: 'Conversation', active: true }, { text: 'Checks', count: 3 }]
    : [{ text: 'Conversation', count: 3, active: true }, { text: 'Commits', count: 2 }, { text: 'Checks', count: 3 }, { text: 'Files', count: 4 }];
  const rows = [
    { text: 'build', sub: 'passed in 41s', status: 'pass', right: 'Details' },
    { text: 'lint', sub: 'passed in 12s', status: 'pass', right: 'Details' },
    fail ? { text: 'tests', sub: '1 test failed', status: 'fail', right: 'Details' } : { text: 'tests', sub: 'passed in 2m', status: 'pass', right: 'Details' },
  ];
  const btnY = b.y + 222;
  const button = fail
    ? uiButton(b.x, btnY, 'Merging is blocked', { kind: 'plain', w: 190, hit: 'merge' })
    : uiButton(b.x, btnY, 'Merge pull request', { kind: 'ok', hit: 'merge' });
  const body = [
    mk(b.x, b.y + 16, narrow ? 'Add retry to checkout' : 'Add retry to checkout #42', 'b'),
    uiBadge(b.x + b.w - 54, b.y - 4, 'Open', { kind: 'ok' }),
    mk(b.x, b.y + 42, narrow ? 'saio into main' : 'saio wants to merge 2 commits into main', 's'),
    uiHit('tabs', { x: b.x, y: b.y + 54, w: b.w, h: 34 }, uiTabs(b.x, b.y + 54, b.w, tabs)),
    uiHit('checks', { x: b.x, y: b.y + 96, w: b.w, h: 110 }, rows.map((row, i) => uiRow(b.x, b.y + 98 + i * 36, b.w, row)).join('')),
    button,
  ].join('');
  return { svg: uiWindow(r, { url: 'github.com/acme/shop/pull/42' }, body), r, button: { x: b.x, y: btnY, w: fail ? 190 : Math.ceil(textWidth('Merge pull request', 14)) + 28 } };
}

/** One drawing for both the blocked page and the merge walk. `walk` adds the cursor, the request, the checks and the result. */
function pullRequest(ctx, { fail, walk }) {
  const narrow = ctx.narrow;
  const W = narrow ? 336 : 430;
  const page = prPage({ x: 0, y: 0, w: W, fail, narrow });
  if (!walk) { return scene('A pull request page with a red check and a blocked merge button', { x: 0, y: 0, w: W, h: 322 }, page.svg); }
  const hx = narrow ? 0 : 470;
  const hw = narrow ? 336 : 290;
  const top = narrow ? 346 : 0;
  const apiH = apiCallHeight(2);
  const srvH = cardHeight(3);
  const mainH = cardHeight(2);
  const y1 = top;
  const y2 = y1 + apiH + 26;
  const y3 = y2 + srvH + 26;
  const bx = page.button.x + page.button.w / 2;
  const by = page.button.y + 15;
  const total = y3 + mainH;
  const cx = hx + hw / 2;
  const toApi = narrow
    ? edge([[W / 2, 322 + 4], [W / 2, y1 - 4]], { cls: 'ln-acc', draw: true, step: 2 })
    : edge([[page.button.x + page.button.w + 8, by], [452, by], [452, y1 + 30], [hx - 4, y1 + 30]], { cls: 'ln-acc', draw: true, step: 2, round: 8 });
  const status = (fail ? '405' : '200');
  const badgeW = Math.ceil(textWidth(status, 14)) + 22;
  const parts = [
    page.svg,
    uiCursor([[narrow ? 250 : 330, 130], [bx + 24, by + 14]], { id: 'cursor', step: 1, ms: 1000 }),
    uiClick(bx, by, { step: 1, delay: 1100 }),
    toApi,
    uiApiCall(hx, y1, hw, { method: 'PUT', title: 'Merge the pull request', lines: ['/repos/acme/shop/pulls/42/merge', '{"merge_method": "merge"}'], step: 2, accent: true }),
    uiBadge(hx + hw - 12 - badgeW, y1 + 10, status, { kind: fail ? 'bad' : 'ok', step: 3 }),
    edge([[cx, y1 + apiH + 2], [cx, y2 - 4]], { cls: 'ln-acc', draw: true, step: 3 }),
    uiCard({ x: hx, y: y2, w: hw, h: srvH }, { title: 'Server checks the rules', lines: [fail ? '✗ required checks: 2 of 3' : '✓ required checks: 3 of 3', '✓ branch can merge cleanly', '✓ review approved'], step: 3 }),
    edge([[cx, y2 + srvH + 2], [cx, y3 - 4]], { cls: fail ? 'ln-bad' : 'ln-ok', draw: true, step: 4 }),
    uiCard({ x: hx, y: y3, w: hw, h: mainH }, fail
      ? { title: 'The main branch', lines: ['nothing changes', 'the pull request stays open'], step: 4 }
      : { title: 'The main branch', lines: ['+ merge commit on top', 'event: pull request merged'], step: 4 }),
    chip(W / 2, 322 + (narrow ? 18 : 24), fail ? 'Still open: merge refused' : 'The page now says: Merged', { cls: fail ? 'fill-bad' : 'fill-ok', textCls: 'on-acc b', step: 4 }),
  ];
  return scene(fail ? 'Pressing merge with a failing check: the server refuses with 405' : 'Pressing merge: the request, the server checks and the new commit', { x: 0, y: 0, w: narrow ? 336 : 760, h: narrow ? total : Math.max(total, 322) + 30 }, parts.join(''));
}

/** A row of boxes with blanks, for the fill question. `fills` and `marks` come from the runtime. */
function pathBlanks({ fills, marks, narrow }) {
  const names = [null, 'a', 'b', 'c'];
  const w = narrow ? 300 : 150;
  const h = narrow ? 44 : 56;
  const gap = narrow ? 30 : 34;
  const total = 4;
  const rect = i => (narrow ? { x: 0, y: i * (h + gap), w, h } : { x: i * (w + gap), y: 0, w, h });
  const parts = [];
  for (let i = 0; i < total; i++) {
    const r = rect(i);
    if (i === 0) { parts.push(`<rect x="${r.x}" y="${r.y}" width="${r.w}" height="${r.h}" rx="10" class="soft"/><text x="${r.x + r.w / 2}" y="${r.y + r.h / 2 + 5}" class="b">You press Merge</text>`); }
    else { parts.push(uiSlot(r, names[i], { text: fills[names[i]], mark: marks[names[i]], hint: `Step ${i}` })); }
    if (i) {
      const p = rect(i - 1);
      parts.push(edge(narrow ? [[p.x + w / 2, p.y + h + 3], [r.x + w / 2, r.y - 3]] : [[p.x + w + 3, p.y + h / 2], [r.x - 3, r.y + h / 2]], { cls: 'ln' }));
    }
  }
  return scene('Four steps from pressing Merge to the new commit, three of them blank', narrow ? { x: 0, y: 0, w: 300, h: 4 * h + 3 * gap } : { x: 0, y: 0, w: 4 * w + 3 * gap, h }, parts.join(''));
}

export default {
  lang: 'en',
  preset: 'inverse',
  look: 'developer',
  title: 'What the Merge button really does',
  source: 'Invented repository and numbers. The page layout imitates a typical pull-request page; it is an illustration, not a screenshot. The merge request follows the public REST endpoint for merging a pull request; the web page itself uses the host\'s own form.',
  screens: [
    {
      id: 'blocked',
      role: 'problem',
      short: 'The red check',
      eyebrow: 'The problem',
      title: 'A red check is why the merge button is grey',
      say: 'Nobody can merge until the tests pass.',
      bot: ['holaa! this is a pull request page, the one you see before every merge', 'tap the full screen button and try the quiz, it is short'],
      stage: true,
      draw: ctx => pullRequest(ctx, { fail: true, walk: false }),
      quiz: [
        {
          kind: 'point',
          prompt: 'Click the part of the page that explains why merging is blocked.',
          hits: {
            checks: { label: 'The checks box', ok: true, feedback: 'The failed test is the cause. The host reads these results before it lets any merge through.' },
            merge: { label: 'The merge button', feedback: 'It only shows the result: grey because a check failed. The reason lives in the checks.' },
            tabs: { label: 'The tabs', feedback: 'Tabs only switch the view. They hold no rule about merging.' },
          },
          explain: 'Read the checks first, the button is just the symptom.',
        },
        {
          kind: 'scenario',
          situation: 'You maintain the repository. A rule requires passing tests, one test is red, and your team is waiting.',
          prompt: 'What does the host do when you try to merge anyway?',
          options: [
            { label: 'Refuses the merge until the test passes or the rule is changed', ok: true, feedback: 'The rule is enforced on the server, so the button cannot be tricked from the page.' },
            { label: 'Merges and adds a warning to the pull request', feedback: 'A required check is a gate, not a warning. Nothing lands on main while it fails.' },
            { label: 'Merges now and reverts main when the test finishes', feedback: 'Hosts never merge first and undo later: the check decides before the commit exists.' },
            { label: 'Asks a reviewer to merge it by hand', feedback: 'A reviewer faces the same rule. Merging by hand does not skip a required check.' },
          ],
        },
      ],
      more: '<p>Branch protection rules are checked by the server when the merge request arrives, not by the page. That is why a grey button is a hint, and the server is the real gate.</p>',
    },
    {
      id: 'merge',
      role: 'solution',
      short: 'Under the button',
      eyebrow: 'The solution',
      title: 'One click becomes a request the server can refuse',
      bot: ['now the same page with all checks green, and what happens under it', 'try the button to break a check and watch the 405'],
      stage: true,
      steps: 4,
      state: { fail: false },
      actions: { toggle: (s) => { s.fail = !s.fail; } },
      controls: ctx => [{ do: 'toggle', label: ctx.state.fail ? 'Make every check pass' : 'Make a check fail', pressed: ctx.state.fail }],
      out: ctx => (ctx.state.fail ? 'Refused: 405, nothing changed.' : 'Accepted: 200, main moved.'),
      draw: ctx => pullRequest(ctx, { fail: ctx.state.fail, walk: true }),
      quiz: [
        {
          kind: 'order',
          prompt: 'Put what happens after you press Merge in order.',
          items: [
            'The browser sends a merge request',
            'The server checks the rules',
            'A merge commit lands on main',
            'The page shows Merged',
          ],
          explain: 'The page is the last to know: it only reports what the server already decided.',
        },
        {
          kind: 'fill',
          prompt: 'Complete the path from the click to the result.',
          slots: { a: 'Request to the API', b: 'Rules check', c: 'New commit on main' },
          distractors: ['Email to the reviewer', 'Delete the branch'],
          feedback: {
            'Request to the API': 'The click becomes a request, and only then can anything run on the server.',
            'Rules check': 'The server reads the checks and the review before it changes main.',
            'New commit on main': 'Only after the rules pass does the merge commit exist.',
            'Email to the reviewer': 'Notifications can follow, but they are not a step the merge waits for.',
            'Delete the branch': 'Cleaning up the branch is optional and happens after the merge, never before.',
          },
          draw: pathBlanks,
        },
      ],
      more: '<p>The request is the public REST call for merging a pull request. The web page sends its own form to the host, with the same checks behind it.</p>',
    },
    {
      id: 'methods',
      role: 'tradeoff',
      short: 'Three ways to merge',
      eyebrow: 'The trade-off',
      title: 'Every merge method trades history for tidiness',
      bot: 'btw nobody is wrong here, it depends on how you want the history to read',
      stage: true,
      ...compare({
        label: 'Merge commit, squash and rebase compared',
        options: [
          { name: 'Merge commit', points: ['Keeps every commit'] },
          { name: 'Squash', points: ['One tidy commit'] },
          { name: 'Rebase', points: ['A straight line'] },
        ],
      }),
      quiz: [{
        kind: 'scenario',
        situation: 'Your team reads the history to find which feature changed what. Pull requests have many tiny "fix typo" commits nobody wants to see.',
        prompt: 'Which merge method fits?',
        options: [
          { label: 'Squash: one commit per pull request', ok: true, feedback: 'One commit per feature reads like a changelog, and the tiny commits stay in the pull request.' },
          { label: 'Merge commit: keep everything', feedback: 'It keeps the typo commits, so the history grows noisy, which is what the team wants to avoid.' },
          { label: 'Rebase: replay every commit', feedback: 'It keeps each tiny commit too, only in a straight line, so the noise stays.' },
        ],
      }, {
        prompt: 'Which method adds one extra commit that records the merge itself?',
        options: [
          { label: 'Merge commit', ok: true, feedback: 'It joins the two histories with a new commit, so every original commit stays visible.' },
          { label: 'Squash', feedback: 'It replaces the pull request with a single new commit, and there is no commit marking a join.' },
          { label: 'Rebase', feedback: 'It replays the commits one by one, and nothing marks where the branch came from.' },
        ],
      }],
    },
  ],
};
