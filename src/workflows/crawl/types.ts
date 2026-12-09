import { z } from 'zod';

// --- Metadata ---

/** Known metadata fields with proper types for IDE autocomplete and type safety */
interface KnownMetadata {
  title?: string;
  description?: string;
  author?: string;
  keywords?: string;
  ogTitle?: string;
  ogDescription?: string;
  ogImage?: string;
  ogUrl?: string;
  ogType?: string;
  twitterCard?: string;
  twitterSite?: string;
  twitterCreator?: string;
  favicon?: string;
}

/** Metadata type: known fields plus arbitrary string keys for custom meta tags */
export type Metadata = KnownMetadata & Record<string, string | undefined>;

// --- CrawlError (discriminated union for error handling) ---

/** Specific error types for different failure modes */
export type CrawlError =
  | { type: 'fetch_failed'; status: number; statusText: string; url: string }
  | { type: 'timeout'; timeoutMs: number; stage: string }
  | { type: 'parse_failed'; message: string; stage: string }
  | { type: 'network_error'; message: string; cause?: string }
  | { type: 'invalid_url'; message: string }
  | { type: 'invalid_html'; message: string }
  | { type: 'unknown'; message: string; cause?: unknown };

// A Record keyed by every CrawlError type: adding a variant without listing it
// here fails to compile.
const CRAWL_ERROR_TYPE_KEYS: Record<CrawlError['type'], true> = {
  fetch_failed: true,
  timeout: true,
  parse_failed: true,
  network_error: true,
  invalid_url: true,
  invalid_html: true,
  unknown: true,
};

/** Every `CrawlError['type']`, for wire contracts and docs. */
export const CRAWL_ERROR_TYPES = Object.keys(
  CRAWL_ERROR_TYPE_KEYS,
) as CrawlError['type'][];

export const CrawlErrorSchema: z.ZodType<CrawlError> = z.discriminatedUnion(
  'type',
  [
    z.object({
      type: z.literal('fetch_failed'),
      status: z.number(),
      statusText: z.string(),
      url: z.string(),
    }),
    z.object({
      type: z.literal('timeout'),
      timeoutMs: z.number(),
      stage: z.string(),
    }),
    z.object({
      type: z.literal('parse_failed'),
      message: z.string(),
      stage: z.string(),
    }),
    z.object({
      type: z.literal('network_error'),
      message: z.string(),
      cause: z.string().optional(),
    }),
    z.object({ type: z.literal('invalid_url'), message: z.string() }),
    z.object({ type: z.literal('invalid_html'), message: z.string() }),
    z.object({
      type: z.literal('unknown'),
      message: z.string(),
      cause: z.unknown().optional(),
    }),
  ],
);

export function isCrawlError(error: unknown): error is CrawlError {
  return CrawlErrorSchema.safeParse(error).success;
}

// --- Result type ---

/** Success variant of Result */
export type Success<T> = {
  success: true;
  data: T;
};

/** Failure variant of Result */
export type Failure<E = CrawlError> = {
  success: false;
  error: E;
};

/** Result type for workflow execution and API responses */
export type Result<T, E = CrawlError> = Success<T> | Failure<E>;

// --- Discriminated union context types ---

type BaseContext = {
  url: string;
};

type InitialContext = BaseContext & {
  stage: 'initial';
};

type FetchedContext = BaseContext & {
  stage: 'fetched';
  html: string;
  title?: string;
};

type MetadataExtractedContext = Omit<FetchedContext, 'stage'> & {
  stage: 'metadata_extracted';
  metadata: Metadata;
};

type ParsedContext = Omit<MetadataExtractedContext, 'stage'> & {
  stage: 'parsed';
  document: string;
};

type CleanedContext = Omit<ParsedContext, 'stage'> & {
  stage: 'cleaned';
  cleanedDocument: string;
};

export type CompletedContext = Omit<CleanedContext, 'stage'> & {
  stage: 'completed';
  markdown: string;
};

/** Union of all workflow stages; use type guards to narrow */
export type CrawlContext =
  | InitialContext
  | FetchedContext
  | MetadataExtractedContext
  | ParsedContext
  | CleanedContext
  | CompletedContext;

export interface CrawlWorkflow {
  run(
    initial: InitialContext,
    options?: import('../../workflow/types').RunOptions,
  ): Promise<CompletedContext>;
}
