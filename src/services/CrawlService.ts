import { load } from 'cheerio';
import { toCrawlResultData, type CrawlResult } from '../contracts/crawl';
import type { CrawlWorkflow } from '../workflows/crawl/types';
import { normalizeCrawlError } from '../workflows/crawl/errors';
import type { Crawler, CrawlOptions } from './types';
import { createModuleLogger } from '../lib/logger';

const DEFAULT_TIMEOUT_MS = 30_000;

export class CrawlService implements Crawler {
  private readonly log = createModuleLogger('CrawlService');

  constructor(
    private readonly workflow: CrawlWorkflow,
    private readonly timeoutMs: number = DEFAULT_TIMEOUT_MS,
  ) {}

  async crawlUrl(
    url: string,
    options: CrawlOptions = {},
  ): Promise<CrawlResult> {
    const startTime = Date.now();
    this.log.info({ url }, 'Starting crawl');

    try {
      const ctx = await this.workflow.run(
        { stage: 'initial', url },
        { timeoutMs: this.timeoutMs, signal: options.signal },
      );

      const duration = Date.now() - startTime;

      const jsonLd = options.includeJsonLd ? readJsonLd(ctx.html) : undefined;
      const data = toCrawlResultData({
        markdown: ctx.markdown,
        title: ctx.title,
        metadata: ctx.metadata,
        jsonLd,
      });

      this.log.info(
        {
          url,
          duration,
          markdownLength: ctx.markdown.length,
          titleLength: ctx.title?.length,
        },
        'Crawl completed successfully',
      );

      return { success: true, data };
    } catch (err) {
      const error = normalizeCrawlError(err, {
        timeoutMs: this.timeoutMs,
        stage: 'workflow',
      });
      const message = err instanceof Error ? err.message : 'Unknown error';
      this.log.error(
        { url, err: err instanceof Error ? err : undefined, message },
        'Crawl failed',
      );

      return { success: false, error };
    }
  }
}

function readJsonLd(html: string): string[] {
  const $ = load(html);
  return $('script[type="application/ld+json" i]')
    .toArray()
    .map((script) => $(script).text());
}
