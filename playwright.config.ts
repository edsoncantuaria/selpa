import { defineConfig } from "@playwright/test";

export default defineConfig({
  testDir: "e2e",
  timeout: 90_000,
  workers: 1,
  use: { baseURL: "http://127.0.0.1:4179" },
  webServer: {
    command: "npm run build && rm -f /tmp/selpa-e2e.db* && PORT=4179 SELPA_DB=/tmp/selpa-e2e.db PIX_KEY=loja@exemplo.com.br node dist/main.js",
    url: "http://127.0.0.1:4179/api/health",
    reuseExistingServer: false,
    timeout: 180_000,
  },
});
