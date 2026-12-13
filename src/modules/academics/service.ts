import { z } from "zod";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import {
  demoAcademicSessions,
  demoCourses,
  demoSemesters,
  demoTasks,
  type AcademicSessionRecord,
  type CourseRecord,
  type SemesterRecord,
  type TaskStatus,
} from "@/lib/demo-data";

const academicSessionFields = {
  name: z.string().trim().min(2).max(100),
  is_current: z.boolean(),
};

export const createAcademicSessionSchema = z.object({
  ...academicSessionFields,
  is_current: academicSessionFields.is_current.default(false),
});

export const updateAcademicSessionSchema = z
  .object(academicSessionFields)
  .partial();

const semesterFields = {
  session_id: z.string().trim().min(1),
  name: z.string().trim().min(2).max(100),
  start_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  end_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  is_current: z.boolean(),
};

export const createSemesterSchema = z
  .object({
    ...semesterFields,
    is_current: semesterFields.is_current.default(false),
  })
  .refine(
    (input) => input.end_date >= input.start_date,
    {
      message: "End date must be on or after the start date",
      path: ["end_date"],
    }
  );

export const updateSemesterSchema = z.object(semesterFields).partial();

const courseFields = {
  semester_id: z.string().optional(),
  code: z.string().trim().min(2).max(24),
  title: z.string().trim().min(2).max(200),
  lecturer_name: z.string().max(120),
  color_hex: z.string(),
};

export const createCourseSchema = z.object({
  ...courseFields,
  lecturer_name: courseFields.lecturer_name.default("TBA"),
  color_hex: courseFields.color_hex.default("#68BC98"),
});

export const createAssignmentSchema = z.object({
  course_id: z.string(),
  title: z.string().trim().min(2).max(200),
  due_at: z.string().datetime({ offset: true }),
  weight_percent: z.number().min(0).max(100).default(10),
  priority: z.enum(["low", "medium", "high", "urgent"]).default("high"),
});

export const createClassSessionSchema = z.object({
  day_of_week: z.number().int().min(0).max(6),
  start_time: z.string().regex(/^\d{2}:\d{2}(:\d{2})?$/),
  end_time: z.string().regex(/^\d{2}:\d{2}(:\d{2})?$/),
  venue: z.string().max(200).nullable().optional(),
  session_type: z.enum(["lecture", "lab", "tutorial"]).default("lecture"),
});

export const createExamSchema = z.object({
  title: z.string().trim().min(2).max(200),
  exam_date: z.string().datetime({ offset: true }),
  duration_minutes: z.number().int().min(15).max(600).default(120),
  venue: z.string().max(200).nullable().optional(),
});

export async function listAcademicSessions(
  userId: string
): Promise<AcademicSessionRecord[]> {
  const supabase = await createSupabaseServerClient();
  if (!supabase) {
    return [...demoAcademicSessions].sort((a, b) => {
      if (a.is_current !== b.is_current) return a.is_current ? -1 : 1;
      return b.name.localeCompare(a.name);
    });
  }

  const { data, error } = await supabase
    .from("academic_sessions")
    .select("id, name, is_current")
    .eq("user_id", userId)
    .order("is_current", { ascending: false })
    .order("name", { ascending: false });
  if (error) throw new Error(error.message);
  return (data ?? []) as AcademicSessionRecord[];
}

export async function createAcademicSession(
  userId: string,
  input: z.infer<typeof createAcademicSessionSchema>
): Promise<AcademicSessionRecord> {
  const supabase = await createSupabaseServerClient();
  if (!supabase) {
    if (input.is_current) {
      for (const session of demoAcademicSessions) session.is_current = false;
    }
    const session: AcademicSessionRecord = {
      id: `session-${Date.now()}`,
      name: input.name,
      is_current: input.is_current,
    };
    demoAcademicSessions.unshift(session);
    return session;
  }

  if (input.is_current) {
    const { error: clearError } = await supabase
      .from("academic_sessions")
      .update({ is_current: false })
      .eq("user_id", userId)
      .eq("is_current", true);
    if (clearError) throw new Error(clearError.message);
  }

  const { data, error } = await supabase
    .from("academic_sessions")
    .insert({ user_id: userId, name: input.name, is_current: input.is_current })
    .select("id, name, is_current")
    .single();
  if (error) throw new Error(error.message);
  return data as AcademicSessionRecord;
}

