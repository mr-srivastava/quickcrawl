import { Hono, type MiddlewareHandler } from 'hono';
import type { RequestIdVariables } from 'hono/request-id';
import { errorHandler, validationErrorResponse } from '../lib/errors';
import { createModuleLogger } from '../lib/logger';
import type { Crawler } from '../services/types';
import { CrawlRequestSchema } from '../contracts/crawl';

export interface CrawlRoutesDependencies {
  crawler: Crawler;
  rateLimit: MiddlewareHandler;
}

export function createCrawlRoutes({
  crawler,
  rateLimit,
}: CrawlRoutesDependencies): Hono<{ Variables: RequestIdVariables }> {
  const routes = new Hono<{ Variables: RequestIdVariables }>();
  const apiLogger = createModuleLogger('api');

  routes.post('/crawl', rateLimit, async (c) => {
    const requestId = c.get('requestId');
    const requestLogger = apiLogger.child({ requestId });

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

      const { url } = parsed.data;
      requestLogger.info({ url }, 'Crawl request received');

      const result = await crawler.crawlUrl(url, {
        signal: c.req.raw.signal,
      });

      return result.success
        ? c.json(result, 200)
        : errorHandler(result.error, c);
    } catch (error) {
      return errorHandler(error, c);
    }
  });

  return routes;
}
