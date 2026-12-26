import { readFileSync } from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { describe, expect, it } from 'vitest';

const swSource = readFileSync(path.resolve(process.cwd(), 'public/life/sw.js'), 'utf8');

type Listener = (event: Record<string, unknown>) => void;

class FakeResponse {
  readonly body: string;
  readonly status: number;
  readonly headers: Record<string, string>;

  constructor(body: string, init: { status?: number; headers?: Record<string, string> } = {}) {
    this.body = body;
    this.status = init.status ?? 200;
    this.headers = init.headers ?? {};
  }

  get ok(): boolean {
    return this.status >= 200 && this.status < 300;
  }

  clone(): FakeResponse {
    return new FakeResponse(this.body, { status: this.status, headers: this.headers });
  }
}

function createServiceWorker(fetchImpl: (req: unknown) => Promise<FakeResponse>) {
  const listeners: Record<string, Listener[]> = {};
  const putCalls: Array<{ key: string; response: FakeResponse }> = [];
  const store = new Map<string, FakeResponse>();

  const cache = {
    async match(req: string | { url: string }) {
      return store.get(typeof req === 'string' ? req : req.url);
    },
    async put(req: string | { url: string }, response: FakeResponse) {
      const key = typeof req === 'string' ? req : req.url;
      putCalls.push({ key, response });
      store.set(key, response);
    },
    async addAll(items: string[]) {
      for (const item of items) store.set(item, new FakeResponse('', { status: 200 }));
    },
  };

  const caches = {
    async open() {
      return cache;
    },
    async keys() {
      return ['life-os-shell-v1'];
    },
    async delete() {
      return true;
    },
    async match(req: string | { url: string }) {
      return cache.match(req);
    },
  };

  const sandbox: Record<string, unknown> = {
    self: {
      location: { origin: 'https://example.test' },
      addEventListener(type: string, fn: Listener) {
        (listeners[type] ??= []).push(fn);
      },
      skipWaiting() {},
      clients: { claim: async () => undefined },
    },
    caches,
    fetch: fetchImpl,
    Response: FakeResponse,
    URL,
    console,
    Promise,
  };

  vm.runInNewContext(swSource, sandbox);

  async function dispatchFetch(request: Record<string, unknown>) {
    let responsePromise: Promise<FakeResponse> | undefined;
    const event = {
      request,
      respondWith(promise: Promise<FakeResponse>) {
        responsePromise = Promise.resolve(promise);
      },
      waitUntil(promise: Promise<unknown>) {
        void promise;
      },
    };
    for (const listener of listeners.fetch ?? []) listener(event);
    return responsePromise;
  }

  return { dispatchFetch, putCalls, store };
}

const flush = () => new Promise((resolve) => setTimeout(resolve, 0));

describe('life service worker caching', () => {
  it('never caches authenticated navigation HTML', async () => {
    const sw = createServiceWorker(async () => new FakeResponse('<html>viktor@example.com</html>'));
    const response = await sw.dispatchFetch({
      method: 'GET',
      mode: 'navigate',
      url: 'https://example.test/life/settings',
    });
    await flush();
    expect(response?.status).toBe(200);
    expect(sw.putCalls).toEqual([]);
  });

  it('does not serve cached authenticated HTML when the network is unavailable', async () => {
    const sw = createServiceWorker(async () => {
      throw new Error('offline');
    });
    sw.store.set('https://example.test/life', new FakeResponse('<html>private data</html>'));
    const response = await sw.dispatchFetch({
      method: 'GET',
      mode: 'navigate',
      url: 'https://example.test/life',
    });
    expect(response?.status).toBe(503);
    expect(response?.body).not.toContain('private data');
    expect(response?.body).toContain('Повторити');
  });

  it('caches successful static assets', async () => {
    const sw = createServiceWorker(async () => new FakeResponse('png', { status: 200 }));
    const response = await sw.dispatchFetch({
      method: 'GET',
      mode: 'no-cors',
      url: 'https://example.test/life/icons/icon-192.png',
    });
    await flush();
    expect(response?.status).toBe(200);
    expect(sw.putCalls.map((call) => call.key)).toEqual(['https://example.test/life/icons/icon-192.png']);
  });

  it('does not cache failed static asset responses', async () => {
    const sw = createServiceWorker(async () => new FakeResponse('not found', { status: 404 }));
    await sw.dispatchFetch({
      method: 'GET',
      mode: 'no-cors',
      url: 'https://example.test/_next/static/chunk.js',
    });
    await flush();
    expect(sw.putCalls).toEqual([]);
  });
});
