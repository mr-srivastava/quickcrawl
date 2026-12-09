import { serve } from '@hono/node-server';
import app from './index.js';
import { logger } from './lib/logger';
import { DEFAULT_PORT, NODE_ENV } from './config';

const port = DEFAULT_PORT;

serve(
  {
    fetch: app.fetch,
    port,
  },
  (info) => {
    logger.info({ port: info.port, env: NODE_ENV }, 'Server started');
  },
);
