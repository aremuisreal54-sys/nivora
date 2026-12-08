/** Presentation helpers for the reminder inbox. */

export function isActiveReminder(status: string): boolean {
  return status !== "dismissed" && status !== "failed";
}

export function isDueReminder(
  remindAt: string,
  now: Date = new Date()
): boolean {
  const timestamp = new Date(remindAt).getTime();
  if (Number.isNaN(timestamp)) return false;
  return timestamp <= now.getTime();
}

function durationLabel(minutes: number): string {
  if (minutes < 60) return `${minutes} min`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours} hr`;
  const days = Math.round(hours / 24);
  return `${days} day${days === 1 ? "" : "s"}`;
}

/** Human label such as "in 25 min", "12 min ago", or "now". */
export function reminderTimingLabel(
  remindAt: string,
  now: Date = new Date()
): string {
  const timestamp = new Date(remindAt).getTime();
  if (Number.isNaN(timestamp)) return "";
  const minutes = Math.round((timestamp - now.getTime()) / 60000);
  if (Math.abs(minutes) < 1) return "now";
  return minutes > 0
    ? `in ${durationLabel(minutes)}`
    : `${durationLabel(-minutes)} ago`;
}

export function reminderTargetLabel(targetType: string): string {
  switch (targetType) {
    case "task":
      return "Task";
    case "event":
      return "Event";
    case "assignment":
      return "Assignment";
    case "exam":
      return "Exam";
    default:
      return "Reminder";
  }
}
