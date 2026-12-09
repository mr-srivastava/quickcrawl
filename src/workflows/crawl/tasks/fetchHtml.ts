import pRetry from 'p-retry';
import type { CrawlContext } from '../types';
import type { Task } from '../../../workflow/types';
import { createModuleLogger } from '../../../lib/logger';
import { safeFetch, type SafeFetchResult } from '../safeFetch';
import { crawlFailure } from '../errors';
import { isCrawlError } from '../types';

const taskLogger = createModuleLogger('task:fetchHtml');
const RETRIES = 2;

type Input = Extract<CrawlContext, { stage: 'initial' }>;
type Output = Extract<CrawlContext, { stage: 'fetched' }>;

async function fetchHtmlTask(
  ctx: Input,
  signal?: AbortSignal,
): Promise<Output> {
  taskLogger.debug({ url: ctx.url }, 'Starting HTML fetch');
  const startTime = Date.now();

  let fetched: SafeFetchResult;
  try {
    fetched = await pRetry(
      () =>
        safeFetch(ctx.url, {
          signal,
          headers: {
            'User-Agent': 'Quickcrawl/1.0 (+https://github.com/quickcrawl)',
          },
        }),
      {
        retries: RETRIES,
        signal,
        // Validation and redirect-limit failures are deterministic.
        shouldRetry: ({ error }) => !isCrawlError(error),
        onFailedAttempt: (err) => {
          taskLogger.warn(
            {
              url: ctx.url,
              attempt: err.attemptNumber,
              retriesLeft: err.retriesLeft,
            },
            'Fetch attempt failed, retrying',
          );
        },
      },
    );
  } catch (error) {
    if (isCrawlError(error)) throw error;
    if (signal?.aborted) throw new DOMException('Crawl aborted', 'AbortError');
    throw crawlFailure({
      type: 'network_error',
      message:
        error instanceof Error ? error.message : 'Network request failed',
      cause: error instanceof Error ? error.message : undefined,
    });
  }

  const { response, close } = fetched;
  try {
    return await readResponse(ctx, response, startTime);
  } finally {
    await close();
  }
}

async function readResponse(
  ctx: Input,
  response: SafeFetchResult['response'],
  startTime: number,
): Promise<Output> {
  if (!response.ok) {
    taskLogger.error(
      {
        url: ctx.url,
        status: response.status,
        statusText: response.statusText,
      },
      'Fetch failed with non-OK status',
    );
    throw crawlFailure({
      type: 'fetch_failed',
      status: response.status,
      statusText: response.statusText,
      url: response.url || ctx.url,
    });
  }

  const html = await response.text();
  const titleMatch = html.match(/<title[^>]*>([^<]+)<\/title>/i);
  const title = titleMatch ? titleMatch[1].trim() : undefined;
  const duration = Date.now() - startTime;

  taskLogger.info(
    { url: ctx.url, htmlLength: html.length, duration },
    'HTML fetched successfully',
  );

  return {
    stage: 'fetched',
    url: ctx.url,
    html,
    title,
  };
}

export const fetchHtml: Task<Input, Output> = {
  run: fetchHtmlTask,
} as const;
