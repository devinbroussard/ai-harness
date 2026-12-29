import { mkdirSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, join } from "node:path";
import { createApp } from "./app.ts";
import { desktopNotifier } from "./notify.ts";
import { Scheduler } from "./scheduler.ts";
import { ReminderStore } from "./store.ts";

const env = process.env;
const port = Number(env.PORT ?? 4747);
const tickMs = Number(env.REMINDERS_TICK_MS ?? 5_000);
const dbPath =
  env.REMINDERS_DB ??
  join(env.XDG_DATA_HOME || join(homedir(), ".local/share"), "reminders", "reminders.db");

mkdirSync(dirname(dbPath), { recursive: true, mode: 0o700 });
const store = new ReminderStore(dbPath);

const scheduler = new Scheduler({
  store,
  notify: desktopNotifier(env.REMINDERS_NOTIFY_COMMAND),
  onError: (error, { id }) =>
    console.error(`Could not notify for reminder ${id}, will retry:`, (error as Error).message),
});

const server = createApp({ store, staticDir: join(import.meta.dirname, "../dist") });
server.on("error", (error) => {
  console.error(error.message);
  process.exit(1);
});
// Start notifying only once the port is ours, so a second copy can't send duplicates.
server.listen(port, "127.0.0.1", () => {
  scheduler.start(tickMs);
  console.log(`Reminders running at http://127.0.0.1:${port} (data: ${dbPath})`);
});

function shutdown() {
  scheduler.stop();
  server.close(() => process.exit(0));
  server.closeAllConnections();
}
process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);