export async function updateAcademicSession(
  userId: string,
  sessionId: string,
  input: z.infer<typeof updateAcademicSessionSchema>
): Promise<AcademicSessionRecord | null> {
  const supabase = await createSupabaseServerClient();
  if (!supabase) {
    const session = demoAcademicSessions.find((item) => item.id === sessionId);
    if (!session) return null;
    if (input.is_current) {
      for (const item of demoAcademicSessions) item.is_current = false;
    }
    Object.assign(session, input);
    return session;
  }

  if (input.is_current) {
    const { error: clearError } = await supabase
      .from("academic_sessions")
      .update({ is_current: false })
      .eq("user_id", userId)
      .eq("is_current", true);
    if (clearError) throw new Error(clearError.message);
  }

  const { data, error } = await supabase
    .from("academic_sessions")
    .update(input)
    .eq("id", sessionId)
    .eq("user_id", userId)
    .select("id, name, is_current")
    .maybeSingle();
  if (error) throw new Error(error.message);
  return (data as AcademicSessionRecord | null) ?? null;
}

export async function listSemesters(userId: string): Promise<SemesterRecord[]> {
  const supabase = await createSupabaseServerClient();
  if (!supabase) {
    return [...demoSemesters].sort((a, b) => {
      if (a.is_current !== b.is_current) return a.is_current ? -1 : 1;
      return a.start_date.localeCompare(b.start_date);
    });
  }

  const { data, error } = await supabase
    .from("semesters")
    .select("id, session_id, name, start_date, end_date, is_current")
    .eq("user_id", userId)
    .order("is_current", { ascending: false })
    .order("start_date", { ascending: true });
  if (error) throw new Error(error.message);
  return (data ?? []) as SemesterRecord[];
}

export async function createSemester(
  userId: string,
  input: z.infer<typeof createSemesterSchema>
): Promise<SemesterRecord> {
  const supabase = await createSupabaseServerClient();
  if (!supabase) {
    if (input.is_current) {
      for (const semester of demoSemesters) semester.is_current = false;
    }
    const semester: SemesterRecord = {
      id: `semester-${Date.now()}`,
      ...input,
    };
    demoSemesters.push(semester);
    return semester;
  }

  if (input.is_current) {
    const { error: clearError } = await supabase
      .from("semesters")
      .update({ is_current: false })
      .eq("user_id", userId)
      .eq("is_current", true);
    if (clearError) throw new Error(clearError.message);
  }

  const { data, error } = await supabase
    .from("semesters")
    .insert({ user_id: userId, ...input })
    .select("id, session_id, name, start_date, end_date, is_current")
    .single();
  if (error) throw new Error(error.message);
  return data as SemesterRecord;
}

export async function updateSemester(
  userId: string,
  semesterId: string,
  input: z.infer<typeof updateSemesterSchema>
): Promise<SemesterRecord | null> {
  const supabase = await createSupabaseServerClient();
  if (!supabase) {
    const semester = demoSemesters.find((item) => item.id === semesterId);
    if (!semester) return null;
    if (input.is_current) {
      for (const item of demoSemesters) item.is_current = false;
    }
    Object.assign(semester, input);
    return semester;
  }

  if (input.is_current) {
    const { error: clearError } = await supabase
      .from("semesters")
      .update({ is_current: false })
      .eq("user_id", userId)
      .eq("is_current", true);
    if (clearError) throw new Error(clearError.message);
  }

  const { data, error } = await supabase
    .from("semesters")
    .update(input)
    .eq("id", semesterId)
    .eq("user_id", userId)
    .select("id, session_id, name, start_date, end_date, is_current")
    .maybeSingle();
  if (error) throw new Error(error.message);
  return (data as SemesterRecord | null) ?? null;
}

