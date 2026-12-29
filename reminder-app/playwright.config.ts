import { defineConfig } from "@playwright/test";

const port = 4748;

export default defineConfig({
  testDir: "e2e",
  use: {
    baseURL: `http://127.0.0.1:${port}`,
    channel: "chrome",
    trace: "retain-on-failure",
  },
  webServer: {
    // A throwaway database and a fake notifier: tests never touch real reminders.
    command: "rm -rf .e2e && mkdir .e2e && npm run build && node server/main.ts",
    url: `http://127.0.0.1:${port}/api/health`,
    reuseExistingServer: false,
    env: {
      PORT: String(port),
      REMINDERS_DB: ".e2e/reminders.db",
      REMINDERS_TICK_MS: "200",
      REMINDERS_NOTIFY_COMMAND: "./e2e/fake-notify.sh",
    },
  },
});
