import { Hono } from 'hono';
import { DocsShell } from '../ui/shell/docs';
import { HomeShell } from '../ui/shell/home';
import { PlaygroundShell } from '../ui/shell/playground';
import { IS_DEVELOPMENT } from '../config';
import { getHealthStatus } from '../lib/health';
import { getFaviconIco } from '../lib/favicon';
import { clearStylesCache, getStylesCss } from '../lib/styles';
import {
  clearUiAssetsCache,
  getUiAsset,
  isValidAssetFilename,
} from '../lib/uiAssets';

export const uiRoutes = new Hono();

const REVALIDATE_CACHE_CONTROL = IS_DEVELOPMENT
  ? 'no-cache'
  : 'public, max-age=0, must-revalidate';

uiRoutes.get('/favicon.ico', async (c) => {
  const favicon = await getFaviconIco();
  return c.body(favicon, 200, {
    'Content-Type': 'image/x-icon',
    'Cache-Control': 'public, max-age=86400, immutable',
  });
});

uiRoutes.get('/styles.css', async (c) => {
  if (IS_DEVELOPMENT) {
    clearStylesCache();
  }
  try {
    const css = await getStylesCss();
    return c.body(css, 200, {
      'Content-Type': 'text/css',
      'Cache-Control': REVALIDATE_CACHE_CONTROL,
    });
  } catch {
    return c.text('/* styles not built — run: pnpm run build:css */', 503, {
      'Content-Type': 'text/css',
    });
  }
});

uiRoutes.get('/assets/:filename', async (c) => {
  const filename = c.req.param('filename');
  if (!isValidAssetFilename(filename)) {
    return c.text('Not found', 404);
  }

  if (IS_DEVELOPMENT) {
    clearUiAssetsCache();
  }

  const asset = await getUiAsset(filename);
  if (asset === undefined) {
    const fallback =
      filename === 'app.js'
        ? '// app not built — run: pnpm run build:client'
        : '// asset not found';
    return c.text(fallback, filename === 'app.js' ? 503 : 404, {
      'Content-Type': filename.endsWith('.map')
        ? 'application/json'
        : 'text/javascript; charset=utf-8',
    });
  }

  return c.body(asset, 200, {
    'Content-Type': filename.endsWith('.map')
      ? 'application/json'
      : 'text/javascript; charset=utf-8',
    'Cache-Control': REVALIDATE_CACHE_CONTROL,
  });
});

uiRoutes.get('/health', (c) => {
  return c.json(getHealthStatus());
});

uiRoutes.get('/', (c) => {
  return c.html(<HomeShell />);
});

uiRoutes.get('/playground', (c) => {
  return c.html(<PlaygroundShell />);
});

uiRoutes.get('/docs', (c) => {
  return c.html(<DocsShell />);
});
