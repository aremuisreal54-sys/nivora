import { describe, expect, it } from "vitest";
import { filterTasksByLabel, filterTasksBySpace } from "@/lib/task-filters";
import type { TaskRecord } from "@/lib/demo-data";

function task(id: string, spaceId: string | null): TaskRecord {
  return {
    id,
    space_id: spaceId,
    project_id: null,
    title: id,
    description: null,
    status: "inbox",
    priority: "medium",
    due_at: null,
    estimated_minutes: null,
    recurrence_rule: null,
    subtasks: [],
    labels: [],
  };
}

describe("task life-space filter", () => {
  const tasks = [
    task("academic-1", "space-academic"),
    task("academic-2", "space-academic"),
    task("career-1", "space-career"),
    task("unfiled", null),
  ];

  it("returns every task when no space is selected", () => {
    expect(filterTasksBySpace(tasks, null)).toEqual(tasks);
  });

  it("keeps only tasks owned by the selected space", () => {
    expect(filterTasksBySpace(tasks, "space-academic").map((item) => item.id)).toEqual([
      "academic-1",
      "academic-2",
    ]);
  });

  it("returns an empty list for a space with no tasks", () => {
    expect(filterTasksBySpace(tasks, "space-health")).toEqual([]);
  });
});

describe("task label filter", () => {
  const labelled = [task("exam-1", null), task("deep-1", null), task("plain", null)];
  labelled[0].labels = [{ id: "label-exam", name: "exam", color_hex: "#EF4444" }];
  labelled[1].labels = [
    { id: "label-deep-work", name: "deep-work", color_hex: "#6366F1" },
    { id: "label-exam", name: "exam", color_hex: "#EF4444" },
  ];

  it("returns every task when no label is selected", () => {
    expect(filterTasksByLabel(labelled, null)).toEqual(labelled);
  });

  it("keeps tasks carrying the selected label", () => {
    expect(filterTasksByLabel(labelled, "label-exam").map((item) => item.id)).toEqual([
      "exam-1",
      "deep-1",
    ]);
  });

  it("returns an empty list for an unused label", () => {
    expect(filterTasksByLabel(labelled, "label-unused")).toEqual([]);
  });
});
