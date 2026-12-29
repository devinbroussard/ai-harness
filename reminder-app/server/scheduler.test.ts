import { afterEach, beforeEach, expect, it, vi } from "vitest";
import type { Reminder } from "../shared/types.ts";
import { Scheduler } from "./scheduler.ts";
import { ReminderStore } from "./store.ts";

const HOUR = 3_600_000;
const START = Date.parse("2026-12-28T15:00:00Z");

let clock: number;
let store: ReminderStore;
let sent: string[];
let notify: (reminder: Reminder) => Promise<void>;
let scheduler: Scheduler;

beforeEach(() => {
  clock = START;
  store = new ReminderStore(":memory:");
  sent = [];
  notify = async (r) => void sent.push(r.title);
  scheduler = new Scheduler({ store, notify: (r) => notify(r), now: () => clock });
});
afterEach(() => store.close());

const add = (title: string, dueAt: number) => store.create({ title, dueAt }, clock);

it("fires at the due time, not before, and only once", async () => {
  add("tea", START + 1000);
  clock = START + 999;
  await scheduler.tick();
  expect(sent).toEqual([]);

  clock = START + 1000;
  await scheduler.tick();
  await scheduler.tick();
  expect(sent).toEqual(["tea"]);
});

it("fires reminders missed while asleep, oldest first", async () => {
  add("second", START + 2 * HOUR);
  add("first", START + HOUR);
  clock = START + 10 * HOUR;
  await scheduler.tick();
  expect(sent).toEqual(["first", "second"]);
});

it("skips completed and deleted reminders", async () => {
  const done = add("done", START);
  const gone = add("gone", START);
  store.update(done.id, { completed: true }, clock);
  store.delete(gone.id);
  await scheduler.tick();
  expect(sent).toEqual([]);
});

it("fires again after rescheduling, but not after a rename", async () => {
  const { id } = add("call", START);
  await scheduler.tick();
  store.update(id, { title: "call back" }, clock);
  await scheduler.tick();
  expect(sent).toEqual(["call"]);

  store.update(id, { dueAt: START + HOUR }, clock);
  await scheduler.tick();
  expect(sent).toEqual(["call"]);
  clock = START + HOUR;
  await scheduler.tick();
  expect(sent).toEqual(["call", "call back"]);
});

it("retries a failed notification without blocking the others", async () => {
  add("flaky", START);
  add("fine", START + 1);
  clock = START + 1;
  const working = notify;
  notify = async (r) => {
    if (r.title === "flaky") throw new Error("no notification daemon");
    await working(r);
  };
  await scheduler.tick();
  expect(sent).toEqual(["fine"]);

  notify = working;
  await scheduler.tick();
  expect(sent).toEqual(["fine", "flaky"]);
});

it("does not send twice when a tick overlaps a slow notification", async () => {
  add("slow", START);
  const gate = Promise.withResolvers<void>();
  const slow = vi.fn(() => gate.promise);
  notify = slow;
  const first = scheduler.tick();
  await scheduler.tick();
  gate.resolve();
  await first;
  expect(slow).toHaveBeenCalledTimes(1);
});

it("keeps a reminder armed if it is rescheduled mid-notification", async () => {
  const { id } = add("moved", START);
  notify = async () => void store.update(id, { dueAt: START + HOUR }, clock);
  await scheduler.tick();
  expect(store.get(id)?.notifiedAt).toBeNull();
});
