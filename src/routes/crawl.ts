import { load } from 'cheerio';
import { bodyLimit } from 'hono/body-limit';
import { z } from 'zod';
import { Hono, type MiddlewareHandler } from 'hono';
import { errorHandler, validationErrorResponse } from '../lib/errors';
import { createModuleLogger } from '../lib/logger';
import type { Crawler } from '../services/types';
import { CrawlRequestSchema } from '../contracts/crawl';

const HtmlFragments = z.object({ html: z.array(z.string()).min(1).max(3) });

function toText(html: string): string {
  const fragment = load(html, {}, false);
  const decoded = fragment.root().text();
  const $ = !html.includes("<") && decoded.includes("<") ? load(decoded, {}, false) : fragment;

  $("script, style, template").remove();
  $("li").prepend("\n• ");
  $("br").replaceWith("\n");
  $("p, div, ul, ol, h1, h2, h3, h4, h5, h6, tr").append("\n\n");

  return $.root()
    .text()
    .replace(/[^\S\n]+/g, " ")
    .replace(/ ?\n ?/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

export interface CrawlRoutesDependencies {
  crawler: Crawler;
  rateLimit: MiddlewareHandler;
}

export function createCrawlRoutes({
  crawler,
  rateLimit,
}: CrawlRoutesDependencies): Hono {
  const routes = new Hono();
  const requestLogger = createModuleLogger('api');

  routes.post('/crawl', rateLimit, async (c) => {
    try {
      let body: unknown;
      try {
        body = await c.req.json();
      } catch (error) {
        requestLogger.warn(
          { err: error instanceof Error ? error : undefined },
          'Invalid JSON input',
        );
        return validationErrorResponse(c, []);
      }

      const parsed = CrawlRequestSchema.safeParse(body);
      if (!parsed.success) {
        requestLogger.warn({ issues: parsed.error.issues }, 'Invalid input');
        return validationErrorResponse(c, parsed.error.issues);
      }

      const { url, includeJsonLd } = parsed.data;
      requestLogger.info({ url }, 'Crawl request received');

      const result = await crawler.crawlUrl(url, {
        signal: c.req.raw.signal,
        ...(includeJsonLd && { includeJsonLd }),
      });

      return result.success
        ? c.json(result, 200)
        : errorHandler(result.error, c);
    } catch (error) {
      return errorHandler(error, c);
    }
  });

  routes.post("/html-to-text", rateLimit, bodyLimit({ maxSize: 1024 * 1024 }), async (c) => {
    const body: unknown = await c.req.json().catch(() => null);
    const parsed = HtmlFragments.safeParse(body);
    if (!parsed.success) return validationErrorResponse(c, parsed.error.issues);

    return c.json({ text: parsed.data.html.map(toText) });
  });

  return routes;
}
