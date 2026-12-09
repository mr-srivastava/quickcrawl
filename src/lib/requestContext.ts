import { AsyncLocalStorage } from 'node:async_hooks';

interface RequestContext {
  requestId: string;
}

const storage = new AsyncLocalStorage<RequestContext>();

/** Runs `fn` with `requestId` available to everything it awaits. */
export function runWithRequestId<T>(requestId: string, fn: () => T): T {
  return storage.run({ requestId }, fn);
}

/** The id of the request being handled, if called inside one. */
export function getRequestId(): string | undefined {
  return storage.getStore()?.requestId;
}

/** Pino mixin: adds `requestId` to every log line written during a request. */
export function requestContextMixin(): { requestId?: string } {
  const requestId = getRequestId();
  return requestId === undefined ? {} : { requestId };
}
