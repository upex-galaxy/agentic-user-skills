// Copy of skills/explain/cli/cdp.ts (same author, MIT): the skill ships alone, so it carries its own minimal CDP client.
/** A minimal Chrome DevTools Protocol client over Bun's global WebSocket: request/response by id, events, timeouts. */
/* eslint-disable ts/no-unsafe-assignment, ts/no-unsafe-member-access, ts/no-unsafe-argument */

// eslint-disable-next-line ts/no-explicit-any
export type CdpParams = Record<string, any>;

export class CdpError extends Error {
  constructor(message: string, readonly code?: number) {
    super(message);
  }
}

interface Pending {
  resolve: (value: CdpParams) => void
  reject: (error: Error) => void
  timer: ReturnType<typeof setTimeout>
}

type Listener = (params: CdpParams, sessionId?: string) => void;

export class CdpClient {
  private nextId = 1;
  private readonly pending = new Map<number, Pending>();
  private readonly listeners = new Map<string, Set<Listener>>();
  private isClosed = false;
  /** Resolves when the socket closes, for any reason. */
  readonly closed: Promise<void>;

  private constructor(private readonly ws: WebSocket) {
    this.closed = new Promise((resolve) => {
      ws.addEventListener('close', () => {
        this.isClosed = true;
        for (const [id, p] of this.pending) {
          clearTimeout(p.timer);
          p.reject(new CdpError('CDP connection closed'));
          this.pending.delete(id);
        }
        resolve();
      });
    });
    ws.addEventListener('message', ev => this.onMessage(String(ev.data)));
  }

  /** Open a WebSocket to a debugger URL (ws://127.0.0.1:<port>/devtools/page/<id>). */
  static async connect(url: string, timeoutMs = 10_000): Promise<CdpClient> {
    const ws = new WebSocket(url);
    await new Promise<void>((resolve, reject) => {
      const timer = setTimeout(() => { ws.close(); reject(new CdpError(`CDP connect timed out after ${timeoutMs} ms`)); }, timeoutMs);
      ws.addEventListener('open', () => { clearTimeout(timer); resolve(); }, { once: true });
      ws.addEventListener('error', () => { clearTimeout(timer); reject(new CdpError(`CDP connect failed: ${url}`)); }, { once: true });
    });
    return new CdpClient(ws);
  }

  private onMessage(raw: string) {
    let msg: CdpParams;
    try { msg = JSON.parse(raw); }
    catch { return; }
    if (typeof msg.id === 'number') {
      const p = this.pending.get(msg.id);
      if (!p) { return; }
      this.pending.delete(msg.id);
      clearTimeout(p.timer);
      if (msg.error) { p.reject(new CdpError(String(msg.error.message ?? 'CDP error'), msg.error.code)); }
      else { p.resolve(msg.result ?? {}); }
    }
    else if (typeof msg.method === 'string') {
      for (const fn of [...(this.listeners.get(msg.method) ?? [])]) { fn(msg.params ?? {}, typeof msg.sessionId === 'string' ? msg.sessionId : undefined); }
    }
  }

  /** Call a CDP method; rejects on a protocol error, a closed socket or after `timeoutMs`. */
  async send(method: string, params: CdpParams = {}, timeoutMs = 30_000, sessionId?: string): Promise<CdpParams> {
    if (this.isClosed) { return Promise.reject(new CdpError(`CDP connection closed (${method})`)); }
    const id = this.nextId++;
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        this.pending.delete(id);
        reject(new CdpError(`CDP ${method} timed out after ${timeoutMs} ms`));
      }, timeoutMs);
      this.pending.set(id, { resolve, reject, timer });
      this.ws.send(JSON.stringify(sessionId ? { id, method, params, sessionId } : { id, method, params }));
    });
  }

  /** Subscribe to an event; returns the unsubscribe function. */
  on(method: string, fn: Listener): () => void {
    const set = this.listeners.get(method) ?? new Set<Listener>();
    set.add(fn);
    this.listeners.set(method, set);
    return () => { set.delete(fn); };
  }

  /** Resolve with the params of the next event (that passes `predicate`), or reject after `timeoutMs`. */
  async once(method: string, predicate?: (params: CdpParams) => boolean, timeoutMs = 30_000): Promise<CdpParams> {
    return new Promise((resolve, reject) => {
      let timer: ReturnType<typeof setTimeout> | undefined;
      const off = this.on(method, (params) => {
        if (predicate && !predicate(params)) { return; }
        clearTimeout(timer);
        off();
        resolve(params);
      });
      timer = setTimeout(() => { off(); reject(new CdpError(`CDP event ${method} not seen within ${timeoutMs} ms`)); }, timeoutMs);
    });
  }

  close() {
    if (!this.isClosed) { this.ws.close(); }
  }
}
