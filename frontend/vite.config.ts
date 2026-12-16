import react from '@vitejs/plugin-react';
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join, relative, resolve, sep } from 'node:path';
import { defineConfig, type Plugin } from 'vite';

function listFiles(dir: string, root = dir): string[] {
  const files: string[] = [];
  for (const name of readdirSync(dir).sort()) {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) files.push(...listFiles(full, root));
    else files.push(relative(root, full).split(sep).join('/'));
  }
  return files;
}

/** Inject the complete build output list and its hash into the copied sw.js. */
function precacheServiceWorker(): Plugin {
  let outDir = '';
  return {
    name: 'chrok-precache-service-worker',
    apply: 'build',
    configResolved(config) {
      outDir = resolve(config.root, config.build.outDir);
    },
    closeBundle() {
      const swPath = join(outDir, 'sw.js');
      const files = listFiles(outDir).sort();
      const hash = createHash('sha256');
      for (const file of files) {
        if (file === 'sw.js') continue;
        hash.update(file);
        hash.update('\0');
        hash.update(readFileSync(join(outDir, file)));
        hash.update('\0');
      }
      const version = hash.digest('hex').slice(0, 12);
      const precache = ['./', ...files.map((file) => `./${file}`)];
      const sw = readFileSync(swPath, 'utf8');
      if (!sw.includes('__CHROK_BUILD_HASH__') || !sw.includes('/*__CHROK_PRECACHE__*/[]')) {
        throw new Error('sw.js is missing its build placeholders');
      }
      const next = sw
        .replace('__CHROK_BUILD_HASH__', version)
        .replace('/*__CHROK_PRECACHE__*/[]', JSON.stringify(precache));
      writeFileSync(swPath, next);
    },
  };
}

// Relative base keeps the build working from any hosting path.
export default defineConfig({
  base: './',
  plugins: [react(), precacheServiceWorker()],
  build: {
    sourcemap: false,
    outDir: '../pwa',
    emptyOutDir: true,
  },
});
