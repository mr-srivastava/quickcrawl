import { Writable } from 'node:stream';
import { Hono } from 'hono';
import { requestId } from 'hono/request-id';
import pino from 'pino';
import { describe, expect, test } from 'vitest';
import { requestContext } from '../middleware/requestContext';
import {
  getRequestId,
  requestContextMixin,
  runWithRequestId,
} from './requestContext';

function captureLogger() {
  const lines: Record<string, unknown>[] = [];
  const stream = new Writable({
    write(chunk, _encoding, done) {
      lines.push(JSON.parse(String(chunk)) as Record<string, unknown>);
      done();
    },
  });
  return { lines, log: pino({ mixin: requestContextMixin }, stream) };
}

describe('request context', () => {
  test('has no id outside a request', () => {
    expect(getRequestId()).toBeUndefined();
    expect(requestContextMixin()).toEqual({});
  });

  test('keeps the id across awaits and timers', async () => {
    const seen = await runWithRequestId('abc', async () => {
      await new Promise((resolve) => setTimeout(resolve, 1));
      return getRequestId();
    });
    expect(seen).toBe('abc');
  });

  test('keeps concurrent requests separate', async () => {
    const read = (id: string, delay: number) =>
      runWithRequestId(id, async () => {
        await new Promise((resolve) => setTimeout(resolve, delay));
        return getRequestId();
      });
    expect(await Promise.all([read('a', 5), read('b', 1)])).toEqual(['a', 'b']);
  });

  test('adds requestId to log lines only inside a request', async () => {
    const { lines, log } = captureLogger();
    log.info('outside');
    await runWithRequestId('req-1', async () => {
      await Promise.resolve();
      log.info('inside');
    });

    expect(lines[0]).not.toHaveProperty('requestId');
    expect(lines[1]).toMatchObject({ requestId: 'req-1', msg: 'inside' });
  });
});

describe('requestContext middleware', () => {
  function appWith(read: () => string | undefined) {
    return new Hono()
      .use('*', requestId())
      .use('*', requestContext())
      .get('/', async (c) => {
        await new Promise((resolve) => setTimeout(resolve, 1));
        return c.text(read() ?? 'none');
      });
  }

  test('exposes the response request id to code the handler calls', async () => {
    const response = await appWith(getRequestId).request('/');
    expect(await response.text()).toBe(response.headers.get('X-Request-Id'));
  });

  test('uses a caller-supplied id', async () => {
    const response = await appWith(getRequestId).request('/', {
      headers: { 'X-Request-Id': 'from-caller' },
    });
    expect(await response.text()).toBe('from-caller');
  });
});
