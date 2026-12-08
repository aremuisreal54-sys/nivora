import { describe, expect, it } from "vitest";
import { projectUnifiedCalendar } from "@/modules/calendar/projection";

describe("Unified Calendar projection", () => {
  const rangeStart = "2026-11-30T00:00:00.000Z";
  const rangeEnd = "2026-12-08T00:00:00.000Z";

  it("expands recurrences, applies exceptions and projects classes, exams and deadlines", () => {
    const { items, busyItems } = projectUnifiedCalendar({
      rangeStart,
      rangeEnd,
      timeZone: "UTC",
      events: [
        {
          id: "evt-1",
          title: "Weekly Review",
          category: "personal",
          source_type: "manual",
          start_at: "2026-11-30T09:00:00.000Z",
          end_at: "2026-11-30T10:00:00.000Z",
          recurrence_rule: "FREQ=WEEKLY;BYDAY=MO",
          is_busy: true,
        },
      ],
      exceptions: [
        {
          source_type: "event",
          source_id: "evt-1",
          original_start_at: "2026-11-30T09:00:00.000Z",
          exception_type: "cancelled",
        },
        {
          source_type: "class_session",
          source_id: "class-1",
          original_start_at: "2026-11-30T09:00:00.000Z",
          exception_type: "modified",
          override_start_at: "2026-11-30T11:00:00.000Z",
        },
      ],
      classSessions: [
        {
          id: "class-1",
          course_id: "course-1",
          course_code: "BME 303",
          day_of_week: 1,
          start_time: "09:00",
          end_time: "10:00",
          session_type: "lecture",
          semester_start_date: "2026-11-01",
          semester_end_date: "2026-12-31",
        },
      ],
      exams: [
        {
          id: "exam-1",
          course_id: "course-1",
          course_code: "BME 303",
          title: "Final Exam",
          exam_date: "2026-12-03T14:00:00.000Z",
          duration_minutes: 120,
        },
      ],
      tasks: [
        {
          id: "task-1",
          title: "Submit lab report",
          due_at: "2026-12-01T17:00:00.000Z",
          priority: "urgent",
          status: "upcoming",
        },
      ],
    });

    expect(items).toHaveLength(5);
    expect(items.map((item) => item.type)).toEqual([
      "class_session",
      "deadline",
      "exam",
      "event",
      "class_session",
    ]);
    expect(items[0].start_at).toBe("2026-11-30T11:00:00.000Z");
    expect(items[0].end_at).toBe("2026-11-30T12:00:00.000Z");
    expect(items.at(-1)?.start_at).toBe("2026-12-07T09:00:00.000Z");
    expect(busyItems).toHaveLength(4);
    expect(busyItems.some((item) => item.id === "deadline-task-1")).toBe(false);
  });

  it("does not project classes outside semester bounds", () => {
    const { items } = projectUnifiedCalendar({
      rangeStart,
      rangeEnd,
      timeZone: "UTC",
      events: [],
      classSessions: [
        {
          id: "class-2",
          course_id: "course-2",
          day_of_week: 1,
          start_time: "09:00",
          end_time: "10:00",
          semester_start_date: "2026-12-01",
          semester_end_date: "2026-12-31",
        },
      ],
    });

    expect(items).toHaveLength(1);
    expect(items[0].start_at).toBe("2026-12-07T09:00:00.000Z");
  });
});
