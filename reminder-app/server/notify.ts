import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { formatDue } from "../shared/time.ts";
import type { Notify } from "./scheduler.ts";

const run = promisify(execFile);
const MISSED_AFTER_MS = 60_000;

export function desktopNotifier(command = "notify-send"): Notify {
  return async ({ title, dueAt }, now) => {
    const missed = now - dueAt > MISSED_AFTER_MS;
    const body = `${missed ? "Missed: was due" : "Due"} ${formatDue(dueAt, now)}`;
    // Critical urgency: most notification daemons keep it up until dismissed.
    // "--" stops a title that starts with a dash from being read as an option.
    await run(command, ["--app-name=Reminders", "--urgency=critical", "--", title, body], {
      timeout: 5_000,
    });
  };
}
