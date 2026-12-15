import { defineConfig, devices } from "@playwright/test";

export default defineConfig({
  testDir: "e2e",
  workers: 1, // the fake Supabase server holds shared state
  use: {
    baseURL: "http://localhost:3100",
    permissions: ["camera"],
    launchOptions: { args: ["--use-fake-device-for-media-stream", "--use-fake-ui-for-media-stream"] },
  },
  projects: [
    { name: "desktop", testIgnore: /qa-mobile/, use: { viewport: { width: 1280, height: 800 } } },
    { name: "mobile", testIgnore: /qa-mobile/, use: { viewport: { width: 390, height: 844 } } },
    // Real mobile engines/devices for the mobile-specific checks.
    { name: "iphone-webkit", testMatch: /qa-mobile/, use: { ...devices["iPhone 13"], permissions: [] } },
    { name: "iphone-se-webkit", testMatch: /qa-mobile/, use: { ...devices["iPhone SE"], permissions: [] } },
    {
      name: "pixel-chromium",
      testMatch: /qa-mobile/,
      use: { ...devices["Pixel 5"], permissions: ["camera"], launchOptions: { args: ["--use-fake-device-for-media-stream", "--use-fake-ui-for-media-stream"] } },
    },
  ],
  webServer: [
    { command: "node e2e/fake-supabase.mjs", url: "http://localhost:54321/__health", reuseExistingServer: true },
    {
      command: "npm run build && npx next start -p 3100",
      url: "http://localhost:3100/login",
      reuseExistingServer: true,
      timeout: 180_000,
      env: {
        NEXT_PUBLIC_SUPABASE_URL: "http://localhost:54321",
        NEXT_PUBLIC_SUPABASE_ANON_KEY: "test",
        SUPABASE_SERVICE_ROLE_KEY: "test",
      },
    },
  ],
});