type AssignmentView = CourseRecord["assignments"][number];

interface AssignmentJoinRow {
  id: string;
  task_id: string;
  weight_percent?: number | string | null;
  tasks?:
    | { title?: string | null; due_at?: string | null; status?: TaskStatus | null }[]
    | { title?: string | null; due_at?: string | null; status?: TaskStatus | null }
    | null;
}

function mapAssignmentRow(row: AssignmentJoinRow): AssignmentView {
  const linkedTask = Array.isArray(row.tasks) ? row.tasks[0] : row.tasks;
  return {
    id: row.id,
    task_id: row.task_id,
    title: linkedTask?.title ?? "Assignment",
    due_at: linkedTask?.due_at ?? new Date().toISOString(),
    status: (linkedTask?.status as TaskStatus | undefined) ?? "upcoming",
    weight_percent: Number(row.weight_percent ?? 0),
  };
}

export async function listCourses(userId: string): Promise<CourseRecord[]> {
  const supabase = await createSupabaseServerClient();
  if (!supabase) return demoCourses;

  const { data, error } = await supabase
    .from("courses")
    .select(
      "id, semester_id, code, title, lecturer_name, color_hex, class_sessions(id, day_of_week, start_time, end_time, venue, session_type), assignments(id, task_id, weight_percent, tasks(title, due_at, status)), examinations(id, title, exam_date, duration_minutes, venue)"
    )
    .eq("user_id", userId);

  if (error) throw new Error(error.message);
  return (data ?? []).map((row) => ({
    id: row.id,
    semester_id: (row.semester_id as string | null) ?? null,
    code: row.code,
    title: row.title,
    lecturer_name: row.lecturer_name ?? "TBA",
    color_hex: row.color_hex,
    timetable: (row.class_sessions ?? []) as CourseRecord["timetable"],
    assignments: ((row.assignments ?? []) as AssignmentJoinRow[]).map(
      mapAssignmentRow
    ),
    exams: (row.examinations ?? []) as CourseRecord["exams"],
  }));
}

/**
 * Creates a canonical task + linked assignment without duplicating commitment data.
 */
export async function createAssignmentWithTask(
  userId: string,
  input: z.infer<typeof createAssignmentSchema>
) {
  const supabase = await createSupabaseServerClient();
  if (!supabase) {
    const course = demoCourses.find((c) => c.id === input.course_id);
    if (!course) throw new Error("Course not found");
    const taskId = `task-${Date.now()}`;
    demoTasks.unshift({
      id: taskId,
      space_id: "space-academic",
      project_id: null,
      title: `${course.code}: ${input.title}`,
      description: `Academic assignment (${input.weight_percent}% weight)`,
      status: "upcoming",
      priority: input.priority,
      due_at: input.due_at,
      estimated_minutes: 90,
      recurrence_rule: null,
      course_code: course.code,
      subtasks: [],
      labels: [],
    });
    const assignment = {
      id: `assign-${Date.now()}`,
      task_id: taskId,
      title: input.title,
      due_at: input.due_at,
      status: "upcoming" as const,
      weight_percent: input.weight_percent,
    };
    course.assignments.push(assignment);
    return assignment;
  }

  const { data: task, error: taskErr } = await supabase
    .from("tasks")
    .insert({
      user_id: userId,
      title: input.title,
      status: "upcoming",
      priority: input.priority,
      due_at: input.due_at,
    })
    .select()
    .single();
  if (taskErr) throw new Error(taskErr.message);

  const { data: assignment, error: assignErr } = await supabase
    .from("assignments")
    .insert({
      user_id: userId,
      course_id: input.course_id,
      task_id: task.id,
      weight_percent: input.weight_percent,
    })
    .select()
    .single();
  if (assignErr) throw new Error(assignErr.message);

  return assignment;
}

