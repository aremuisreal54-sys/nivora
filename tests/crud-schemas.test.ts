import { describe, expect, it } from "vitest";
import { updateTaskSchema } from "@/modules/tasks/schemas";
import { createLabelSchema } from "@/modules/labels/schema";
import {
  createMilestoneSchema,
  updateProjectSchema,
} from "@/modules/projects/service";
import { updateNoteSchema, createNoteSchema } from "@/modules/notes/service";
import {
  createAcademicSessionSchema,
  createClassSessionSchema,
  createExamSchema,
  createSemesterSchema,
  updateAssignmentSchema,
  updateCourseSchema,
} from "@/modules/academics/service";
import { createEventSchema } from "@/modules/calendar/service";

describe("MVP CRUD validation schemas", () => {
  it("accepts partial task updates and rejects unknown statuses", () => {
    expect(updateTaskSchema.parse({ status: "completed" })).toEqual({
      status: "completed",
    });
    expect(
      updateTaskSchema.safeParse({ status: "someday" }).success
    ).toBe(false);
  });

  it("validates label creation and task label assignment", () => {
    expect(createLabelSchema.parse({ name: " deep-work " })).toEqual({
      name: "deep-work",
      color_hex: "#7B7FDA",
    });
    expect(createLabelSchema.safeParse({ name: "" }).success).toBe(false);
    expect(
      updateTaskSchema.safeParse({ label_ids: ["label-1", "label-2"] }).success
    ).toBe(true);
  });

  it("validates assignment edits and completion status", () => {
    expect(
      updateAssignmentSchema.parse({ status: "completed", weight_percent: 25 })
    ).toEqual({ status: "completed", weight_percent: 25 });
    expect(
      updateAssignmentSchema.safeParse({ status: "finished" }).success
    ).toBe(false);
    expect(updateAssignmentSchema.safeParse({}).success).toBe(false);
  });

  it("validates project updates and milestone creation", () => {
    expect(updateProjectSchema.parse({ status: "on_hold" })).toEqual({
      status: "on_hold",
    });
    expect(
      createMilestoneSchema.safeParse({ title: "Ship MVP" }).success
    ).toBe(true);
    expect(createMilestoneSchema.safeParse({ title: "" }).success).toBe(false);
  });

  it("supports archiving notes and rejects invalid note types", () => {
    expect(updateNoteSchema.parse({ is_archived: true })).toEqual({
      is_archived: true,
    });
    expect(
      updateNoteSchema.safeParse({ note_type: "todo" }).success
    ).toBe(false);
    expect(
      createNoteSchema.parse({
        title: "Linked note",
        links: [{ target_type: "course", target_id: "course-1" }],
      }).links
    ).toEqual([{ target_type: "course", target_id: "course-1" }]);
    expect(
      createNoteSchema.safeParse({
        title: "Bad link",
        links: [{ target_type: "calendar", target_id: "x" }],
      }).success
    ).toBe(false);
  });

  it("validates academic sessions and semesters", () => {
    expect(
      createAcademicSessionSchema.parse({ name: " 2026/2027 " }).name
    ).toBe("2026/2027");
    expect(createAcademicSessionSchema.safeParse({ name: "" }).success).toBe(
      false
    );
    expect(
      createSemesterSchema.safeParse({
        session_id: "session-1",
        name: "First Semester",
        start_date: "2026-09-01",
        end_date: "2027-01-31",
      }).success
    ).toBe(true);
    expect(
      createSemesterSchema.safeParse({
        session_id: "session-1",
        name: "Backwards",
        start_date: "2027-02-01",
        end_date: "2026-09-01",
      }).success
    ).toBe(false);
  });

  it("validates academic timetable, exam, and course updates", () => {
    expect(
      createClassSessionSchema.parse({
        day_of_week: 1,
        start_time: "09:00",
        end_time: "11:00",
      })
    ).toMatchObject({ session_type: "lecture" });
    expect(
      createClassSessionSchema.safeParse({
        day_of_week: 9,
        start_time: "09:00",
        end_time: "11:00",
      }).success
    ).toBe(false);

    expect(
      createExamSchema.safeParse({
        title: "BME 303 Final",
        exam_date: "2026-12-15T09:00:00.000Z",
      }).success
    ).toBe(true);
    expect(
      createExamSchema.safeParse({
        title: "BME 303 Final",
        exam_date: "not-a-date",
      }).success
    ).toBe(false);

    expect(
      updateCourseSchema.parse({ lecturer_name: "Dr. Ada" })
    ).toEqual({ lecturer_name: "Dr. Ada" });
  });

  it("validates calendar event creation", () => {
    const parsed = createEventSchema.parse({
      title: "Study block",
      start_at: "2026-12-02T09:00:00.000Z",
      end_at: "2026-12-02T10:00:00.000Z",
    });
    expect(parsed.category).toBe("personal");
    expect(parsed.is_all_day).toBe(false);
    expect(
      createEventSchema.safeParse({
        title: "Bad category",
        category: "errands",
        start_at: "2026-12-02T09:00:00.000Z",
        end_at: "2026-12-02T10:00:00.000Z",
      }).success
    ).toBe(false);
  });
});
