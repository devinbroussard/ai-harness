import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { request, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createApp } from "./app.ts";
import { ReminderStore } from "./store.ts";

const NOW = 1_800_000_000_000;
let dir: string;
let store: ReminderStore;
let server: Server;
let port: number;

beforeEach(async () => {
  dir = mkdtempSync(join(tmpdir(), "reminders-"));
  mkdirSync(join(dir, "dist"));
  writeFileSync(join(dir, "dist/index.html"), "<h1>hi</h1>");
  writeFileSync(join(dir, "secret.txt"), "secret");
  store = new ReminderStore(":memory:");
  server = createApp({ store, staticDir: join(dir, "dist"), now: () => NOW });
  await new Promise<void>((done) => server.listen(0, "127.0.0.1", done));
  port = (server.address() as AddressInfo).port;
});
afterEach(async () => {
  server.closeAllConnections();
  await new Promise((done) => server.close(done));
  store.close();
  rmSync(dir, { recursive: true });
});

/** Uses node:http because fetch won't send a custom Host or an unnormalized path. */
function send(method: string, path: string, body?: unknown, headers: Record<string, string> = {}) {
  return new Promise<{ status: number; text: string; json: () => any }>((done, fail) => {
    const req = request(
      { host: "127.0.0.1", port, method, path, headers: { "Content-Type": "application/json", ...headers } },
      async (res) => {
        let text = "";
        for await (const chunk of res) text += chunk;
        done({ status: res.statusCode!, text, json: () => JSON.parse(text) });
      },
    );
    req.on("error", fail);
    req.end(body === undefined ? undefined : JSON.stringify(body));
  });
}

it("creates, edits, completes, reopens, and deletes a reminder", async () => {
  const created = await send("POST", "/api/reminders", { title: "  Water plants ", dueAt: NOW + 1000 });
  expect(created.status).toBe(201);
  const { id, title } = created.json();
  expect(title).toBe("Water plants");

  const url = `/api/reminders/${id}`;
  expect((await send("PATCH", url, { title: "Water ferns" })).json().title).toBe("Water ferns");
  expect((await send("PATCH", url, { completed: true })).json().completedAt).toBe(NOW);
  expect((await send("PATCH", url, { completed: false })).json().completedAt).toBeNull();
  expect((await send("GET", "/api/reminders")).json()).toHaveLength(1);
  expect((await send("DELETE", url)).status).toBe(204);
  expect((await send("DELETE", url)).status).toBe(404);
});

it.each([
  [{ dueAt: NOW }],
  [{ title: "   ", dueAt: NOW }],
  [{ title: "x".repeat(201), dueAt: NOW }],
  [{ title: "no time" }],
  [{ title: "bad time", dueAt: "tomorrow" }],
  [{ title: "out of range", dueAt: 9e15 }],
  [[]],
])("rejects invalid input %j", async (body) => {
  expect((await send("POST", "/api/reminders", body)).status).toBe(400);
  expect(store.list()).toEqual([]);
});

describe("requests from other sites", () => {
  const body = { title: "evil", dueAt: NOW };

  it.each([
    ["foreign origin", { Origin: "https://evil.example" }],
    ["opaque origin", { Origin: "null" }],
    ["rebound host", { Host: "evil.example" }],
  ])("blocks a %s", async (_name, headers) => {
    expect((await send("POST", "/api/reminders", body, headers)).status).toBe(403);
    expect(store.list()).toEqual([]);
  });

  it("requires a JSON content type", async () => {
    const res = await send("POST", "/api/reminders", body, { "Content-Type": "text/plain" });
    expect(res.status).toBe(415);
  });
});

it("serves the UI but nothing outside its directory", async () => {
  expect((await send("GET", "/")).text).toContain("hi");
  for (const path of ["/../secret.txt", "/..%2fsecret.txt", "/%2e%2e/secret.txt"]) {
    const res = await send("GET", path);
    expect(res.status).toBe(404);
    expect(res.text).not.toContain("secret");
  }
});
