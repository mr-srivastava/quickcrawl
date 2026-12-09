import pino from 'pino';
import { IS_DEVELOPMENT, LOG_LEVEL, NODE_ENV } from '../config';
import { requestContextMixin } from './requestContext';

export const logger = pino({
  level: LOG_LEVEL ?? (IS_DEVELOPMENT ? 'debug' : 'info'),
  mixin: requestContextMixin,
  base: {
    env: NODE_ENV ?? 'development',
  },
  transport: IS_DEVELOPMENT
    ? {
        target: 'pino-pretty',
        options: {
          colorize: true,
          translateTime: 'SYS:HH:MM:ss',
          ignore: 'pid,hostname',
        },
      }
    : undefined,
});

export type Logger = pino.Logger;

export function createModuleLogger(module: string): pino.Logger {
  return logger.child({ module });
}
