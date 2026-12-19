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
  includeJsonLd: z.boolean().optional(),
});

export type CrawlRequest = z.infer<typeof CrawlRequestSchema>;

export const CrawlResultDataSchema = z.object({
  markdown: z.string(),
  jsonLd: z.array(z.string()).optional(),
  title: z.string().optional(),
  metadata: z.record(z.string(), z.string()).optional(),
});

export type CrawlResultData = z.infer<typeof CrawlResultDataSchema>;

/** Error body: only `validation_error` carries `details`. */
const ApiErrorBodySchema = z.discriminatedUnion('type', [
  z.object({
    type: z.literal('validation_error'),
    message: z.string(),
    details: z.unknown().optional(),
  }),
  z.object({
    type: z.enum([...CRAWL_ERROR_TYPES, 'rate_limit']),
    message: z.string(),
  }),
]);

const ApiErrorEnvelopeSchema = z.object({
  success: z.literal(false),
  error: ApiErrorBodySchema,
});

const CrawlSuccessEnvelopeSchema = z.object({
  success: z.literal(true),
  data: CrawlResultDataSchema,
});

export const CrawlApiResponseSchema = z.discriminatedUnion('success', [
  CrawlSuccessEnvelopeSchema,
  ApiErrorEnvelopeSchema,
]);

export type ApiErrorBody = z.infer<typeof ApiErrorBodySchema>;
export type ApiErrorType = ApiErrorBody['type'];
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
  jsonLd?: string[];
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
    ...(input.jsonLd !== undefined && { jsonLd: input.jsonLd }),
    ...(input.title !== undefined && { title: input.title }),
    ...(metadata !== undefined &&
      Object.keys(metadata).length > 0 && { metadata }),
  };
}
