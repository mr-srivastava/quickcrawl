import { describe, expect, test } from 'vitest';
import { resolveSafeCrawlTarget } from './urlSafety';

const resolvesTo = (address: string) => async () => [{ address }];

describe('resolveSafeCrawlTarget', () => {
  test('accepts HTTP and HTTPS URLs resolving to public addresses', async () => {
    expect(
      (
        await resolveSafeCrawlTarget(
          'https://example.com/path',
          resolvesTo('93.184.216.34'),
        )
      ).url.hostname,
    ).toBe('example.com');
  });

  test.each([
    ['loopback', '127.0.0.1'],
    ['private', '10.0.0.1'],
    ['link-local', '169.254.169.254'],
    ['IPv6 loopback', '::1'],
    ['IPv6 private', 'fd00::1'],
    ['IPv6 unspecified', '::'],
    ['IPv4-mapped loopback (dotted)', '::ffff:127.0.0.1'],
    ['IPv4-mapped loopback (hex)', '::ffff:7f00:1'],
    ['IPv4-mapped metadata (hex)', '::ffff:a9fe:a9fe'],
    ['IPv4-compatible loopback', '::7f00:1'],
    ['NAT64 loopback', '64:ff9b::7f00:1'],
    ['NAT64 private (dotted)', '64:ff9b::10.0.0.1'],
    ['NAT64 local-use', '64:ff9b:1::1'],
    ['6to4 loopback', '2002:7f00:1::'],
    ['link-local', 'fe80::1'],
    ['site-local', 'fec0::1'],
    ['multicast', 'ff02::1'],
    ['documentation', '2001:db8::1'],
    ['Teredo', '2001:0:4136:e378:8000:63bf:3fff:fdd2'],
  ])('rejects %s addresses', async (_, address) => {
    await expect(
      resolveSafeCrawlTarget('https://example.com', resolvesTo(address)),
    ).rejects.toMatchObject({
      type: 'invalid_url',
    });
  });

  test('rejects a host if any DNS answer is private', async () => {
    await expect(
      resolveSafeCrawlTarget('https://example.com', async () => [
        { address: '93.184.216.34' },
        { address: '127.0.0.1' },
      ]),
    ).rejects.toMatchObject({ type: 'invalid_url' });
  });

  test('rejects credentials and non-HTTP schemes', async () => {
    await expect(
      resolveSafeCrawlTarget(
        'https://user:secret@example.com',
        resolvesTo('93.184.216.34'),
      ),
    ).rejects.toMatchObject({ type: 'invalid_url' });
    await expect(
      resolveSafeCrawlTarget('ftp://example.com', resolvesTo('93.184.216.34')),
    ).rejects.toMatchObject({ type: 'invalid_url' });
  });

  test.each([
    ['public IPv6', '2606:4700:4700::1111'],
    ['IPv4-mapped public (hex)', '::ffff:5db8:d822'],
    ['NAT64 public', '64:ff9b::5db8:d822'],
    ['6to4 public', '2002:5db8:d822::'],
  ])('accepts %s addresses', async (_, address) => {
    await expect(
      resolveSafeCrawlTarget('https://example.com', resolvesTo(address)),
    ).resolves.toMatchObject({ url: expect.any(URL) });
  });

  test.each([
    'http://[::ffff:7f00:1]/',
    'http://[::ffff:127.0.0.1]/',
    'http://[64:ff9b::7f00:1]/',
  ])('rejects IP-literal URL %s', async (url) => {
    await expect(resolveSafeCrawlTarget(url)).rejects.toMatchObject({
      type: 'invalid_url',
    });
  });
});
