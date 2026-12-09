// @vitest-environment jsdom

import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { loadRecentUrls, rememberUrl } from './history';

const STORAGE_KEY = 'quickcrawl:recent-urls';

beforeEach(() => {
  sessionStorage.clear();
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe('recent URL history', () => {
  test('starts empty', () => {
    expect(loadRecentUrls()).toEqual([]);
  });

  test('stores the newest URL first and trims whitespace', () => {
    rememberUrl('https://a.example');
    expect(rememberUrl('  https://b.example  ')).toEqual([
      'https://b.example',
      'https://a.example',
    ]);
    expect(loadRecentUrls()).toEqual([
      'https://b.example',
      'https://a.example',
    ]);
  });

  test('moves a repeated URL to the front without duplicating it', () => {
    rememberUrl('https://a.example');
    rememberUrl('https://b.example');
    expect(rememberUrl('https://a.example')).toEqual([
      'https://a.example',
      'https://b.example',
    ]);
  });

  test('keeps at most six URLs', () => {
    for (let i = 1; i <= 8; i += 1) rememberUrl(`https://${i}.example`);
    const urls = loadRecentUrls();
    expect(urls).toHaveLength(6);
    expect(urls[0]).toBe('https://8.example');
    expect(urls).not.toContain('https://1.example');
  });

  test('ignores blank input', () => {
    rememberUrl('https://a.example');
    expect(rememberUrl('   ')).toEqual(['https://a.example']);
  });

  test('recovers from corrupt or unexpected stored data', () => {
    sessionStorage.setItem(STORAGE_KEY, '{not json');
    expect(loadRecentUrls()).toEqual([]);

    sessionStorage.setItem(STORAGE_KEY, JSON.stringify({ a: 1 }));
    expect(loadRecentUrls()).toEqual([]);

    sessionStorage.setItem(
      STORAGE_KEY,
      JSON.stringify(['https://a.example', 42, null]),
    );
    expect(loadRecentUrls()).toEqual(['https://a.example']);
  });

  test('still returns the new list when storage writes fail', () => {
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new DOMException('Quota exceeded', 'QuotaExceededError');
    });
    expect(rememberUrl('https://a.example')).toEqual(['https://a.example']);
  });
});
