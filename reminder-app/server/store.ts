import { DatabaseSync } from "node:sqlite";
import type { NewReminder, Reminder, ReminderPatch } from "../shared/types.ts";

const COLUMNS = `
  id, title, due_at AS dueAt, created_at AS createdAt,
  completed_at AS completedAt, notified_at AS notifiedAt`;

export class ReminderStore {
  readonly #db: DatabaseSync;

  constructor(path: string) {
    this.#db = new DatabaseSync(path);
    this.#db.exec(`
      PRAGMA journal_mode = WAL;
      PRAGMA busy_timeout = 2000;
      CREATE TABLE IF NOT EXISTS reminders (
        id           INTEGER PRIMARY KEY AUTOINCREMENT,
        title        TEXT    NOT NULL,
        due_at       INTEGER NOT NULL,
        created_at   INTEGER NOT NULL,
        completed_at INTEGER,
        notified_at  INTEGER
      );
      CREATE INDEX IF NOT EXISTS reminders_pending ON reminders (due_at)
        WHERE completed_at IS NULL AND notified_at IS NULL;
    `);
  }

  list(): Reminder[] {
    return this.#db
      .prepare(`SELECT ${COLUMNS} FROM reminders ORDER BY due_at, id`)
      .all() as unknown as Reminder[];
  }

  get(id: number): Reminder | undefined {
    return this.#db.prepare(`SELECT ${COLUMNS} FROM reminders WHERE id = ?`).get(id) as
      | Reminder
      | undefined;
  }

  create({ title, dueAt }: NewReminder, now: number): Reminder {
    const { lastInsertRowid } = this.#db
      .prepare("INSERT INTO reminders (title, due_at, created_at) VALUES (?, ?, ?)")
      .run(title, dueAt, now);
    return this.get(Number(lastInsertRowid))!;
  }

  update(id: number, patch: ReminderPatch, now: number): Reminder | undefined {
    const current = this.get(id);
    if (!current) return undefined;

    const dueAt = patch.dueAt ?? current.dueAt;
    // Rescheduling re-arms the notification. Other edits must not fire it again.
    const notifiedAt = dueAt === current.dueAt ? current.notifiedAt : null;
    let completedAt = current.completedAt;
    if (patch.completed === true) completedAt ??= now;
    if (patch.completed === false) completedAt = null;

    this.#db
      .prepare(
        "UPDATE reminders SET title = ?, due_at = ?, completed_at = ?, notified_at = ? WHERE id = ?",
      )
      .run(patch.title ?? current.title, dueAt, completedAt, notifiedAt, id);
    return this.get(id);
  }

  delete(id: number): boolean {
    return this.#db.prepare("DELETE FROM reminders WHERE id = ?").run(id).changes > 0;
  }

  /** Reminders that are due, still open, and haven't been notified. */
  pending(now: number): Reminder[] {
    return this.#db
      .prepare(
        `SELECT ${COLUMNS} FROM reminders
         WHERE completed_at IS NULL AND notified_at IS NULL AND due_at <= ?
         ORDER BY due_at, id`,
      )
      .all(now) as unknown as Reminder[];
  }

  /** Does nothing if the reminder was rescheduled while its notification was being sent. */
  markNotified({ id, dueAt }: Reminder, now: number): void {
    this.#db
      .prepare("UPDATE reminders SET notified_at = ? WHERE id = ? AND due_at = ?")
      .run(now, id, dueAt);
  }

  close(): void {
    this.#db.close();
  }
}
