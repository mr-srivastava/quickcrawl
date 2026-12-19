import type { CrawlResult, CrawlResultData } from '../contracts/crawl';
import type { Cache } from '../lib/cache';
import { createModuleLogger } from '../lib/logger';
import type { Crawler, CrawlOptions } from './types';

export type { Crawler, CrawlOptions } from './types';

/** One shared crawl that several callers are waiting on. */
interface InFlightCrawl {
  promise: Promise<CrawlResult>;
  controller: AbortController;
  waiters: number;
}

/**
 * Same page, same key: equivalent spellings (trailing slash on a bare host,
 * a #fragment) must not be cached or crawled separately.
 */
function cacheKey(url: string): string {
  try {
    const parsed = new URL(url);
    parsed.hash = '';
    return parsed.href;
  } catch {
    return url;
  }
}

export class CachedCrawlService implements Crawler {
  private readonly log = createModuleLogger('CachedCrawlService');
  private readonly inFlight = new Map<string, InFlightCrawl>();

  constructor(
    private readonly crawlService: Crawler,
    private readonly cache: Cache<string, CrawlResultData>,
  ) {}

  async crawlUrl(
    url: string,
    options: CrawlOptions = {},
  ): Promise<CrawlResult> {
    const key = options.includeJsonLd ? `jsonld:${cacheKey(url)}` : cacheKey(url);
    const cached = this.cache.get(key);
    if (cached) {
      this.log.info({ url }, 'Cache hit');
      return { success: true, data: cached };
    }

    let crawl = this.inFlight.get(key);
    if (crawl && !crawl.controller.signal.aborted) {
      this.log.debug({ url }, 'Joining in-flight crawl');
    } else {
      this.log.debug({ url }, 'Cache miss');
      crawl = this.startCrawl(key, url, options.includeJsonLd);
    }
    return this.join(crawl, options.signal);
  }

  private startCrawl(key: string, url: string, includeJsonLd?: boolean): InFlightCrawl {
    const controller = new AbortController();
    const crawl: InFlightCrawl = {
      controller,
      waiters: 0,
      promise: this.crawlService
        .crawlUrl(url, { signal: controller.signal, ...(includeJsonLd && { includeJsonLd }) })
        .then((result) => {
          if (result.success) this.cache.set(key, result.data);
          return result;
        })
        .finally(() => {
          // A newer crawl may have replaced this one after it was cancelled.
          if (this.inFlight.get(key) === crawl) this.inFlight.delete(key);
        }),
    };
    this.inFlight.set(key, crawl);
    return crawl;
  }

  /**
   * Waits for a shared crawl. The crawl is cancelled only when every caller
   * waiting on it has cancelled, so one client leaving doesn't fail the rest.
   */
  private join(
    crawl: InFlightCrawl,
    signal: AbortSignal | undefined,
  ): Promise<CrawlResult> {
    crawl.waiters += 1;
    if (!signal) return crawl.promise;

    const leave = () => {
      crawl.waiters -= 1;
      if (crawl.waiters === 0) crawl.controller.abort(signal.reason);
    };
    if (signal.aborted) {
      leave();
    } else {
      signal.addEventListener('abort', leave, { once: true });
      const stopListening = () => signal.removeEventListener('abort', leave);
      void crawl.promise.then(stopListening, stopListening);
    }
    return crawl.promise;
  }
}
