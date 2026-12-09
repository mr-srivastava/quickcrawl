import type { MiddlewareHandler } from 'hono';
import type { RequestIdVariables } from 'hono/request-id';
import { runWithRequestId } from '../lib/requestContext';

/**
 * Stores the request id for the rest of the request. Mount after `requestId()`.
 * Logs from services and tasks then carry `requestId` without it being passed
 * through every call.
 */
export function requestContext(): MiddlewareHandler<{
  Variables: RequestIdVariables;
}> {
  return (c, next) => runWithRequestId(c.get('requestId'), next);
}
