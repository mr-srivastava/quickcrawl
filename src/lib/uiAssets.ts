import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { IS_DEVELOPMENT } from '../config';

const ASSETS_DIR = join(process.cwd(), 'public', 'assets');

const FILENAME_PATTERN = /^[\w.-]+\.(js|map)$/;

const assetCache = new Map<string, string>();

export function isValidAssetFilename(filename: string): boolean {
  return FILENAME_PATTERN.test(filename);
}

export async function getUiAsset(
  filename: string,
): Promise<string | undefined> {
  if (!isValidAssetFilename(filename)) return undefined;

  if (!IS_DEVELOPMENT) {
    const cached = assetCache.get(filename);
    if (cached !== undefined) return cached;
  }

  try {
    const content = await readFile(join(ASSETS_DIR, filename), 'utf-8');
    if (!IS_DEVELOPMENT) {
      assetCache.set(filename, content);
    }
    return content;
  } catch {
    return undefined;
  }
}

export function clearUiAssetsCache(): void {
  assetCache.clear();
}
