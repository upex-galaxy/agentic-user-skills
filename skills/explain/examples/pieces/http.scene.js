// HTTP demo (2 scenes, 20 s): a request and its response, then a rejected call next to the retried one. Every value is
// invented for a fictional shop, and the badge on screen says so.
export const title = 'Redeeming points over the API';

export default ({ scene }) => ({
  title,
  lang: 'en',
  scenes: [
    scene({
      name: 'redeem',
      dur: 10,
      build(s) {
        s.heading({ text: 'One call redeems the points' });
        s.http({
          id: 'call',
          method: 'POST',
          path: '/v1/redemptions',
          request: {
            headers: { 'authorization': 'Bearer <token>', 'content-type': 'application/json' },
            body: { customer_id: 'cus_204', points: 500 },
          },
          response: {
            status: 201,
            reason: 'Created',
            headers: { location: '/v1/redemptions/red_88' },
            body: { id: 'red_88', points_left: 140 },
          },
          highlights: [
            { target: 'request.body.points', at: 5 },
            { target: 'response.body.points_left', at: 6.4, color: 'good' },
          ],
          at: 0.6,
        });
        s.sourceFooter({ text: 'fictional shop API (illustrative example)', at: 1 });
      },
    }),
    scene({
      name: 'retry',
      dur: 10,
      build(s) {
        s.heading({ text: 'Too many points, then a valid amount' });
        s.http({
          id: 'two',
          exchanges: [
            { method: 'POST', path: '/v1/redemptions', request: { body: { points: 9000 } }, response: { status: 422, reason: 'Unprocessable', body: { error: 'not_enough_points' } } },
            { method: 'POST', path: '/v1/redemptions', request: { body: { points: 500 } }, response: { status: 201, reason: 'Created', body: { points_left: 140 } } },
          ],
          highlights: [{ target: 'response.body.error', at: 7, color: 'bad' }],
          at: 0.6,
        });
        s.sourceFooter({ text: 'fictional shop API (illustrative example)', at: 1 });
      },
    }),
  ],
});
