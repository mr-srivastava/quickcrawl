import { Hono } from 'hono';
import { describe, expect, test } from 'vitest';
import { RateLimiter } from '../lib/rateLimiter';
import { createRateLimit, type RateLimitOptions } from './rateLimit';

function createTestApp(
  options: Partial<RateLimitOptions> & { now?: () => number } = {},
) {
  const { now, ...rest } = options;
  const app = new Hono();
  app.use(
    '*',
    createRateLimit({
      limiter: new RateLimiter(now),
      trustProxy: false,
      maxRequests: 2,
      windowMs: 60_000,
      ...rest,
    }),
  );
  app.get('/', (c) => c.text('ok'));
  return app;
}

function get(app: Hono, forwardedFor?: string) {
  return app.request('/', {
    headers: forwardedFor ? { 'x-forwarded-for': forwardedFor } : {},
  });
}

describe('createRateLimit', () => {
  test('allows requests up to the limit then responds 429 with Retry-After', async () => {
    const app = createTestApp();
    expect((await get(app)).status).toBe(200);
    expect((await get(app)).status).toBe(200);

    const limited = await get(app);
    expect(limited.status).toBe(429);
    expect(limited.headers.get('retry-after')).toBe('60');
    expect(await limited.json()).toEqual({
      success: false,
      error: { type: 'rate_limit', message: 'Rate limit exceeded' },
    });
  });

  test('shares one bucket for everyone when proxy headers are untrusted', async () => {
    const app = createTestApp({ trustProxy: false });
    await get(app, '1.1.1.1');
    await get(app, '2.2.2.2');
    expect((await get(app, '3.3.3.3')).status).toBe(429);
  });

  test('buckets by the first X-Forwarded-For entry when the proxy is trusted', async () => {
    const app = createTestApp({ trustProxy: true });
    await get(app, '1.1.1.1, 10.0.0.1');
    await get(app, '1.1.1.1, 10.0.0.2');
    expect((await get(app, '1.1.1.1, 10.0.0.3')).status).toBe(429);
    expect((await get(app, '2.2.2.2')).status).toBe(200);
  });

  test('falls back to a shared unknown bucket without a usable header', async () => {
    const app = createTestApp({ trustProxy: true });
    await get(app);
    await get(app, '  ');
    expect((await get(app)).status).toBe(429);
  });

  test('ignores X-Forwarded-For when the proxy is not trusted', async () => {
    const app = createTestApp({ trustProxy: false, maxRequests: 1 });
    await get(app, '1.1.1.1');
    expect((await get(app, '9.9.9.9')).status).toBe(429);
  });

  test('allows requests again after the window passes', async () => {
    let now = 1_000;
    const app = createTestApp({ now: () => now });
    await get(app);
    await get(app);
    expect((await get(app)).status).toBe(429);

    now += 60_001;
    expect((await get(app)).status).toBe(200);
  });
});
