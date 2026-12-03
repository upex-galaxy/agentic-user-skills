// Data model demo (12 s): a loyalty feature on a fictional shop. Entities reveal, then relations, then highlights.
export const title = 'Loyalty points in the data model';

export default ({ scene }) => ({
  title,
  lang: 'en',
  scenes: [
    scene({
      name: 'model',
      dur: 12,
      build(s) {
        s.heading({ text: 'What changes in the data' });
        s.erd({
          id: 'db',
          entities: [
            { id: 'customers', fields: [
              { name: 'id', type: 'uuid', key: 'pk' },
              { name: 'email', type: 'text' },
              { name: 'tier', type: 'text', status: 'new' },
            ] },
            { id: 'orders', status: 'changed', fields: [
              { name: 'id', type: 'uuid', key: 'pk' },
              { name: 'customer_id', type: 'uuid', key: 'fk' },
              { name: 'total', type: 'numeric', status: 'changed' },
              { name: 'coupon', type: 'text', status: 'removed' },
            ] },
            { id: 'point_entries', status: 'new', fields: [
              { name: 'id', type: 'uuid', key: 'pk' },
              { name: 'customer_id', type: 'uuid', key: 'fk' },
              { name: 'order_id', type: 'uuid', key: 'fk' },
              { name: 'points', type: 'int' },
            ] },
          ],
          relations: [
            { from: 'customers', to: 'orders', cardinality: '1:N', label: 'places' },
            { from: 'customers', to: 'point_entries', cardinality: '1:N', label: 'earns', status: 'new' },
            { from: 'orders', to: 'point_entries', cardinality: '1:1', label: 'grants', status: 'new' },
          ],
          highlights: [
            { target: 'point_entries', at: 6.2, until: 8.4, color: 'good' },
            { target: 'orders.total', at: 8.6, color: 'warn' },
          ],
          at: 0.6,
        });
        s.sourceFooter({ text: 'migration 0042 (illustrative example)', at: 1 });
      },
    }),
  ],
});
