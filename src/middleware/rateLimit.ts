import type { Context, MiddlewareHandler, Next } from 'hono';
import { RateLimiter, rateLimiter } from '../lib/rateLimiter';
import { createModuleLogger } from '../lib/logger';
import { getRateLimitConfig, TRUST_PROXY } from '../config';
import { rateLimitErrorResponse } from '../lib/errors';

const logger = createModuleLogger('rateLimit');

export interface RateLimitOptions {
  limiter: RateLimiter;
  /** Identify clients by the first X-Forwarded-For entry instead of one shared bucket. */
  trustProxy: boolean;
  maxRequests: number;
  windowMs: number;
}

export function createRateLimit({
  limiter,
  trustProxy,
  maxRequests,
  windowMs,
}: RateLimitOptions): MiddlewareHandler {
  return async (c: Context, next: Next) => {
    const identifier = trustProxy
      ? c.req.header('x-forwarded-for')?.split(',')[0]?.trim() || 'unknown'
      : 'global';

    const result = limiter.checkLimit(identifier, maxRequests, windowMs);

    if (!result.allowed) {
      logger.warn({ identifier, maxRequests, windowMs }, 'Rate limit exceeded');
      c.header('Retry-After', String(result.retryAfterSeconds));
      return rateLimitErrorResponse(c);
    }

    await next();
  };
}

/** Production middleware: shared limiter and validated runtime config. */
export function rateLimitMiddleware(): MiddlewareHandler {
  return createRateLimit({
    limiter: rateLimiter,
    trustProxy: TRUST_PROXY,
    ...getRateLimitConfig(),
  });
}
