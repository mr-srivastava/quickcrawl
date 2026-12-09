import { z } from 'zod';
import {
  CRAWL_ERROR_TYPES,
  type CrawlError,
  type Result,
} from '../workflows/crawl/types';
import { httpUrl } from './url';

/** Public crawl request body for `POST /crawl`. */
export const CrawlRequestSchema = z.object({
  url: httpUrl,
});

export type CrawlRequest = z.infer<typeof CrawlRequestSchema>;

export const CrawlResultDataSchema = z.object({
  markdown: z.string(),
  title: z.string().optional(),
  metadata: z.record(z.string(), z.string()).optional(),
});

export type CrawlResultData = z.infer<typeof CrawlResultDataSchema>;

/** Error `type` values the API can return: crawl failures plus request-level ones. */
export const ApiErrorTypeSchema = z.enum([
  ...CRAWL_ERROR_TYPES,
  'validation_error',
  'rate_limit',
]);

const ApiErrorEnvelopeSchema = z.object({
  success: z.literal(false),
  error: z.object({
    type: ApiErrorTypeSchema,
    message: z.string(),
    details: z.unknown().optional(),
  }),
});

const CrawlSuccessEnvelopeSchema = z.object({
  success: z.literal(true),
  data: CrawlResultDataSchema,
});

export const CrawlApiResponseSchema = z.discriminatedUnion('success', [
  CrawlSuccessEnvelopeSchema,
  ApiErrorEnvelopeSchema,
]);

export type ApiErrorType = z.infer<typeof ApiErrorTypeSchema>;
export type CrawlSuccess = z.infer<typeof CrawlSuccessEnvelopeSchema>;
export type CrawlApiResponse = z.infer<typeof CrawlApiResponseSchema>;

export type CrawlResult = Result<CrawlResultData, CrawlError>;

export function parseCrawlApiResponse(
  value: unknown,
): CrawlApiResponse | undefined {
  const parsed = CrawlApiResponseSchema.safeParse(value);
  return parsed.success ? parsed.data : undefined;
}

export function toCrawlResultData(input: {
  markdown: string;
  title?: string;
  metadata?: Record<string, string | undefined>;
}): CrawlResultData {
  const metadata = input.metadata
    ? (Object.fromEntries(
        Object.entries(input.metadata).filter(
          (entry): entry is [string, string] => entry[1] !== undefined,
        ),
      ) as Record<string, string>)
    : undefined;

  return {
    markdown: input.markdown,
    ...(input.title !== undefined && { title: input.title }),
    ...(metadata !== undefined &&
      Object.keys(metadata).length > 0 && { metadata }),
  };
}
