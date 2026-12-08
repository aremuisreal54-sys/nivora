import type { EventRecord, TaskRecord } from "@/lib/demo-data";

export interface GoogleCalendarEventPayload {
  summary: string;
  description?: string;
  location?: string;
  start: { dateTime: string; timeZone: string };
  end: { dateTime: string; timeZone: string };
  reminders?: {
    useDefault: boolean;
  };
  extendedProperties: {
    private: {
      nivoraId: string;
      nivoraType: "event" | "task";
    };
  };
}

export function mapEventToGooglePayload(
  event: Pick<EventRecord, "id" | "title" | "description" | "location" | "start_at" | "end_at" | "category">,
  timeZone = "UTC"
): GoogleCalendarEventPayload {
  return {
    summary: event.title,
    description: event.description
      ? `${event.description}\n\n[Synced from NIVORA · ${event.category}]`
      : `[Synced from NIVORA · ${event.category}]`,
    ...(event.location ? { location: event.location } : {}),
    start: { dateTime: new Date(event.start_at).toISOString(), timeZone },
    end: { dateTime: new Date(event.end_at).toISOString(), timeZone },
    reminders: { useDefault: true },
    extendedProperties: {
      private: {
        nivoraId: event.id,
        nivoraType: "event",
      },
    },
  };
}

/**
 * Maps a NIVORA task with a deadline (`due_at`) to a Google Calendar event so
 * every task on the app calendar appears on the user's phone Google Calendar.
 */
export function mapTaskToGooglePayload(
  task: Pick<TaskRecord, "id" | "title" | "description" | "status" | "priority" | "due_at" | "estimated_minutes">,
  timeZone = "UTC"
): GoogleCalendarEventPayload | null {
  if (!task.due_at || task.status === "cancelled") return null;
  const dueMs = new Date(task.due_at).getTime();
  if (Number.isNaN(dueMs)) return null;

  const durationMinutes = Math.min(
    240,
    Math.max(15, task.estimated_minutes ?? 30)
  );
  const startMs = dueMs - durationMinutes * 60000;
  const prefix = task.status === "completed" ? "[Done] " : "[Task] ";

  return {
    summary: `${prefix}${task.title}`,
    description: [
      task.description ?? "",
      `Priority: ${task.priority} · Status: ${task.status}`,
      "[Synced from NIVORA Tasks]",
    ]
      .filter(Boolean)
      .join("\n"),
    start: { dateTime: new Date(startMs).toISOString(), timeZone },
    end: { dateTime: new Date(dueMs).toISOString(), timeZone },
    reminders: { useDefault: true },
    extendedProperties: {
      private: {
        nivoraId: task.id,
        nivoraType: "task",
      },
    },
  };
}
