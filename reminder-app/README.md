# Reminders

A small reminder app that runs locally and sends desktop notifications, even when its window is closed.

From this folder:

```sh
npm install
npm run build
npm start        # http://127.0.0.1:4747
npm run check    # typecheck, unit tests, browser tests
```

Browser tests use the installed Google Chrome. Reminders are stored in `~/.local/share/reminders/reminders.db`.

To start it at login (assumes the repo is at `~/dev/ai-harness`):

```sh
systemctl --user enable --now ~/dev/ai-harness/reminder-app/systemd/reminders.service
```
