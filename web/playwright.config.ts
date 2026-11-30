import { defineConfig } from "@playwright/test";

// Two targets: the full version (Angular + FastAPI with sqlglot) and the static demo that
// GitHub Pages serves (Angular + DuckDB in the browser over demo/*.parquet).
export default defineConfig({
  testDir: "./tests",
  timeout: 90_000,
  // First load compiles the app and, in the demo, starts DuckDB: allow a cold start.
  expect: { timeout: 20_000 },
  use: { screenshot: "only-on-failure" },
  projects: [
    {
      name: "api",
      testMatch: /journey\.spec\.ts/,
      use: { baseURL: "http://127.0.0.1:4210" },
    },
    {
      name: "demo",
      testMatch: /demo\.spec\.ts/,
      use: { baseURL: "http://127.0.0.1:4310" },
    },
  ],
  webServer: [
    {
      command:
        "uv run uvicorn pergunteoee.api:create_app --factory --host 127.0.0.1 --port 8010",
      cwd: "..",
      env: { LLM_PROVIDER: "mock" },
      url: "http://127.0.0.1:8010/api/health",
      reuseExistingServer: !process.env["CI"],
      timeout: 180_000,
    },
    {
      command: "npm start",
      url: "http://127.0.0.1:4210",
      reuseExistingServer: !process.env["CI"],
    },
    {
      // demo/*.parquet and demo.json come from scripts/export_demo.py (npm run demo-data).
      command: "npm run start:demo",
      url: "http://127.0.0.1:4310",
      reuseExistingServer: !process.env["CI"],
    },
  ],
});
