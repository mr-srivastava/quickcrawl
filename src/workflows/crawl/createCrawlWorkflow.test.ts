import { describe, expect, test, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  fetch:
    vi.fn<(url: unknown, init?: { signal?: AbortSignal }) => Promise<never>>(),
}));

vi.mock('undici', async (importOriginal) => ({
  ...(await importOriginal<typeof import('undici')>()),
  fetch: mocks.fetch,
}));

import { createCrawlWorkflow } from './createCrawlWorkflow';

describe('crawl workflow', () => {
  test('aborts active work when its overall timeout expires', async () => {
    let fetchWasAborted = false;
    mocks.fetch.mockImplementation(
      (_url, init) =>
        new Promise<never>((_, reject) => {
          init?.signal?.addEventListener(
            'abort',
            () => {
              fetchWasAborted = true;
              reject(new DOMException('Aborted', 'AbortError'));
            },
            { once: true },
          );
        }),
    );

    await expect(
      createCrawlWorkflow().run(
        { stage: 'initial', url: 'https://93.184.216.34' },
        { timeoutMs: 5 },
      ),
    ).rejects.toMatchObject({ type: 'timeout', stage: 'workflow' });
    await new Promise((resolve) => setTimeout(resolve, 10));
    expect(fetchWasAborted).toBe(true);
  });

  test('does not retry validation failures', async () => {
    mocks.fetch.mockClear();
    await expect(
      createCrawlWorkflow().run({
        stage: 'initial',
        url: 'http://127.0.0.1/',
      }),
    ).rejects.toMatchObject({ type: 'invalid_url' });
    expect(mocks.fetch).not.toHaveBeenCalled();
  });

  test('retries transient network failures', async () => {
    mocks.fetch.mockReset();
    mocks.fetch.mockRejectedValue(new Error('socket hang up'));

    await expect(
      createCrawlWorkflow().run({
        stage: 'initial',
        url: 'https://93.184.216.34',
      }),
    ).rejects.toMatchObject({ type: 'network_error' });
    expect(mocks.fetch).toHaveBeenCalledTimes(3);
  });
});
