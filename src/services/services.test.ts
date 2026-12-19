import { describe, expect, test } from 'vitest';
import { CachedCrawlService, type Crawler } from './CachedCrawlService';
import { CrawlService } from './CrawlService';
import type { CrawlWorkflow } from '../workflows/crawl/types';
import { CacheService } from '../lib/cache';
import type { Cache } from '../lib/cache';
import type { CrawlResult, CrawlResultData } from '../contracts/crawl';

describe('crawl services', () => {
  test('CrawlService preserves typed workflow errors', async () => {
    const workflow: CrawlWorkflow = {
      async run() {
        throw {
          type: 'fetch_failed',
          status: 404,
          statusText: 'Not Found',
          url: 'https://example.com',
        };
      },
    };
    const result = await new CrawlService(workflow).crawlUrl(
      'https://example.com',
    );
    expect(result).toEqual({
      success: false,
      error: {
        type: 'fetch_failed',
        status: 404,
        statusText: 'Not Found',
        url: 'https://example.com',
      },
    });
  });

  test('CachedCrawlService accepts the small crawler interface and caches successes', async () => {
    let calls = 0;
    const values = new Map<string, CrawlResultData>();
    const cache: Cache<string, CrawlResultData> = {
      get: (key) => values.get(key),
      set: (key, value) => {
        values.set(key, value);
      },
    };
    const crawler: Crawler = {
      async crawlUrl() {
        calls += 1;
        return { success: true, data: { markdown: '# Example' } };
      },
    };
    const cached = new CachedCrawlService(crawler, cache);

    expect(await cached.crawlUrl('https://example.com')).toEqual({
      success: true,
      data: { markdown: '# Example' },
    });
    await cached.crawlUrl('https://example.com');
    expect(calls).toBe(1);
  });

  test('returns original JSON-LD only on request, including after cache hits', async () => {
    const block = ' { "description": "A &amp; B" } ';
    const workflow: CrawlWorkflow = {
      async run(initial) {
        return {
          ...initial,
          stage: 'completed',
          html: `<script type="application/ld+json">${block}</script><script type="application/ld+json">{</script>`,
          metadata: {},
          document: 'Example',
          cleanedDocument: 'Example',
          markdown: '# Example',
        };
      },
    };
    const crawler = new CachedCrawlService(
      new CrawlService(workflow),
      new CacheService(60_000, 10),
    );
    const url = 'https://example.com';

    expect(await crawler.crawlUrl(url)).toEqual({
      success: true,
      data: { markdown: '# Example' },
    });
    expect(await crawler.crawlUrl(url, { includeJsonLd: true })).toEqual({
      success: true,
      data: { markdown: '# Example', jsonLd: [block, '{'] },
    });
    expect(await crawler.crawlUrl(url)).toEqual({
      success: true,
      data: { markdown: '# Example' },
    });
  });

  test('CrawlService forwards caller cancellation to the workflow', async () => {
    const controller = new AbortController();
    let receivedSignal: AbortSignal | undefined;
    const workflow: CrawlWorkflow = {
      async run(initial, options) {
        receivedSignal = options?.signal;
        return {
          ...initial,
          stage: 'completed',
          html: '<p>Example</p>',
          metadata: {},
          document: 'Example',
          cleanedDocument: 'Example',
          markdown: '# Example',
        };
      },
    };

    await new CrawlService(workflow).crawlUrl('https://example.com', {
      signal: controller.signal,
    });

    expect(receivedSignal).toBe(controller.signal);
  });

  test('CachedCrawlService propagates caller cancellation on cache misses', async () => {
    const controller = new AbortController();
    let receivedSignal: AbortSignal | undefined;
    const crawler: Crawler = {
      async crawlUrl(_url, options) {
        receivedSignal = options?.signal;
        return { success: true, data: { markdown: '# Example' } };
      },
    };

    await new CachedCrawlService(
      crawler,
      new CacheService(60_000, 10),
    ).crawlUrl('https://example.com', { signal: controller.signal });

    expect(receivedSignal).toBeDefined();
    expect(receivedSignal?.aborted).toBe(false);
  });

  test('CrawlService rejects malformed crawl-error objects', async () => {
    const workflow: CrawlWorkflow = {
      async run() {
        throw { type: 'timeout' };
      },
    };

    const result = await new CrawlService(workflow).crawlUrl(
      'https://example.com',
    );

    expect(result).toEqual({
      success: false,
      error: {
        type: 'unknown',
        message: '[object Object]',
        cause: { type: 'timeout' },
      },
    });
  });

  describe('CachedCrawlService request sharing', () => {
    const page = { markdown: '# Shared' };

    function deferredCrawler() {
      const calls: { url: string; signal?: AbortSignal }[] = [];
      let finish: (result: CrawlResult) => void = () => undefined;
      const crawler: Crawler = {
        crawlUrl(url, options) {
          calls.push({ url, signal: options?.signal });
          return new Promise<CrawlResult>((resolve) => {
            finish = resolve;
            options?.signal?.addEventListener('abort', () =>
              resolve({
                success: false,
                error: { type: 'unknown', message: 'cancelled' },
              }),
            );
          });
        },
      };
      return { crawler, calls, finish: (r: CrawlResult) => finish(r) };
    }

    const newCache = () =>
      new CacheService<string, CrawlResultData>(60_000, 10);

    test('treats a trailing slash and a fragment as the same page', async () => {
      let calls = 0;
      const crawler: Crawler = {
        async crawlUrl() {
          calls += 1;
          return { success: true, data: page };
        },
      };
      const cached = new CachedCrawlService(crawler, newCache());

      await cached.crawlUrl('https://example.com');
      await cached.crawlUrl('https://example.com/');
      await cached.crawlUrl('https://example.com/#top');
      expect(calls).toBe(1);

      await cached.crawlUrl('https://example.com/other');
      expect(calls).toBe(2);
    });

    test('shares one crawl between concurrent callers', async () => {
      const { crawler, calls, finish } = deferredCrawler();
      const cached = new CachedCrawlService(crawler, newCache());

      const first = cached.crawlUrl('https://example.com');
      const second = cached.crawlUrl('https://example.com/');
      finish({ success: true, data: page });

      expect(await first).toEqual({ success: true, data: page });
      expect(await second).toEqual({ success: true, data: page });
      expect(calls).toHaveLength(1);
    });

    test('does not cache or share a failed crawl afterwards', async () => {
      let calls = 0;
      const crawler: Crawler = {
        async crawlUrl() {
          calls += 1;
          return {
            success: false,
            error: { type: 'timeout', timeoutMs: 1, stage: 'workflow' },
          };
        },
      };
      const cached = new CachedCrawlService(crawler, newCache());

      await cached.crawlUrl('https://example.com');
      await cached.crawlUrl('https://example.com');
      expect(calls).toBe(2);
    });

    test('keeps the crawl running while another caller still waits', async () => {
      const { crawler, calls, finish } = deferredCrawler();
      const cached = new CachedCrawlService(crawler, newCache());
      const leaving = new AbortController();

      const first = cached.crawlUrl('https://example.com', {
        signal: leaving.signal,
      });
      const second = cached.crawlUrl('https://example.com');
      leaving.abort();

      expect(calls[0].signal?.aborted).toBe(false);
      finish({ success: true, data: page });
      expect((await first).success).toBe(true);
      expect((await second).success).toBe(true);
    });

    test('cancels the crawl once every caller has cancelled', async () => {
      const { crawler, calls } = deferredCrawler();
      const cached = new CachedCrawlService(crawler, newCache());
      const a = new AbortController();
      const b = new AbortController();

      const first = cached.crawlUrl('https://example.com', {
        signal: a.signal,
      });
      const second = cached.crawlUrl('https://example.com', {
        signal: b.signal,
      });
      a.abort();
      expect(calls[0].signal?.aborted).toBe(false);
      b.abort();

      expect(calls[0].signal?.aborted).toBe(true);
      expect((await first).success).toBe(false);
      expect((await second).success).toBe(false);
    });

    test('starts a fresh crawl instead of joining a cancelled one', async () => {
      const { crawler, calls, finish } = deferredCrawler();
      const cached = new CachedCrawlService(crawler, newCache());
      const gone = new AbortController();

      const cancelled = cached.crawlUrl('https://example.com', {
        signal: gone.signal,
      });
      gone.abort();
      const fresh = cached.crawlUrl('https://example.com');
      expect(calls).toHaveLength(2);

      finish({ success: true, data: page });
      expect((await fresh).success).toBe(true);
      await cancelled;
    });

    test('an already-cancelled caller cancels a crawl it started alone', async () => {
      const { crawler, calls } = deferredCrawler();
      const cached = new CachedCrawlService(crawler, newCache());
      const done = AbortSignal.abort();

      const result = await cached.crawlUrl('https://example.com', {
        signal: done,
      });
      expect(calls[0].signal?.aborted).toBe(true);
      expect(result.success).toBe(false);
    });
  });
});
