import { type SubmitEvent, useCallback, useEffect, useRef, useState } from "react";
import { formatDue, fromInputs, nextHour, toInputs } from "../../shared/time.ts";
import { MAX_TITLE_LENGTH, type NewReminder, type Reminder } from "../../shared/types.ts";
import { api } from "./api.ts";

const REFRESH_MS = 10_000;

export function App() {
  const [reminders, setReminders] = useState<Reminder[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [now, setNow] = useState(Date.now);
  const [editingId, setEditingId] = useState<number | null>(null);
  const latestRequest = useRef(0);

  const refresh = useCallback(async () => {
    // Ignore a slow response if a newer request has started since.
    const request = ++latestRequest.current;
    try {
      const list = await api.list();
      if (request !== latestRequest.current) return;
      setReminders(list);
      setNow(Date.now());
      setError(null);
    } catch (e) {
      if (request === latestRequest.current) setError((e as Error).message);
    }
  }, []);

  useEffect(() => {
    void refresh();
    const timer = setInterval(refresh, REFRESH_MS);
    window.addEventListener("focus", refresh);
    return () => {
      clearInterval(timer);
      window.removeEventListener("focus", refresh);
    };
  }, [refresh]);

  /** Runs a change, then reloads. Returns whether it worked, so forms can keep their input. */
  async function change(action: () => Promise<unknown>): Promise<boolean> {
    try {
      await action();
    } catch (e) {
      setError((e as Error).message);
      return false;
    }
    await refresh();
    return true;
  }

  const upcoming = reminders?.filter((r) => r.completedAt === null) ?? [];
  const completed = (reminders?.filter((r) => r.completedAt !== null) ?? []).sort(
    (a, b) => b.completedAt! - a.completedAt!,
  );

  const row = (r: Reminder) =>
    r.id === editingId ? (
      <li key={r.id} className="editing">
        <ReminderForm
          initial={r}
          submitLabel="Save"
          onCancel={() => setEditingId(null)}
          onSubmit={async (input) => {
            const ok = await change(() => api.update(r.id, input));
            if (ok) setEditingId(null);
            return ok;
          }}
        />
      </li>
    ) : (
      <ReminderRow
        key={r.id}
        reminder={r}
        now={now}
        onToggle={() => change(() => api.update(r.id, { completed: r.completedAt === null }))}
        onEdit={() => setEditingId(r.id)}
        onDelete={() => change(() => api.remove(r.id))}
      />
    );

  return (
    <main>
      <h1>Reminders</h1>
      <ReminderForm submitLabel="Add" onSubmit={(input) => change(() => api.create(input))} />
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}

      {reminders && (
        <>
          <section aria-labelledby="upcoming">
            <h2 id="upcoming">Upcoming</h2>
            {upcoming.length ? <ul>{upcoming.map(row)}</ul> : <p className="empty">Nothing coming up.</p>}
          </section>
          {completed.length > 0 && (
            <section aria-labelledby="completed">
              <h2 id="completed">Completed</h2>
              <ul>{completed.map(row)}</ul>
            </section>
          )}
        </>
      )}
    </main>
  );
}

interface FormProps {
  initial?: NewReminder;
  submitLabel: string;
  onSubmit: (input: NewReminder) => Promise<boolean>;
  onCancel?: () => void;
}

function ReminderForm({ initial, submitLabel, onSubmit, onCancel }: FormProps) {
  const [title, setTitle] = useState(initial?.title ?? "");
  const [when, setWhen] = useState(() => toInputs(initial?.dueAt ?? nextHour(Date.now())));
  const [saving, setSaving] = useState(false);
  const titleRef = useRef<HTMLInputElement>(null);

  async function submit(event: SubmitEvent) {
    event.preventDefault();
    let dueAt = fromInputs(when.date, when.time);
    if (saving || Number.isNaN(dueAt)) return;
    // The inputs drop seconds. Keep the exact time if it wasn't edited, so that a
    // rename doesn't count as rescheduling.
    if (initial) {
      const before = toInputs(initial.dueAt);
      if (before.date === when.date && before.time === when.time) dueAt = initial.dueAt;
    }
    setSaving(true);
    const ok = await onSubmit({ title, dueAt });
    setSaving(false);
    if (ok && !initial) {
      setTitle("");
      setWhen(toInputs(nextHour(Date.now())));
      titleRef.current?.focus();
    }
  }

  return (
    <form
      onSubmit={submit}
      aria-label={initial ? "Edit reminder" : "New reminder"}
      onKeyDown={(e) => e.key === "Escape" && onCancel?.()}
    >
      <input
        ref={titleRef}
        className="title"
        aria-label="Title"
        placeholder="Remind me to…"
        value={title}
        onChange={(e) => setTitle(e.target.value)}
        maxLength={MAX_TITLE_LENGTH}
        pattern=".*\S.*"
        title="Enter a title"
        required
        autoFocus
      />
      <div className="when">
        <input
          type="date"
          aria-label="Date"
          value={when.date}
          max="9999-12-31"
          onChange={(e) => setWhen({ ...when, date: e.target.value })}
          required
        />
        <input
          type="time"
          aria-label="Time"
          value={when.time}
          onChange={(e) => setWhen({ ...when, time: e.target.value })}
          required
        />
        <span className="spacer" />
        {onCancel && (
          <button type="button" className="quiet" onClick={onCancel}>
            Cancel
          </button>
        )}
        <button type="submit" className="primary" disabled={saving}>
          {submitLabel}
        </button>
      </div>
    </form>
  );
}

interface RowProps {
  reminder: Reminder;
  now: number;
  onToggle: () => void;
  onEdit: () => void;
  onDelete: () => void;
}

function ReminderRow({ reminder, now, onToggle, onEdit, onDelete }: RowProps) {
  const [confirming, setConfirming] = useState(false);
  const { title, dueAt, completedAt } = reminder;
  const done = completedAt !== null;
  const overdue = !done && dueAt <= now;

  return (
    <li className={done ? "done" : undefined}>
      <input type="checkbox" checked={done} onChange={onToggle} aria-label={`Complete ${title}`} />
      <div className="details">
        <span className="name">{title}</span>
        <time dateTime={new Date(dueAt).toISOString()} className={overdue ? "overdue" : undefined}>
          {overdue && "Overdue · "}
          {formatDue(dueAt, now)}
        </time>
      </div>
      <div className="actions">
        {!done && (
          <button type="button" className="quiet" onClick={onEdit} aria-label={`Edit ${title}`}>
            Edit
          </button>
        )}
        <button
          type="button"
          className={confirming ? "quiet danger" : "quiet"}
          onClick={() => (confirming ? onDelete() : setConfirming(true))}
          onBlur={() => setConfirming(false)}
          aria-label={confirming ? `Confirm delete ${title}` : `Delete ${title}`}
        >
          {confirming ? "Really delete?" : "Delete"}
        </button>
      </div>
    </li>
  );
}
