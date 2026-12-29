/** All times are epoch milliseconds (UTC). Convert to local time only for display. */
export interface Reminder {
  id: number;
  title: string;
  dueAt: number;
  createdAt: number;
  completedAt: number | null;
  notifiedAt: number | null;
}

export interface NewReminder {
  title: string;
  dueAt: number;
}

export interface ReminderPatch {
  title?: string;
  dueAt?: number;
  completed?: boolean;
}

export const MAX_TITLE_LENGTH = 200;
