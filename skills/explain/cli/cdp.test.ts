import { afterAll, describe, expect, test } from 'bun:test';
import { CdpClient, CdpError } from './cdp.ts';

// A tiny CDP stand-in: Echo returns its params, Fail returns a protocol error, Silent never answers,
// Emit answers and then fires an event, Hang closes the socket.
const server = Bun.serve({
  port: 0,
  fetch(req, srv) { return srv.upgrade(req) ? undefined : new Response('no'); },
  websocket: {
    message(ws, raw) {
      const { id, method, params, sessionId } = JSON.parse(String(raw));
      if (method === 'Echo') { ws.send(JSON.stringify({ id, result: params })); }
      else if (method === 'EchoSession') { ws.send(JSON.stringify({ id, result: { sessionId } })); ws.send(JSON.stringify({ method: 'Child.event', params: {}, sessionId: sessionId ?? 'none' })); }
      else if (method === 'Fail') { ws.send(JSON.stringify({ id, error: { code: -32000, message: 'nope' } })); }
      else if (method === 'Emit') {
        ws.send(JSON.stringify({ id, result: {} }));
        ws.send(JSON.stringify({ method: 'Test.event', params: { n: 1 } }));
        ws.send(JSON.stringify({ method: 'Test.event', params: { n: 2 } }));
      }
      else if (method === 'Hang') { ws.close(); }
    },
  },
});
const url = `ws://127.0.0.1:${server.port}/`;
afterAll(() => { void server.stop(true); });

describe('cdp client', () => {
  test('matches responses to requests by id, out of order', async () => {
    const c = await CdpClient.connect(url);
    const [a, b] = await Promise.all([c.send('Echo', { n: 1 }), c.send('Echo', { n: 2 })]);
    expect(a).toEqual({ n: 1 });
    expect(b).toEqual({ n: 2 });
    c.close();
    await c.closed;
  });

  test('a call can name a session, and an event says which session it came from', async () => {
    const c = await CdpClient.connect(url);
    const seen: (string | undefined)[] = [];
    c.on('Child.event', (_p, sid) => seen.push(sid));
    expect(await c.send('EchoSession', {}, 5000, 'S1')).toEqual({ sessionId: 'S1' });
    expect(await c.send('EchoSession')).toEqual({});
    await Bun.sleep(50);
    expect(seen).toEqual(['S1', 'none']);
    c.close();
  });

  test('a protocol error rejects with its message and code', async () => {
    const c = await CdpClient.connect(url);
    const err = await c.send('Fail').then(() => null, (e: CdpError) => e);
    expect(err).toBeInstanceOf(CdpError);
    expect(err?.message).toBe('nope');
    expect(err?.code).toBe(-32000);
    c.close();
  });

  test('events reach listeners, once() filters, and off() stops delivery', async () => {
    const c = await CdpClient.connect(url);
    const seen: number[] = [];
    const off = c.on('Test.event', p => seen.push(p.n));
    const second = c.once('Test.event', p => p.n === 2);
    await c.send('Emit');
    expect((await second).n).toBe(2);
    off();
    await c.send('Emit');
    await c.once('Test.event', undefined, 2000);
    expect(seen).toEqual([1, 2]);
    c.close();
  });

  test('a call with no answer times out, once() times out too', async () => {
    const c = await CdpClient.connect(url);
    expect(await c.send('Silent', {}, 100).then(() => 'ok', (e: Error) => e.message)).toContain('timed out');
    expect(await c.once('Never.happens', undefined, 100).then(() => 'ok', (e: Error) => e.message)).toContain('not seen');
    c.close();
  });

  test('a closed socket rejects pending and later calls', async () => {
    const c = await CdpClient.connect(url);
    const pending = c.send('Hang', {}, 5000);
    expect(await pending.then(() => 'ok', (e: Error) => e.message)).toContain('closed');
    await c.closed;
    expect(await c.send('Echo').then(() => 'ok', (e: Error) => e.message)).toContain('closed');
  });

  test('connect to nothing fails with a clear error', async () => {
    const err = await CdpClient.connect('ws://127.0.0.1:1/', 2000).then(() => null, (e: Error) => e.message);
    expect(err).toContain('CDP connect');
  });
});
