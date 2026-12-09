import { lookup } from 'node:dns/promises';
import { isIP } from 'node:net';
import { crawlFailure, type CrawlFailure } from './errors';

type LookupAddress = { address: string };
export type LookupAll = (hostname: string) => Promise<LookupAddress[]>;

/** A URL that passed safety checks, with the addresses that were validated. */
export interface SafeCrawlTarget {
  url: URL;
  /** Every address the hostname resolved to; all are public. */
  addresses: { address: string; family: 4 | 6 }[];
}

const BLOCKED_HOSTNAMES = new Set(['localhost', 'localhost.localdomain']);

export async function assertSafeCrawlUrl(
  value: string,
  resolve?: LookupAll,
): Promise<URL> {
  return (await resolveSafeCrawlTarget(value, resolve)).url;
}

/**
 * Validates a crawl URL and returns the addresses it resolved to, so callers
 * can connect to exactly those addresses instead of resolving again.
 */
export async function resolveSafeCrawlTarget(
  value: string,
  resolve: LookupAll = async (hostname) => lookup(hostname, { all: true }),
): Promise<SafeCrawlTarget> {
  const url = new URL(value);
  if (url.protocol !== 'http:' && url.protocol !== 'https:') {
    throw invalidUrl('URL must use HTTP or HTTPS');
  }
  if (url.username || url.password) {
    throw invalidUrl('URLs containing credentials are not allowed');
  }

  const hostname = url.hostname
    .toLowerCase()
    .replace(/^\[|\]$/g, '')
    .replace(/\.$/, '');
  if (
    !hostname ||
    BLOCKED_HOSTNAMES.has(hostname) ||
    hostname.endsWith('.localhost')
  ) {
    throw invalidUrl('Local network addresses are not allowed');
  }

  const addresses = isIP(hostname)
    ? [{ address: hostname }]
    : await resolve(hostname);
  if (
    addresses.length === 0 ||
    addresses.some(({ address }) => !isPublicAddress(address))
  ) {
    throw invalidUrl('Private or reserved network addresses are not allowed');
  }

  return {
    url,
    addresses: addresses.map(({ address }) => ({
      address,
      family: isIP(address) === 6 ? 6 : 4,
    })),
  };
}

function invalidUrl(message: string): CrawlFailure {
  return crawlFailure({ type: 'invalid_url', message });
}

function isPublicAddress(address: string): boolean {
  if (isIP(address) === 4) return isPublicIpv4(address);
  if (isIP(address) === 6) return isPublicIpv6(address);
  return false;
}

function isPublicIpv4(address: string): boolean {
  const [a, b, c, d] = address.split('.').map(Number);
  if (
    [a, b, c, d].some(
      (part) => !Number.isInteger(part) || part < 0 || part > 255,
    )
  ) {
    return false;
  }
  return !(
    a === 0 ||
    a === 10 ||
    a === 127 ||
    a >= 224 ||
    (a === 100 && b >= 64 && b <= 127) ||
    (a === 169 && b === 254) ||
    (a === 172 && b >= 16 && b <= 31) ||
    (a === 192 && b === 0 && c === 0) ||
    (a === 192 && b === 0 && c === 2) ||
    (a === 192 && b === 88 && c === 99) ||
    (a === 192 && b === 168) ||
    (a === 198 && (b === 18 || b === 19)) ||
    (a === 198 && b === 51 && c === 100) ||
    (a === 203 && b === 0 && c === 113)
  );
}

/** Parses an IPv6 literal into eight 16-bit groups, or undefined if invalid. */
function parseIpv6(address: string): number[] | undefined {
  let text = address.toLowerCase().replace(/^\[|\]$/g, '');
  const zone = text.indexOf('%');
  if (zone !== -1) text = text.slice(0, zone);

  // Rewrite an embedded dotted IPv4 tail as two hex groups.
  const dotted = text.match(/^(.*:)(\d+\.\d+\.\d+\.\d+)$/);
  if (dotted) {
    const octets = dotted[2].split('.').map(Number);
    if (octets.some((o) => !Number.isInteger(o) || o > 255)) return undefined;
    const hex = (hi: number, lo: number) => ((hi << 8) | lo).toString(16);
    text = `${dotted[1]}${hex(octets[0], octets[1])}:${hex(octets[2], octets[3])}`;
  }

  const halves = text.split('::');
  if (halves.length > 2) return undefined;
  const toGroups = (part: string) => (part === '' ? [] : part.split(':'));
  const head = toGroups(halves[0]);
  const tail = halves.length === 2 ? toGroups(halves[1]) : [];
  const missing = 8 - head.length - tail.length;
  if (halves.length === 2 ? missing < 1 : missing !== 0) return undefined;

  const groups = [...head, ...Array<string>(missing).fill('0'), ...tail];
  const values = groups.map((group) =>
    /^[0-9a-f]{1,4}$/.test(group) ? Number.parseInt(group, 16) : Number.NaN,
  );
  return values.some(Number.isNaN) ? undefined : values;
}

function embeddedIpv4(hi: number, lo: number): string {
  return `${hi >> 8}.${hi & 0xff}.${lo >> 8}.${lo & 0xff}`;
}

function isPublicIpv6(address: string): boolean {
  const g = parseIpv6(address);
  if (!g) return false;

  const firstFiveZero = g.slice(0, 5).every((group) => group === 0);
  // ::/96 covers unspecified, loopback and deprecated IPv4-compatible forms.
  if (firstFiveZero && g[5] === 0) return false;
  // IPv4-mapped (::ffff:0:0/96), including the hex form ::ffff:7f00:1.
  if (firstFiveZero && g[5] === 0xffff) {
    return isPublicIpv4(embeddedIpv4(g[6], g[7]));
  }
  // NAT64 (64:ff9b::/96) translates to the embedded IPv4 address.
  if (
    g[0] === 0x64 &&
    g[1] === 0xff9b &&
    g.slice(2, 6).every((group) => group === 0)
  ) {
    return isPublicIpv4(embeddedIpv4(g[6], g[7]));
  }
  // NAT64 local-use (64:ff9b:1::/48).
  if (g[0] === 0x64 && g[1] === 0xff9b && g[2] === 1) return false;
  // 6to4 (2002::/16) embeds the IPv4 address in groups 1-2.
  if (g[0] === 0x2002) return isPublicIpv4(embeddedIpv4(g[1], g[2]));

  if ((g[0] & 0xfe00) === 0xfc00) return false; // unique local fc00::/7
  if ((g[0] & 0xffc0) === 0xfe80) return false; // link-local fe80::/10
  if ((g[0] & 0xffc0) === 0xfec0) return false; // site-local fec0::/10
  if ((g[0] & 0xff00) === 0xff00) return false; // multicast ff00::/8
  if (g[0] === 0x2001 && g[1] === 0x0db8) return false; // documentation
  if (g[0] === 0x2001 && g[1] === 0) return false; // Teredo
  if (g[0] === 0x0100 && g.slice(1, 4).every((group) => group === 0)) {
    return false; // discard-only 100::/64
  }
  return true;
}
