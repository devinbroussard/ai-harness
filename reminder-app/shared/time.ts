const pad = (n: number) => String(n).padStart(2, "0");

/** Epoch ms to the local values used by <input type="date"> and <input type="time">. */
export function toInputs(ms: number): { date: string; time: string } {
  const d = new Date(ms);
  return {
    date: `${String(d.getFullYear()).padStart(4, "0")}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`,
    time: `${pad(d.getHours())}:${pad(d.getMinutes())}`,
  };
}

/** Local date and time input values to epoch ms. NaN if either is incomplete. */
export function fromInputs(date: string, time: string): number {
  return new Date(`${date}T${time}`).getTime();
}

/** The next full hour, used as the default for a new reminder. */
export function nextHour(now: number): number {
  const d = new Date(now);
  d.setHours(d.getHours() + 1, 0, 0, 0);
  return d.getTime();
}

/** "Today, 3:00 PM", "Tomorrow, 9:00 AM", or "Tue, Jan 5, 9:00 AM". */
export function formatDue(dueAt: number, now: number): string {
  const due = new Date(dueAt);
  const today = new Date(now);
  const time = due.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
  // Calendar days, not 24-hour blocks, so this stays right across DST changes.
  const isDay = (offset: number) =>
    due.toDateString() ===
    new Date(today.getFullYear(), today.getMonth(), today.getDate() + offset).toDateString();

  if (isDay(0)) return `Today, ${time}`;
  if (isDay(1)) return `Tomorrow, ${time}`;
  if (isDay(-1)) return `Yesterday, ${time}`;
  const day = due.toLocaleDateString([], {
    weekday: "short",
    month: "short",
    day: "numeric",
    ...(due.getFullYear() !== today.getFullYear() && { year: "numeric" }),
  });
  return `${day}, ${time}`;
}
