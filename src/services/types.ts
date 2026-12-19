import type { CrawlResult } from '../contracts/crawl';

export interface CrawlOptions {
  signal?: AbortSignal;
  includeJsonLd?: boolean;
}

export interface Crawler {
  crawlUrl(url: string, options?: CrawlOptions): Promise<CrawlResult>;
}
