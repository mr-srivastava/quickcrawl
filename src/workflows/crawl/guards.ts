import type { CrawlContext } from './types';

/** Type guard: context is completed (has markdown) */
export function isCompleted(
  ctx: CrawlContext,
): ctx is Extract<CrawlContext, { stage: 'completed' }> {
  return ctx.stage === 'completed';
}
