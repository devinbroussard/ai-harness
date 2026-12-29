import { readFile } from "node:fs/promises";
import { createServer, type IncomingMessage, type Server, type ServerResponse } from "node:http";
import { extname, join, resolve, sep } from "node:path";
import { MAX_TITLE_LENGTH, type ReminderPatch } from "../shared/types.ts";
import type { ReminderStore } from "./store.ts";

const MAX_BODY_BYTES = 16 * 1024;
const MAX_DATE_MS = 8.64e15;
const LOCAL_HOSTS = new Set(["localhost", "127.0.0.1"]);
const MIME: Record<string, string> = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".svg": "image/svg+xml",
};

class HttpError extends Error {
  readonly status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

interface AppOptions {
  store: ReminderStore;
  staticDir: string;
  now?: () => number;
}

export function createApp({ store, staticDir, now = Date.now }: AppOptions): Server {
  async function api(req: IncomingMessage, res: ServerResponse, path: string) {
    if (path === "/api/health" && req.method === "GET") return json(res, 200, { ok: true });

    if (path === "/api/reminders") {
      if (req.method === "GET") return json(res, 200, store.list());
      if (req.method === "POST") {
        const { title, dueAt } = parsePatch(await readJson(req));
        if (title === undefined) throw new HttpError(400, "Title is required");
        if (dueAt === undefined) throw new HttpError(400, "Due time is required");
        return json(res, 201, store.create({ title, dueAt }, now()));
      }
      throw new HttpError(405, "Method not allowed");
    }

    const id = Number(/^\/api\/reminders\/(\d{1,15})$/.exec(path)?.[1] ?? NaN);
    if (Number.isNaN(id)) throw new HttpError(404, "Not found");

    if (req.method === "PATCH") {
      const updated = store.update(id, parsePatch(await readJson(req)), now());
      if (!updated) throw new HttpError(404, "Reminder not found");
      return json(res, 200, updated);
    }
    if (req.method === "DELETE") {
      if (!store.delete(id)) throw new HttpError(404, "Reminder not found");
      return void res.writeHead(204).end();
    }
    throw new HttpError(405, "Method not allowed");
  }

  async function serveStatic(req: IncomingMessage, res: ServerResponse, path: string) {
    if (req.method !== "GET" && req.method !== "HEAD") throw new HttpError(405, "Method not allowed");
    const root = resolve(staticDir);
    const file = resolve(join(root, path === "/" ? "index.html" : path));
    if (!file.startsWith(root + sep)) throw new HttpError(404, "Not found");
    const content = await readFile(file).catch(() => {
      throw new HttpError(404, path === "/" ? "UI not built. Run: npm run build" : "Not found");
    });
    res.writeHead(200, {
      "Content-Type": MIME[extname(file)] ?? "application/octet-stream",
      "Cache-Control": "no-cache",
    });
    res.end(req.method === "HEAD" ? undefined : content);
  }

  return createServer(async (req, res) => {
    try {
      assertLocal(req);
      let path: string;
      try {
        path = decodeURIComponent(new URL(req.url ?? "/", "http://localhost").pathname);
      } catch {
        throw new HttpError(400, "Invalid URL");
      }
      await (path.startsWith("/api/") ? api(req, res, path) : serveStatic(req, res, path));
    } catch (error) {
      if (!(error instanceof HttpError)) console.error(error);
      if (res.headersSent) return void res.destroy();
      const [status, message] =
        error instanceof HttpError ? [error.status, error.message] : [500, "Internal error"];
      json(res, status, { error: message });
    }
  });
}

/**
 * Listening on 127.0.0.1 doesn't stop a website open in the browser from sending
 * requests here. Checking Host blocks DNS rebinding; checking Origin blocks
 * cross-site writes.
 */
function assertLocal(req: IncomingMessage) {
  const isLocal = (url: string) => URL.canParse(url) && LOCAL_HOSTS.has(new URL(url).hostname);
  if (!isLocal(`http://${req.headers.host}`)) throw new HttpError(403, "Forbidden");
  if (req.headers.origin !== undefined && !isLocal(req.headers.origin)) {
    throw new HttpError(403, "Forbidden");
  }
}

function json(res: ServerResponse, status: number, body: unknown) {
  res.writeHead(status, { "Content-Type": "application/json", "Cache-Control": "no-store" });
  res.end(JSON.stringify(body));
}

async function readJson(req: IncomingMessage): Promise<unknown> {
  if (!req.headers["content-type"]?.startsWith("application/json")) {
    throw new HttpError(415, "Expected application/json");
  }
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of req as AsyncIterable<Buffer>) {
    size += chunk.length;
    if (size > MAX_BODY_BYTES) throw new HttpError(413, "Request too large");
    chunks.push(chunk);
  }
  try {
    return JSON.parse(Buffer.concat(chunks).toString("utf8"));
  } catch {
    throw new HttpError(400, "Invalid JSON");
  }
}

function parsePatch(body: unknown): ReminderPatch {
  if (typeof body !== "object" || body === null || Array.isArray(body)) {
    throw new HttpError(400, "Expected an object");
  }
  const { title, dueAt, completed } = body as Record<string, unknown>;
  const patch: ReminderPatch = {};
  if (title !== undefined) {
    const trimmed = typeof title === "string" ? title.trim() : "";
    if (!trimmed || trimmed.length > MAX_TITLE_LENGTH || trimmed.includes("\0")) {
      throw new HttpError(400, `Title must be 1 to ${MAX_TITLE_LENGTH} characters`);
    }
    patch.title = trimmed;
  }
  if (dueAt !== undefined) {
    if (!Number.isInteger(dueAt) || Math.abs(dueAt as number) > MAX_DATE_MS) {
      throw new HttpError(400, "Due time must be a valid timestamp");
    }
    patch.dueAt = dueAt as number;
  }
  if (completed !== undefined) {
    if (typeof completed !== "boolean") throw new HttpError(400, "Completed must be true or false");
    patch.completed = completed;
  }
  return patch;
}
