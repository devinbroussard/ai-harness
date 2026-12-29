import type { Reminder } from "../shared/types.ts";
import type { ReminderStore } from "./store.ts";

export type Notify = (reminder: Reminder, now: number) => Promise<void>;

interface SchedulerOptions {
  store: ReminderStore;
  notify: Notify;
  now?: () => number;
  onError?: (error: unknown, reminder: Reminder) => void;
}

/**
 * Checks the database for due reminders on an interval, rather than setting one
 * timer per reminder. That way sleep, restarts, and clock changes need no special
 * handling: anything missed is simply still pending at the next check.
 */
export class Scheduler {
  readonly #store: ReminderStore;
  readonly #notify: Notify;
  readonly #now: () => number;
  readonly #onError: (error: unknown, reminder: Reminder) => void;
  #timer: NodeJS.Timeout | undefined;
  #running = false;

  constructor({ store, notify, now = Date.now, onError = () => {} }: SchedulerOptions) {
    this.#store = store;
    this.#notify = notify;
    this.#now = now;
    this.#onError = onError;
  }

  async tick(): Promise<void> {
    // A slow notification must not let the next tick send the same one again.
    if (this.#running) return;
    this.#running = true;
    try {
      for (const { id } of this.#store.pending(this.#now())) {
        // Re-read: it may have been changed while an earlier one was being sent.
        const reminder = this.#store.get(id);
        const now = this.#now();
        if (!reminder || reminder.completedAt !== null || reminder.dueAt > now) continue;
        try {
          await this.#notify(reminder, now);
          this.#store.markNotified(reminder, this.#now());
        } catch (error) {
          // Left pending, so the next tick retries it.
          this.#onError(error, reminder);
        }
      }
    } finally {
      this.#running = false;
    }
  }

  start(intervalMs: number): void {
    this.stop();
    void this.tick();
    this.#timer = setInterval(() => void this.tick(), intervalMs);
  }

  stop(): void {
    clearInterval(this.#timer);
    this.#timer = undefined;
  }
}
