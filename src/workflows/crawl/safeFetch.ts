import type { LookupFunction } from 'node:net';
import { Agent, fetch as undiciFetch } from 'undici';
import { anyAbortSignal } from '../../lib/abortSignal';
import { crawlFailure } from './errors';
import { resolveSafeCrawlTarget, type LookupAll } from './urlSafety';

const FETCH_TIMEOUT_MS = 15_000;
const MAX_REDIRECTS = 5;
const REDIRECT_STATUSES = [301, 302, 303, 307, 308];

type FetchFn = typeof undiciFetch;
export type SafeResponse = Awaited<ReturnType<FetchFn>>;

export interface SafeFetchDeps {
  resolve?: LookupAll;
  fetch?: FetchFn;
}

export interface SafeFetchResult {
  response: SafeResponse;
  /** Releases the connection; call after the body has been read. */
  close: () => Promise<void>;
}

/**
 * Builds a DNS lookup that only returns the already-validated addresses.
 * Connecting through it means a second DNS answer (DNS rebinding) can never
 * redirect the request to a private address.
 */
export function createPinnedLookup(
  addresses: { address: string; family: number }[],
): LookupFunction {
  return (_hostname, options, callback) => {
    if (options.all) {
      callback(null, addresses);
      return;
    }
    const [first] = addresses;
    callback(null, first.address, first.family);
  };
}

/**
 * Fetches a URL, following redirects manually. Every hop is validated by the
 * URL-safety rules and connects only to the addresses that were validated.
 */
export async function safeFetch(
  initialUrl: string,
  options: { signal?: AbortSignal; headers?: Record<string, string> } = {},
  deps: SafeFetchDeps = {},
): Promise<SafeFetchResult> {
  const doFetch = deps.fetch ?? undiciFetch;
  let currentUrl = initialUrl;

  for (let redirects = 0; redirects <= MAX_REDIRECTS; redirects += 1) {
    const { url, addresses } = await resolveSafeCrawlTarget(
      currentUrl,
      deps.resolve,
    );
    const dispatcher = new Agent({
      connect: { lookup: createPinnedLookup(addresses) },
    });
    const close = () => dispatcher.destroy();
    const timeoutSignal = AbortSignal.timeout(FETCH_TIMEOUT_MS);
    const signal = options.signal
      ? anyAbortSignal([options.signal, timeoutSignal])
      : timeoutSignal;

    let response: SafeResponse;
    try {
      response = await doFetch(url, {
        dispatcher,
        signal,
        redirect: 'manual',
        headers: options.headers,
      });
    } catch (error) {
      await close();
      throw error;
    }

    if (!REDIRECT_STATUSES.includes(response.status)) {
      return { response, close };
    }
    const location = response.headers.get('location');
    if (!location) return { response, close };

    await response.body?.cancel();
    await close();
    currentUrl = new URL(location, url).toString();
  }

  throw crawlFailure({
    type: 'network_error',
    message: 'Too many redirects',
  });
}
