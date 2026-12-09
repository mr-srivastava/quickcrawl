import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { CacheService } from './cache';

describe('CacheService', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  test('returns stored values and undefined for unknown keys', () => {
    const cache = new CacheService<string, number>(1_000, 3);
    cache.set('a', 1);
    expect(cache.get('a')).toBe(1);
    expect(cache.get('missing')).toBeUndefined();
  });

  test('expires entries after the TTL', () => {
    const cache = new CacheService<string, number>(1_000, 3);
    cache.set('a', 1);
    vi.advanceTimersByTime(1_000);
    expect(cache.get('a')).toBe(1);
    vi.advanceTimersByTime(1);
    expect(cache.get('a')).toBeUndefined();
  });

  test('evicts the oldest entry when full', () => {
    const cache = new CacheService<string, number>(1_000, 2);
    cache.set('a', 1);
    cache.set('b', 2);
    cache.set('c', 3);
    expect(cache.get('a')).toBeUndefined();
    expect(cache.get('b')).toBe(2);
    expect(cache.get('c')).toBe(3);
  });

  test('re-setting a key refreshes its position and TTL', () => {
    const cache = new CacheService<string, number>(1_000, 2);
    cache.set('a', 1);
    cache.set('b', 2);
    vi.advanceTimersByTime(600);
    cache.set('a', 10);
    cache.set('c', 3);
    expect(cache.get('b')).toBeUndefined();
    expect(cache.get('a')).toBe(10);
    vi.advanceTimersByTime(600);
    expect(cache.get('a')).toBe(10);
  });

  test('does not evict when overwriting an existing key at capacity', () => {
    const cache = new CacheService<string, number>(1_000, 2);
    cache.set('a', 1);
    cache.set('b', 2);
    cache.set('b', 20);
    expect(cache.get('a')).toBe(1);
    expect(cache.get('b')).toBe(20);
  });

  test('delete removes an entry and reports whether it existed', () => {
    const cache = new CacheService<string, number>(1_000, 2);
    cache.set('a', 1);
    expect(cache.delete('a')).toBe(true);
    expect(cache.delete('a')).toBe(false);
    cache.set('b', 2);
    cache.set('c', 3);
    cache.set('d', 4);
    expect(cache.get('b')).toBeUndefined();
    expect(cache.get('c')).toBe(3);
  });
});
