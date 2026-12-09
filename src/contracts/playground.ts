import { z } from 'zod';
import { httpUrl } from './url';

export const PlaygroundInitSchema = z.object({
  endpoint: z.string().startsWith('/'),
  exampleUrls: z.array(httpUrl).min(1),
});

export type PlaygroundInit = z.infer<typeof PlaygroundInitSchema>;

export function serializePlaygroundInit(init: PlaygroundInit): string {
  return JSON.stringify(init);
}

export function parsePlaygroundInit(
  value: string | undefined,
): PlaygroundInit | undefined {
  try {
    const parsed = PlaygroundInitSchema.safeParse(JSON.parse(value ?? 'null'));
    return parsed.success ? parsed.data : undefined;
  } catch {
    return undefined;
  }
}
