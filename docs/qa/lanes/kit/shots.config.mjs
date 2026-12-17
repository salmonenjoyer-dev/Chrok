// Screenshot harness config. Usage (from tests/pwa): PORT=41xx OUT=/abs/dir npx playwright test -c shots.config.mjs
import { defineConfig } from '@playwright/test';
const PORT = process.env.PORT || '4190';
export default defineConfig({
  testDir: '.', testMatch: 'shots.spec.mjs', timeout: 300000, workers: 1, reporter: 'line',
  use: { baseURL: `http://127.0.0.1:${PORT}/pwa/`, serviceWorkers: 'block',
    launchOptions: { args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] } },
  webServer: { command: `python3 -m http.server ${PORT} --bind 127.0.0.1`, cwd: '../..', url: `http://127.0.0.1:${PORT}/pwa/`, reuseExistingServer: false, timeout: 60000 },
});
