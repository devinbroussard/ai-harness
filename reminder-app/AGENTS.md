# Reminders

A local reminder app for Linux: a Node service that stores reminders in SQLite and sends desktop notifications, plus a React UI that it serves.

## Commands

Run these from `reminder-app/`.

- `npm run check`: typecheck, unit tests, and browser tests. Run it before calling a change done.
- `npm test`: unit tests only.
- `npm run build && npm start`: run the real app at http://127.0.0.1:4747. This uses the user's real reminders.
- `npm run dev:server` and `npm run dev:web`: development with live reload, in two terminals. Also uses the real reminders unless `REMINDERS_DB` is set.

## Layout

- `server/`: HTTP API (`app.ts`), scheduler, SQLite store, notifications
- `web/`: React UI
- `shared/`: types and time helpers used by both
- `e2e/`: Playwright tests, using a throwaway database and a fake notifier

## Rules

- Node runs the server's TypeScript directly. Use erasable syntax only (no enums or parameter properties) and include `.ts` in imports.
- Store and send times as epoch milliseconds. Convert to local time only for display, with the helpers in `shared/time.ts`.
- Pass the clock in as `now`. Unit tests must not wait on real time.
- The server has no runtime dependencies. Ask before adding one.
- Set `REMINDERS_DB` to a temporary path when experimenting. Never test against `~/.local/share/reminders`.
