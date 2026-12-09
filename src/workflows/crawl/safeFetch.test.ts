import { describe, expect, test, vi } from 'vitest';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { Agent, fetch as realFetch } from 'undici';
import { createPinnedLookup, safeFetch, type SafeFetchDeps } from './safeFetch';

type Init = { dispatcher?: unknown };
const publicResolve = async () => [{ address: '93.184.216.34' }];

function fakeFetch(
  responses: Response[],
): NonNullable<SafeFetchDeps['fetch']> & { calls: { url: URL; init: Init }[] } {
  const calls: { url: URL; init: Init }[] = [];
  const impl = (async (url: URL, init: Init) => {
    calls.push({ url, init });
    const next = responses.shift();
    if (!next) throw new Error('unexpected extra fetch');
    return next;
  }) as unknown as NonNullable<SafeFetchDeps['fetch']> & {
    calls: typeof calls;
  };
  impl.calls = calls;
  return impl;
}

const redirectTo = (location: string, status = 302) =>
  new Response(null, { status, headers: { location } });

describe('createPinnedLookup', () => {
  const addresses = [
    { address: '93.184.216.34', family: 4 },
    { address: '2606:2800:220:1::1', family: 6 },
  ];

  test('returns every validated address when asked for all', () => {
    const callback = vi.fn<(...args: unknown[]) => void>();
    createPinnedLookup(addresses)('example.com', { all: true }, callback);
    expect(callback).toHaveBeenCalledWith(null, addresses);
  });

  test('returns the first validated address otherwise', () => {
    const callback = vi.fn<(...args: unknown[]) => void>();
    createPinnedLookup(addresses)('example.com', {}, callback);
    expect(callback).toHaveBeenCalledWith(null, '93.184.216.34', 4);
  });

  test('ignores the hostname it is asked about', () => {
    const callback = vi.fn<(...args: unknown[]) => void>();
    createPinnedLookup(addresses)('attacker.test', { all: true }, callback);
    expect(callback).toHaveBeenCalledWith(null, addresses);
  });
});

describe('safeFetch', () => {
  test('connects through a pinned dispatcher and never follows redirects itself', async () => {
    const fetch = fakeFetch([new Response('ok')]);
    const { response, close } = await safeFetch(
      'https://example.com/a',
      {},
      { resolve: publicResolve, fetch },
    );

    expect(await response.text()).toBe('ok');
    expect(fetch.calls[0].init.dispatcher).toBeInstanceOf(Agent);
    await close();
  });

  test('follows a redirect to another safe URL', async () => {
    const fetch = fakeFetch([redirectTo('/next'), new Response('final')]);
    const { response } = await safeFetch(
      'https://example.com/a',
      {},
      { resolve: publicResolve, fetch },
    );

    expect(await response.text()).toBe('final');
    expect(fetch.calls.map((c) => c.url.href)).toEqual([
      'https://example.com/a',
      'https://example.com/next',
    ]);
  });

  test('rejects a redirect to a private address', async () => {
    const fetch = fakeFetch([redirectTo('http://169.254.169.254/latest')]);
    await expect(
      safeFetch('https://example.com', {}, { resolve: publicResolve, fetch }),
    ).rejects.toMatchObject({ type: 'invalid_url' });
    expect(fetch.calls).toHaveLength(1);
  });

  test('rejects a redirect whose hostname resolves privately', async () => {
    const fetch = fakeFetch([redirectTo('https://internal.example/')]);
    const resolve = async (host: string) => [
      { address: host === 'internal.example' ? '10.0.0.5' : '93.184.216.34' },
    ];
    await expect(
      safeFetch('https://example.com', {}, { resolve, fetch }),
    ).rejects.toMatchObject({ type: 'invalid_url' });
  });

  test('never fetches an unsafe initial URL', async () => {
    const fetch = fakeFetch([]);
    await expect(
      safeFetch('http://127.0.0.1/', {}, { fetch }),
    ).rejects.toMatchObject({ type: 'invalid_url' });
    expect(fetch.calls).toHaveLength(0);
  });

  test('stops after too many redirects', async () => {
    const fetch = fakeFetch(
      Array.from({ length: 7 }, () => redirectTo('/loop')),
    );
    await expect(
      safeFetch('https://example.com', {}, { resolve: publicResolve, fetch }),
    ).rejects.toMatchObject({
      type: 'network_error',
      message: 'Too many redirects',
    });
  });

  test('returns a redirect response that has no Location header', async () => {
    const fetch = fakeFetch([new Response(null, { status: 302 })]);
    const { response } = await safeFetch(
      'https://example.com',
      {},
      { resolve: publicResolve, fetch },
    );
    expect(response.status).toBe(302);
  });
});

describe('pinned connection (real socket)', () => {
  test('connects to the pinned address regardless of the hostname', async () => {
    const server = createServer((_req, res) => res.end('from pinned host'));
    await new Promise<void>((resolve) =>
      server.listen(0, '127.0.0.1', resolve),
    );
    const { port } = server.address() as AddressInfo;
    const dispatcher = new Agent({
      connect: {
        lookup: createPinnedLookup([{ address: '127.0.0.1', family: 4 }]),
      },
    });

    try {
      // This hostname does not exist in DNS; only the pinned lookup can reach it.
      const response = await realFetch(
        `http://does-not-resolve.invalid:${port}/`,
        { dispatcher },
      );
      expect(await response.text()).toBe('from pinned host');
    } finally {
      await dispatcher.destroy();
      await new Promise((resolve) => server.close(resolve));
    }
  });
});