export const updateAssignmentSchema = z
  .object({
    title: z.string().trim().min(2).max(200).optional(),
    due_at: z.string().datetime({ offset: true }).optional(),
    weight_percent: z.number().min(0).max(100).optional(),
    status: z
      .enum(["inbox", "upcoming", "in_progress", "completed", "cancelled"])
      .optional(),
    priority: z.enum(["low", "medium", "high", "urgent"]).optional(),
  })
  .refine((value) => Object.keys(value).length > 0, {
    message: "Provide at least one field to update",
  });

export type UpdateAssignmentInput = z.infer<typeof updateAssignmentSchema>;

/**
 * Updates the assignment row plus its canonical task. Title, due date, status
 * and priority live on the task; only the grade weight lives on the assignment.
 */
export async function updateAssignment(
  userId: string,
  courseId: string,
  assignmentId: string,
  input: UpdateAssignmentInput
): Promise<AssignmentView | null> {
  const supabase = await createSupabaseServerClient();
  if (!supabase) {
    const course = demoCourses.find((item) => item.id === courseId);
    const assignment = course?.assignments.find(
      (item) => item.id === assignmentId
    );
    if (!assignment) return null;
    const task = demoTasks.find((item) => item.id === assignment.task_id);
    if (input.title !== undefined) {
      assignment.title = input.title;
      if (task) task.title = input.title;
    }
    if (input.due_at !== undefined) {
      assignment.due_at = input.due_at;
      if (task) task.due_at = input.due_at;
    }
    if (input.status !== undefined) {
      assignment.status = input.status;
      if (task) task.status = input.status;
    }
    if (input.weight_percent !== undefined) {
      assignment.weight_percent = input.weight_percent;
    }
    if (input.priority !== undefined && task) task.priority = input.priority;
    return { ...assignment };
  }

  const { data: existing, error: findError } = await supabase
    .from("assignments")
    .select("id, task_id")
    .eq("id", assignmentId)
    .eq("course_id", courseId)
    .eq("user_id", userId)
    .maybeSingle();
  if (findError) throw new Error(findError.message);
  if (!existing) return null;

  const taskPatch: Record<string, unknown> = {};
  if (input.title !== undefined) taskPatch.title = input.title;
  if (input.due_at !== undefined) taskPatch.due_at = input.due_at;
  if (input.status !== undefined) taskPatch.status = input.status;
  if (input.priority !== undefined) taskPatch.priority = input.priority;

  if (existing.task_id && Object.keys(taskPatch).length > 0) {
    const { error } = await supabase
      .from("tasks")
      .update(taskPatch)
      .eq("id", existing.task_id)
      .eq("user_id", userId);
    if (error) throw new Error(error.message);
  }

  if (input.weight_percent !== undefined) {
    const { error } = await supabase
      .from("assignments")
      .update({ weight_percent: input.weight_percent })
      .eq("id", assignmentId)
      .eq("user_id", userId);
    if (error) throw new Error(error.message);
  }

  const { data, error } = await supabase
    .from("assignments")
    .select("id, task_id, weight_percent, tasks(title, due_at, status)")
    .eq("id", assignmentId)
    .eq("user_id", userId)
    .maybeSingle();
  if (error) throw new Error(error.message);
  return data ? mapAssignmentRow(data as AssignmentJoinRow) : null;
}

/** Deletes the assignment and the canonical task it owns. */
export async function deleteAssignment(
  userId: string,
  courseId: string,
  assignmentId: string
): Promise<boolean> {
  const supabase = await createSupabaseServerClient();
  if (!supabase) {
    const course = demoCourses.find((item) => item.id === courseId);
    const assignment = course?.assignments.find(
      (item) => item.id === assignmentId
    );
    if (!course || !assignment) return false;
    course.assignments = course.assignments.filter(
      (item) => item.id !== assignmentId
    );
    const taskIndex = demoTasks.findIndex(
      (item) => item.id === assignment.task_id
    );
    if (taskIndex >= 0) demoTasks.splice(taskIndex, 1);
    return true;
  }

  const { data: existing, error: findError } = await supabase
    .from("assignments")
    .select("id, task_id")
    .eq("id", assignmentId)
    .eq("course_id", courseId)
    .eq("user_id", userId)
    .maybeSingle();
  if (findError) throw new Error(findError.message);
  if (!existing) return false;

  const { error } = await supabase
    .from("assignments")
    .delete()
    .eq("id", assignmentId)
    .eq("user_id", userId);
  if (error) throw new Error(error.message);

  if (existing.task_id) {
    const { error: taskError } = await supabase
      .from("tasks")
      .delete()
      .eq("id", existing.task_id)
      .eq("user_id", userId);
    if (taskError) throw new Error(taskError.message);
  }
  return true;
}

