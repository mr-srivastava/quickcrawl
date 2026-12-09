import { describe, expect, test } from 'vitest';
import {
  CrawlRequestSchema,
  parseCrawlApiResponse,
  toCrawlResultData,
} from './crawl';

describe('CrawlRequestSchema', () => {
  test('accepts HTTP and HTTPS URLs', () => {
    expect(
      CrawlRequestSchema.safeParse({ url: 'https://example.com' }).success,
    ).toBe(true);
    expect(
      CrawlRequestSchema.safeParse({ url: 'http://example.com' }).success,
    ).toBe(true);
  });

  test.each(['not a url', '', 42, null, undefined])(
    'rejects invalid URL value %j without throwing',
    (url) => {
      expect(CrawlRequestSchema.safeParse({ url }).success).toBe(false);
    },
  );

  test('reports the offending field path as plain keys', () => {
    const result = CrawlRequestSchema.safeParse({ url: 'ftp://example.com' });
    expect(result.error?.issues[0]).toMatchObject({
      path: ['url'],
      message: 'URL must use HTTP or HTTPS',
    });
  });

  test('rejects non-HTTP URLs', () => {
    expect(
      CrawlRequestSchema.safeParse({ url: 'ftp://example.com' }).success,
    ).toBe(false);
  });
});

describe('parseCrawlApiResponse', () => {
  test('accepts a successful crawl envelope', () => {
    expect(
      parseCrawlApiResponse({
        success: true,
        data: {
          markdown: '# Example',
          title: 'Example',
          metadata: { description: 'Example description' },
        },
      }),
    ).toEqual({
      success: true,
      data: {
        markdown: '# Example',
        title: 'Example',
        metadata: { description: 'Example description' },
      },
    });
  });

  test('accepts a public error envelope', () => {
    expect(
      parseCrawlApiResponse({
        success: false,
        error: {
          type: 'validation_error',
          message: 'Invalid input',
          details: [],
        },
      }),
    ).toEqual({
      success: false,
      error: {
        type: 'validation_error',
        message: 'Invalid input',
        details: [],
      },
    });
  });

  test.each([null, '{', { ok: true }, { success: true, data: {} }])(
    'rejects invalid response shapes',
    (value) => {
      expect(parseCrawlApiResponse(value)).toBeUndefined();
    },
  );
});

describe('toCrawlResultData', () => {
  test('removes undefined metadata entries', () => {
    expect(
      toCrawlResultData({
        markdown: '# Example',
        title: 'Example',
        metadata: { description: 'Visible', author: undefined },
      }),
    ).toEqual({
      markdown: '# Example',
      title: 'Example',
      metadata: { description: 'Visible' },
    });
  });
});
