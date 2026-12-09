import type { PlaygroundError } from './types';

export function playgroundErrorTitle(error: PlaygroundError): string {
  switch (error.kind) {
    case 'validation':
      return 'Invalid URL';
    case 'rate_limit':
      return 'Rate limited';
    case 'network':
      return 'Network error';
    case 'invalid_response':
      return 'Server error';
    case 'render':
      return 'Display error';
    case 'crawl':
      if (error.errorType === 'invalid_url') return 'Invalid URL';
      if (error.errorType === 'timeout') return 'Request timed out';
      if (error.errorType === 'fetch_failed') return 'Fetch failed';
      return 'Crawl failed';
  }
}

export function formatValidationDetails(details: unknown): string[] {
  if (details === undefined || details === null) return [];

  if (Array.isArray(details)) {
    return details.flatMap((item) => {
      if (typeof item === 'string') return [item];
      if (
        typeof item === 'object' &&
        item !== null &&
        'message' in item &&
        typeof item.message === 'string'
      ) {
        const path =
          'path' in item && Array.isArray(item.path)
            ? `${item.path.join('.')}: `
            : '';
        return [`${path}${item.message}`];
      }
      return [JSON.stringify(item)];
    });
  }

  if (typeof details === 'string') return [details];
  return [JSON.stringify(details, null, 2)];
}
