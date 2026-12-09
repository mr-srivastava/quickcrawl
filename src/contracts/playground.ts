import * as v from 'valibot';
import { httpUrl } from './url';

export const PlaygroundInitSchema = v.object({
  endpoint: v.pipe(v.string(), v.startsWith('/')),
  exampleUrls: v.pipe(v.array(httpUrl), v.minLength(1)),
});

export type PlaygroundInit = v.InferOutput<typeof PlaygroundInitSchema>;

export function serializePlaygroundInit(init: PlaygroundInit): string {
  return JSON.stringify(init);
}

export function parsePlaygroundInit(
  value: string | undefined,
): PlaygroundInit | undefined {
  try {
    const parsed = v.safeParse(
      PlaygroundInitSchema,
      JSON.parse(value ?? 'null'),
    );
    return parsed.success ? parsed.output : undefined;
  } catch {
    return undefined;
  }
}
