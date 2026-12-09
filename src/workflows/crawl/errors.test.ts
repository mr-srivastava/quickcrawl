import { describe, expect, test } from 'vitest';
import { z } from 'zod';
import { crawlFailure, normalizeCrawlError } from './errors';
import { ApiErrorTypeSchema } from '../../contracts/crawl';
import { CRAWL_ERROR_TYPES, isCrawlError } from './types';

describe('normalizeCrawlError', () => {
  test('returns CrawlError values unchanged', () => {
    const error = { type: 'invalid_url' as const, message: 'Unsafe URL' };
    expect(normalizeCrawlError(error)).toBe(error);
  });

  test('maps AbortError with timeoutMs to a timeout error', () => {
    expect(
      normalizeCrawlError(new DOMException('Aborted', 'AbortError'), {
        timeoutMs: 30_000,
        stage: 'workflow',
      }),
    ).toEqual({
      type: 'timeout',
      timeoutMs: 30_000,
      stage: 'workflow',
    });
  });

  test('maps fetch-like Error messages to network_error', () => {
    const cause = new Error('ECONNREFUSED');
    const error = new Error('fetch failed');
    error.cause = cause;

    expect(normalizeCrawlError(error)).toEqual({
      type: 'network_error',
      message: 'fetch failed',
      cause: cause.toString(),
    });
  });

  test('maps other Error values to unknown', () => {
    const error = new Error('boom');
    expect(normalizeCrawlError(error)).toEqual({
      type: 'unknown',
      message: 'boom',
      cause: error,
    });
  });

  test('maps non-Error values to unknown', () => {
    expect(normalizeCrawlError(42)).toEqual({
      type: 'unknown',
      message: '42',
      cause: 42,
    });
  });

  test('crawlFailure is a real Error with a stack that is still a CrawlError', () => {
    const failure = crawlFailure({
      type: 'invalid_url',
      message: 'Unsafe URL',
    });

    expect(failure).toBeInstanceOf(Error);
    expect(failure.stack).toContain('errors.test.ts');
    expect(failure).toMatchObject({
      type: 'invalid_url',
      message: 'Unsafe URL',
    });
    expect(isCrawlError(failure)).toBe(true);
    expect(normalizeCrawlError(failure)).toBe(failure);
  });

  test('crawlFailure keeps variant-specific fields', () => {
    const failure = crawlFailure({
      type: 'fetch_failed',
      status: 502,
      statusText: 'Bad Gateway',
      url: 'https://example.com',
    });

    expect(failure).toMatchObject({ status: 502, statusText: 'Bad Gateway' });
    expect(isCrawlError(failure)).toBe(true);
  });
});

describe('API error types', () => {
  test('cover every crawl error type plus request-level errors', () => {
    for (const type of CRAWL_ERROR_TYPES) {
      expect(ApiErrorTypeSchema.safeParse(type).success).toBe(true);
    }
    expect(ApiErrorTypeSchema.options).toEqual(
      expect.arrayContaining(['validation_error', 'rate_limit']),
    );
    expect(z.safeParse(ApiErrorTypeSchema, 'made_up').success).toBe(false);
  });
});