export const updateCourseSchema = z.object(courseFields).partial().extend({
  description: z.string().max(2000).nullable().optional(),
  lecturer_contact: z.string().max(200).nullable().optional(),
  credit_units: z.number().int().min(0).max(30).nullable().optional(),
});

async function ensureDefaultSemester(userId: string): Promise<string> {
  const supabase = await createSupabaseServerClient();
  if (!supabase) return "demo-semester";

  const { data: current } = await supabase
    .from("semesters")
    .select("id")
    .eq("user_id", userId)
    .eq("is_current", true)
    .maybeSingle();
  if (current?.id) return current.id as string;

  const year = new Date().getFullYear();
  const { data: session, error: sessionError } = await supabase
    .from("academic_sessions")
    .insert({
      user_id: userId,
      name: `${year}/${year + 1}`,
      is_current: true,
    })
    .select("id")
    .single();
  if (sessionError) throw new Error(sessionError.message);

  const { data: semester, error: semesterError } = await supabase
    .from("semesters")
    .insert({
      user_id: userId,
      session_id: session.id,
      name: "First Semester",
      start_date: `${year}-01-01`,
      end_date: `${year}-12-31`,
      is_current: true,
    })
    .select("id")
    .single();
  if (semesterError) throw new Error(semesterError.message);
  return semester.id as string;
}

export async function createCourse(
  userId: string,
  input: z.infer<typeof createCourseSchema>
): Promise<CourseRecord> {
  const supabase = await createSupabaseServerClient();
  if (!supabase) {
    const course: CourseRecord = {
      id: `course-${Date.now()}`,
      semester_id:
        input.semester_id ??
        demoSemesters.find((semester) => semester.is_current)?.id ??
        null,
      code: input.code,
      title: input.title,
      lecturer_name: input.lecturer_name,
      color_hex: input.color_hex,
      timetable: [],
      assignments: [],
      exams: [],
    };
    demoCourses.unshift(course);
    return course;
  }

  const semesterId = input.semester_id ?? (await ensureDefaultSemester(userId));
  const { data, error } = await supabase
    .from("courses")
    .insert({
      user_id: userId,
      semester_id: semesterId,
      code: input.code,
      title: input.title,
      lecturer_name: input.lecturer_name,
      color_hex: input.color_hex,
    })
    .select("id, semester_id, code, title, lecturer_name, color_hex")
    .single();
  if (error) throw new Error(error.message);
  return {
    ...(data as Omit<CourseRecord, "timetable" | "assignments" | "exams">),
    timetable: [],
    assignments: [],
    exams: [],
  };
}

export async function updateCourse(
  userId: string,
  courseId: string,
  input: z.infer<typeof updateCourseSchema>
): Promise<CourseRecord | null> {
  const supabase = await createSupabaseServerClient();
  if (!supabase) {
    const course = demoCourses.find((item) => item.id === courseId);
    if (!course) return null;
    Object.assign(course, input);
    return course;
  }

  const { data, error } = await supabase
    .from("courses")
    .update(input)
    .eq("id", courseId)
    .eq("user_id", userId)
    .select("id, semester_id, code, title, lecturer_name, color_hex")
    .maybeSingle();
  if (error) throw new Error(error.message);
  if (!data) return null;
  return {
    ...(data as Omit<CourseRecord, "timetable" | "assignments" | "exams">),
    timetable: [],
    assignments: [],
    exams: [],
  };
}

