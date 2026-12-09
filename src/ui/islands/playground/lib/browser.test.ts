// @vitest-environment jsdom

import { describe, expect, test } from 'vitest';
import { syncPlaygroundUrl } from './browser';

describe('syncPlaygroundUrl', () => {
  test('updates the url search param', () => {
    window.history.replaceState({}, '', '/playground');
    syncPlaygroundUrl('https://example.com');
    expect(window.location.search).toBe('?url=https%3A%2F%2Fexample.com');
  });
});
