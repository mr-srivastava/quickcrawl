import { z } from 'zod';

function isHttpUrl(value: string): boolean {
  try {
    const { protocol } = new URL(value);
    return protocol === 'http:' || protocol === 'https:';
  } catch {
    return false;
  }
}

/** A URL that uses the HTTP or HTTPS protocol. */
export const httpUrl = z.url().refine(isHttpUrl, 'URL must use HTTP or HTTPS');
