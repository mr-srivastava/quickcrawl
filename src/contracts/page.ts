import { z } from 'zod';
import { PlaygroundInitSchema } from './playground';

export const APP_MOUNT_ID = 'app-root';

const rateLimitSchema = z.object({
  maxRequests: z.number(),
  windowMs: z.number(),
});

export const HomePageInitSchema = z.object({
  page: z.literal('home'),
  title: z.string(),
  appName: z.string(),
  tagline: z.string(),
  exampleUrls: z.array(z.string()).min(1),
  rateLimit: rateLimitSchema,
});

export const PlaygroundPageInitSchema = z.object({
  page: z.literal('playground'),
  title: z.string(),
  appName: z.string(),
  playground: PlaygroundInitSchema,
  baseUrl: z.string(),
});

export const DocsPageInitSchema = z.object({
  page: z.literal('docs'),
  title: z.string(),
  appName: z.string(),
  appVersion: z.string(),
  baseUrl: z.string(),
  rateLimit: rateLimitSchema,
  trustProxy: z.boolean(),
  cacheTtlMs: z.number(),
  cacheMaxSize: z.number(),
  healthExample: z.string(),
});

export const PageInitSchema = z.discriminatedUnion('page', [
  HomePageInitSchema,
  PlaygroundPageInitSchema,
  DocsPageInitSchema,
]);

export type HomePageInit = z.infer<typeof HomePageInitSchema>;
export type PlaygroundPageInit = z.infer<typeof PlaygroundPageInitSchema>;
export type DocsPageInit = z.infer<typeof DocsPageInitSchema>;
export type PageInit = z.infer<typeof PageInitSchema>;

export function serializePageInit(init: PageInit): string {
  return JSON.stringify(init);
}

export function parsePageInit(value: string | undefined): PageInit | undefined {
  try {
    const parsed = PageInitSchema.safeParse(JSON.parse(value ?? 'null'));
    return parsed.success ? parsed.data : undefined;
  } catch {
    return undefined;
  }
}
