// Before and after demo (12 s): a fictional shop moves order e-mails off the request path onto a queue.
export const title = 'Order e-mails move to a queue';

export default ({ scene }) => ({
  title,
  lang: 'en',
  scenes: [
    scene({
      name: 'change',
      dur: 12,
      build(s) {
        s.heading({ text: 'E-mails leave the request path' });
        s.archDiff({
          id: 'shop',
          zones: [
            { id: 'edge', title: 'Edge', nodes: [{ id: 'web', text: 'Web app' }, { id: 'gateway', text: 'Gateway' }] },
            { id: 'services', title: 'Services', nodes: [
              { id: 'orders', text: 'Orders API', status: 'changed' },
              { id: 'queue', text: 'Event queue', status: 'new' },
              { id: 'mailer', text: 'Mail worker', status: 'new' },
            ] },
            { id: 'data', title: 'Data', nodes: [{ id: 'db', text: 'Postgres' }, { id: 'cron', text: 'Retry cron', status: 'removed' }, { id: 'smtp', text: 'Mail provider' }] },
          ],
          links: [
            ['web', 'gateway', 'HTTPS'],
            ['gateway', 'orders', 'REST'],
            ['orders', 'db', 'SQL'],
            { from: 'orders', to: 'smtp', label: 'send', status: 'removed' },
            ['cron', 'db', 'polls'],
            ['orders', 'queue', 'publish'],
            ['queue', 'mailer', 'consume'],
            ['mailer', 'smtp', 'send'],
          ],
          switchAt: 5.6,
          at: 0.5,
        });
        s.sourceFooter({ text: 'pull request 128 (illustrative example)', at: 1 });
      },
    }),
  ],
});