export async function deleteCourse(userId: string, courseId: string): Promise<boolean> {
  const supabase = await createSupabaseServerClient();
  if (!supabase) {
    const index = demoCourses.findIndex((item) => item.id === courseId);
    if (index < 0) return false;
    demoCourses.splice(index, 1);
    return true;
  }

  const { error } = await supabase
    .from("courses")
    .delete()
    .eq("id", courseId)
    .eq("user_id", userId);
  if (error) throw new Error(error.message);
  return true;
}

export async function addClassSession(
  userId: string,
  courseId: string,
  input: z.infer<typeof createClassSessionSchema>
): Promise<CourseRecord["timetable"][number] | null> {
  const supabase = await createSupabaseServerClient();
  if (!supabase) {
    const course = demoCourses.find((item) => item.id === courseId);
    if (!course) return null;
    const session = {
      id: `tt-${Date.now()}`,
      day_of_week: input.day_of_week,
      start_time: input.start_time,
      end_time: input.end_time,
      venue: input.venue ?? "",
      session_type: input.session_type,
    };
    course.timetable.push(session);
    return session;
  }

  const { data, error } = await supabase
    .from("class_sessions")
    .insert({
      user_id: userId,
      course_id: courseId,
      day_of_week: input.day_of_week,
      start_time: input.start_time,
      end_time: input.end_time,
      venue: input.venue ?? null,
      session_type: input.session_type,
    })
    .select("id, day_of_week, start_time, end_time, venue, session_type")
    .single();
  if (error) throw new Error(error.message);
  return data as CourseRecord["timetable"][number];
}

export async function deleteClassSession(
  userId: string,
  courseId: string,
  sessionId: string
): Promise<boolean> {
  const supabase = await createSupabaseServerClient();
  if (!supabase) {
    const course = demoCourses.find((item) => item.id === courseId);
    if (!course) return false;
    const index = course.timetable.findIndex((item) => item.id === sessionId);
    if (index < 0) return false;
    course.timetable.splice(index, 1);
    return true;
  }

  const { error } = await supabase
    .from("class_sessions")
    .delete()
    .eq("id", sessionId)
    .eq("course_id", courseId)
    .eq("user_id", userId);
  if (error) throw new Error(error.message);
  return true;
}

export async function addExam(
  userId: string,
  courseId: string,
  input: z.infer<typeof createExamSchema>
): Promise<NonNullable<CourseRecord["exams"]>[number] | null> {
  const supabase = await createSupabaseServerClient();
  if (!supabase) {
    const course = demoCourses.find((item) => item.id === courseId);
    if (!course) return null;
    const exam = {
      id: `exam-${Date.now()}`,
      title: input.title,
      exam_date: input.exam_date,
      duration_minutes: input.duration_minutes,
      venue: input.venue ?? null,
    };
    course.exams = [...(course.exams ?? []), exam];
    return exam;
  }

  const { data, error } = await supabase
    .from("examinations")
    .insert({
      user_id: userId,
      course_id: courseId,
      title: input.title,
      exam_date: input.exam_date,
      duration_minutes: input.duration_minutes,
      venue: input.venue ?? null,
    })
    .select("id, title, exam_date, duration_minutes, venue")
    .single();
  if (error) throw new Error(error.message);
  return data as NonNullable<CourseRecord["exams"]>[number];
}

export async function deleteExam(
  userId: string,
  courseId: string,
  examId: string
): Promise<boolean> {
  const supabase = await createSupabaseServerClient();
  if (!supabase) {
    const course = demoCourses.find((item) => item.id === courseId);
    if (!course) return false;
    course.exams = (course.exams ?? []).filter((item) => item.id !== examId);
    return true;
  }

  const { error } = await supabase
    .from("examinations")
    .delete()
    .eq("id", examId)
    .eq("course_id", courseId)
    .eq("user_id", userId);
  if (error) throw new Error(error.message);
  return true;
}
