import type { NewReminder, Reminder, ReminderPatch } from "../../shared/types.ts";

async function send<T>(method: string, path: string, body?: unknown): Promise<T> {
  let res: Response;
  try {
    res = await fetch(path, {
      method,
      ...(body !== undefined && {
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      }),
    });
  } catch {
    throw new Error("Can't reach the reminders service. Is it running?");
  }
  if (!res.ok) {
    const data = await res.json().catch(() => null);
    throw new Error(data?.error ?? `Request failed (${res.status})`);
  }
  return res.status === 204 ? (undefined as T) : res.json();
}

export const api = {
  list: () => send<Reminder[]>("GET", "/api/reminders"),
  create: (input: NewReminder) => send<Reminder>("POST", "/api/reminders", input),
  update: (id: number, patch: ReminderPatch) =>
    send<Reminder>("PATCH", `/api/reminders/${id}`, patch),
  remove: (id: number) => send<void>("DELETE", `/api/reminders/${id}`),
};
