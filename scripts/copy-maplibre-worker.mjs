// maplibre-gl v6 tìm worker cạnh file JS của nó (import.meta.url). Turbopack không chép file đó
// vào _next/static nên bản đồ không vẽ được; chép sẵn vào public/ và trỏ setWorkerUrl tới đây.
import { copyFileSync, mkdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const pkgDir = dirname(require.resolve('maplibre-gl/package.json'));
const root = join(dirname(fileURLToPath(import.meta.url)), '..');
mkdirSync(join(root, 'public'), { recursive: true });
copyFileSync(join(pkgDir, 'dist', 'maplibre-gl-worker.mjs'), join(root, 'public', 'maplibre-gl-worker.mjs'));
