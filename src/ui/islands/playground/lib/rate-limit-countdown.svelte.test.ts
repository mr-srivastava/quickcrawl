// @vitest-environment jsdom

import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { RateLimitCountdown } from './rate-limit-countdown.svelte';

describe('RateLimitCountdown', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  test('counts down to zero and clears its timer', () => {
    const countdown = new RateLimitCountdown();
    countdown.start(3);
    expect(countdown.remaining).toBe(3);

    vi.advanceTimersByTime(1000);
    expect(countdown.remaining).toBe(2);

    vi.advanceTimersByTime(2000);
    expect(countdown.remaining).toBe(0);
    expect(vi.getTimerCount()).toBe(0);
  });

  test('stop resets the remaining time and clears the timer', () => {
    const countdown = new RateLimitCountdown();
    countdown.start(5);
    countdown.stop();
    expect(countdown.remaining).toBe(0);
    expect(vi.getTimerCount()).toBe(0);
  });

  test('restarting replaces the previous countdown', () => {
    const countdown = new RateLimitCountdown();
    countdown.start(5);
    vi.advanceTimersByTime(2000);
    countdown.start(10);
    expect(countdown.remaining).toBe(10);
    expect(vi.getTimerCount()).toBe(1);
  });

  test('derives remaining time from a deadline when ticks are delayed', () => {
    const countdown = new RateLimitCountdown();
    countdown.start(3);

    // Simulate a throttled tab: the wall clock jumps before the next tick.
    vi.setSystemTime(Date.now() + 2500);
    vi.advanceTimersByTime(1000);
    expect(countdown.remaining).toBe(0);
    expect(vi.getTimerCount()).toBe(0);
  });
});
