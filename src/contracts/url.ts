import * as v from 'valibot';

function isHttpUrl(value: string): boolean {
  try {
    const { protocol } = new URL(value);
    return protocol === 'http:' || protocol === 'https:';
  } catch {
    return false;
  }
}

/** Rejects anything that is not an HTTP(S) URL. */
export const httpProtocolCheck = v.check(
  isHttpUrl,
  'URL must use HTTP or HTTPS',
);

/** A string that parses as an HTTP(S) URL. */
export const httpUrl = v.pipe(v.string(), httpProtocolCheck);
