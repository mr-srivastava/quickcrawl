import { readdir, readFile } from 'node:fs/promises';
import { gzipSync } from 'node:zlib';

const bundlePath = new URL('../public/assets/app.js', import.meta.url);
const maximumGzipBytes = 80 * 1024;

const bundle = await readFile(bundlePath);
const gzipBytes = gzipSync(bundle).byteLength;

if (gzipBytes > maximumGzipBytes) {
  throw new Error(
    `Initial app bundle is ${(gzipBytes / 1024).toFixed(2)} KiB gzip; ` +
      `the limit is ${maximumGzipBytes / 1024} KiB.`,
  );
}

// Browsers have no `process`. A dependency that reads it unguarded throws at
// load time, so fail the build if any shipped file does.
const assetsDirectory = new URL('../public/assets/', import.meta.url);
const unguardedProcess = /(?<![\w$.])process\.(env|versions|platform|argv)\b/;
for (const name of await readdir(assetsDirectory)) {
  if (!name.endsWith('.js')) continue;
  const source = await readFile(new URL(name, assetsDirectory), 'utf8');
  const match = unguardedProcess.exec(source);
  if (match) {
    throw new Error(
      `public/assets/${name} reads \`${match[0]}\`, which doesn't exist in browsers. ` +
        'Replace it at build time with `define` in vite.config.ts.',
    );
  }
}

process.stdout.write(
  `Initial app bundle: ${(gzipBytes / 1024).toFixed(2)} KiB gzip ` +
    `(limit: ${maximumGzipBytes / 1024} KiB).\n`,
);
