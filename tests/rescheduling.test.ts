import { describe, expect, it } from "vitest";
import { buildReschedulePlan, prioritizeTasks } from "@/modules/calendar/rescheduling";
import type { TimeInterval } from "@/modules/calendar/conflict-engine";

describe("Smart rescheduling engine", () => {
  const busy: TimeInterval[] = [
    {
      id: "lecture",
      title: "Lecture",
      start_at: "2026-11-30T08:00:00.000Z",
      end_at: "2026-11-30T09:00:00.000Z",
      is_busy: true,
    },
    {
      id: "meeting",
      title: "Meeting",
      start_at: "2026-11-30T12:00:00.000Z",
      end_at: "2026-11-30T13:00:00.000Z",
      is_busy: true,
    },
  ];

  it("sorts by priority, then deadline, then estimated duration", () => {
    const sorted = prioritizeTasks([
      {
        id: "low",
        title: "Low",
        status: "upcoming",
        priority: "low",
        due_at: "2026-11-29T17:00:00.000Z",
        estimated_minutes: 30,
      },
      {
        id: "urgent",
        title: "Urgent",
        status: "upcoming",
        priority: "urgent",
        due_at: "2026-12-01T17:00:00.000Z",
        estimated_minutes: 90,
      },
    ]);
    expect(sorted.map((task) => task.id)).toEqual(["urgent", "low"]);
  });

  it("packs tasks into conflict-free slots without overlapping busy blocks", () => {
    const plan = buildReschedulePlan({
      tasks: [
        {
          id: "low",
          title: "Low priority task",
          status: "upcoming",
          priority: "low",
          due_at: null,
          estimated_minutes: 60,
        },
        {
          id: "high",
          title: "High priority task",
          status: "in_progress",
          priority: "high",
          due_at: "2026-11-30T11:00:00.000Z",
          estimated_minutes: 60,
        },
        {
          id: "urgent",
          title: "Overdue urgent task",
          status: "in_progress",
          priority: "urgent",
          due_at: "2026-11-29T17:00:00.000Z",
          estimated_minutes: 90,
        },
      ],
      busyIntervals: busy,
      windowStart: "2026-11-30T08:00:00.000Z",
      windowEnd: "2026-11-30T18:00:00.000Z",
      nowIso: "2026-11-30T18:00:00.000Z",
      bufferMinutes: 10,
    });

    expect(plan.operations.map((operation) => operation.task_id)).toEqual([
      "urgent",
      "high",
      "low",
    ]);
    expect(plan.operations.map((operation) => operation.start_at)).toEqual([
      "2026-11-30T09:10:00.000Z",
      "2026-11-30T10:50:00.000Z",
      "2026-11-30T13:10:00.000Z",
    ]);
    expect(plan.unscheduled).toHaveLength(0);
  });
});
