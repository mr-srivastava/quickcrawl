import { APP_NAME, APP_VERSION } from '../config';

/** Payload for `GET /health`; also used as the example in the API docs. */
export function getHealthStatus() {
  return {
    status: 'ok',
    service: APP_NAME.toLowerCase(),
    version: APP_VERSION,
  };
}
