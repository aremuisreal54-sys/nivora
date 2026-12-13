// In-memory demo store used automatically when Supabase env vars are not yet configured.
// This lets developers explore and test the full UI & API contracts immediately after cloning.

import type { DailyActivityRecord } from "@/modules/activity/types";
import type { StudyDocumentRecord } from "@/modules/study/types";

export type TaskStatus = "inbox" | "upcoming" | "in_progress" | "completed" | "cancelled";
export type TaskPriority = "low" | "medium" | "high" | "urgent";
export type EventCategory =
  | "academic"
  | "personal"
  | "professional"
  | "meetings"
  | "projects"
  | "health_fitness"
  | "spiritual";

export interface LifeSpaceRecord {
  id: string;
  name: string;
  slug: string;
  color_hex: string;
  icon: string;
}

export interface LabelRecord {
  id: string;
  name: string;
  color_hex: string;
}

export interface TaskRecord {
  id: string;
  space_id: string | null;
  project_id: string | null;
  title: string;
  description: string | null;
  status: TaskStatus;
  priority: TaskPriority;
  due_at: string | null;
  estimated_minutes: number | null;
  recurrence_rule: string | null;
  recurrence_parent_id?: string | null;
  completed_at?: string | null;
  subtasks: { id: string; title: string; is_completed: boolean }[];
  labels: LabelRecord[];
  course_code?: string;
}

export interface EventRecord {
  id: string;
  space_id: string | null;
  task_id: string | null;
  title: string;
  description?: string | null;
  category: EventCategory;
  start_at: string;
  end_at: string;
  is_all_day?: boolean;
  timezone?: string | null;
  location: string | null;
  recurrence_rule?: string | null;
  source_type: "manual" | "time_block" | "gcal_external" | "class_session";
  is_busy: boolean;
}

export interface AcademicSessionRecord {
  id: string;
  name: string;
  is_current: boolean;
}

export interface SemesterRecord {
  id: string;
  session_id: string;
  name: string;
  start_date: string;
  end_date: string;
  is_current: boolean;
}

export interface CourseRecord {
  id: string;
  semester_id: string | null;
  code: string;
  title: string;
  lecturer_name: string;
  color_hex: string;
  timetable: {
    id: string;
    day_of_week: number;
    start_time: string;
    end_time: string;
    venue: string;
    session_type: "lecture" | "lab" | "tutorial";
  }[];
  assignments: {
    id: string;
    task_id: string;
    title: string;
    due_at: string;
    status: TaskStatus;
    weight_percent: number;
  }[];
  exams?: {
    id: string;
    title: string;
    exam_date: string;
    duration_minutes: number;
    venue: string | null;
  }[];
}

export interface ProjectRecord {
  id: string;
  space_id: string | null;
  title: string;
  description: string;
  status: "active" | "on_hold" | "completed" | "archived";
  due_date: string | null;
  color_hex: string;
  milestones: { id: string; title: string; is_completed: boolean; due_date: string | null }[];
}

export interface NoteLinkRecord {
  target_type: "task" | "course" | "project" | "event";
  target_id: string;
}

export interface NoteRecord {
  id: string;
  title: string;
  content_markdown: string;
  note_type: "quick" | "lecture" | "meeting" | "idea" | "project";
  linked_label: string | null;
  links: NoteLinkRecord[];
  updated_at: string;
}

export interface AttachmentRecord {
  id: string;
  user_id: string;
  target_type: "note" | "project" | "task" | "course";
  target_id: string;
  file_name: string;
  mime_type: string | null;
  size_bytes: number | null;
  storage_path: string | null;
  /** Present only for in-memory demo uploads so downloads still work. */
  data_url: string | null;
  created_at: string;
}

export interface AIProposalRecord {
  id: string;
  proposal_type: "daily_plan" | "reschedule" | "project_breakdown" | "bulk_mutation";
  summary: string;
  status: "pending" | "approved" | "rejected";
  operations: {
    op: string;
    title: string;
    detail: string;
    start_at?: string;
    end_at?: string;
    task_id?: string | null;
  }[];
  created_at: string;
}

export interface AIActionRecord {
  id: string;
  action_type: string;
  target_table: string;
  target_id: string;
  summary: string;
  permission_level: "read" | "recommend" | "execute";
  is_reverted: boolean;
  created_at: string;
}

export interface ProfileRecord {
  id: string;
  full_name: string | null;
  avatar_url: string | null;
  timezone: string;
  email: string | null;
  onboarding_completed: boolean;
  role: "student" | "teacher";
}

export interface UserPreferencesRecord {
  user_id: string;
  theme: "dark" | "light";
  week_starts_on: number;
  work_day_start: string;
  work_day_end: string;
  default_reminder_minutes: number;
  nova_mode: "assistant" | "manual";
  nova_auto_create_simple_tasks: boolean;
  nova_auto_reschedule: boolean;
  quiet_hours_start: string | null;
  quiet_hours_end: string | null;
  timezone: string;
  height_cm: number | null;
  weight_kg: number | null;
  daily_step_goal: number;
}

export interface ReminderRecord {
  id: string;
  user_id: string;
  target_type: "task" | "event" | "assignment" | "exam";
  target_id: string;
  remind_at: string;
  channel: "in_app" | "web_push" | "email";
  status: "pending" | "queued" | "sent" | "dismissed" | "failed";
  idempotency_key: string;
  sent_at: string | null;
  created_at: string;
}

export interface PushSubscriptionRecord {
  id: string;
  user_id: string;
  endpoint: string;
  p256dh: string;
  auth_secret: string;
  user_agent: string | null;
}

function isoAtTodayHour(hour: number, minute = 0, dayOffset = 0): string {
  const d = new Date();
  d.setDate(d.getDate() + dayOffset);
  d.setHours(hour, minute, 0, 0);
  return d.toISOString();
}

const demoSpacesSeed: LifeSpaceRecord[] = [
  { id: "space-academic", name: "Academic", slug: "academic", color_hex: "#68BC98", icon: "graduation-cap" },
  { id: "space-personal", name: "Personal", slug: "personal", color_hex: "#7B7FDA", icon: "user" },
  { id: "space-career", name: "Career", slug: "career", color_hex: "#F9AD6D", icon: "briefcase" },
  { id: "space-health", name: "Health & Spiritual", slug: "health-spiritual", color_hex: "#EA7052", icon: "heart" },
];

const demoLabelsSeed: LabelRecord[] = [
  { id: "label-exam", name: "exam", color_hex: "#EA7052" },
  { id: "label-deep-work", name: "deep-work", color_hex: "#7B7FDA" },
  { id: "label-today", name: "today", color_hex: "#68BC98" },
];

const demoTasksSeed: TaskRecord[] = [
  {
    id: "task-1",
    space_id: "space-academic",
    project_id: null,
    title: "Complete BME 303 Biomechanics Assignment",
    description: "Analyze joint torque model and submit PDF on portal.",
    status: "in_progress",
    priority: "urgent",
    due_at: isoAtTodayHour(17, 0, 0),
    estimated_minutes: 90,
    recurrence_rule: null,
    course_code: "BME 303",
    subtasks: [
      { id: "sub-1", title: "Derive free-body equations", is_completed: true },
      { id: "sub-2", title: "Plot moment curve in Python", is_completed: false },
      { id: "sub-3", title: "Export final report", is_completed: false },
    ],
    labels: [
      { id: "label-exam", name: "exam", color_hex: "#EA7052" },
      { id: "label-today", name: "today", color_hex: "#68BC98" },
    ],
  },
  {
    id: "task-2",
    space_id: "space-career",
    project_id: "proj-1",
    title: "Prepare Saturday Physics & Math Tutoring Slides",
    description: "Focus on kinematics problems and practice quiz.",
    status: "upcoming",
    priority: "high",
    due_at: isoAtTodayHour(19, 30, 0),
    estimated_minutes: 60,
    recurrence_rule: "FREQ=WEEKLY;BYDAY=FR",
    subtasks: [
      { id: "sub-4", title: "Select 5 worked examples", is_completed: true },
      { id: "sub-5", title: "Add answer key", is_completed: false },
    ],
    labels: [{ id: "label-deep-work", name: "deep-work", color_hex: "#7B7FDA" }],
  },
  {
    id: "task-3",
    space_id: "space-personal",
    project_id: "proj-1",
    title: "Design NIVORA database RLS policy tests",
    description: "Verify tenant isolation across tasks, events, and notes.",
    status: "upcoming",
    priority: "high",
    due_at: isoAtTodayHour(15, 0, 1),
    estimated_minutes: 75,
    recurrence_rule: null,
    subtasks: [],
    labels: [],
  },
  {
    id: "task-4",
    space_id: "space-health",
    project_id: null,
    title: "Evening 30-min run & hydration check",
    description: null,
    status: "completed",
    priority: "medium",
    due_at: isoAtTodayHour(7, 30, 0),
    estimated_minutes: 30,
    recurrence_rule: "FREQ=DAILY",
    subtasks: [],
    labels: [],
  },
  {
    id: "task-5",
    space_id: "space-academic",
    project_id: null,
    title: "Review BME 301 Signal Processing Lab Manual",
    description: "Read FFT filtering section before tomorrow's lab.",
    status: "inbox",
    priority: "medium",
    due_at: isoAtTodayHour(21, 0, -1), // Overdue sample
    estimated_minutes: 45,
    recurrence_rule: null,
    course_code: "BME 301",
    subtasks: [],
    labels: [],
  },
];

const demoEventsSeed: EventRecord[] = [
  {
    id: "evt-1",
    space_id: "space-academic",
    task_id: null,
    title: "BME 303 — Biomechanics Lecture",
    category: "academic",
    start_at: isoAtTodayHour(9, 0, 0),
    end_at: isoAtTodayHour(11, 0, 0),
    location: "Engineering LT-2",
    source_type: "class_session",
    is_busy: true,
  },
  {
    id: "evt-2",
    space_id: "space-academic",
    task_id: "task-1",
    title: "Time Block: BME 303 Assignment",
    category: "academic",
    start_at: isoAtTodayHour(13, 0, 0),
    end_at: isoAtTodayHour(14, 30, 0),
    location: "Main Library Quiet Zone",
    source_type: "time_block",
    is_busy: true,
  },
  {
    id: "evt-3",
    space_id: "space-career",
    task_id: null,
    title: "Student Leadership Sync",
    category: "meetings",
    start_at: isoAtTodayHour(16, 0, 0),
    end_at: isoAtTodayHour(17, 0, 0),
    location: "Student Union Room 4",
    source_type: "manual",
    is_busy: true,
  },
  {
    id: "evt-4",
    space_id: "space-personal",
    task_id: null,
    title: "Deep Work: NIVORA Architecture",
    category: "projects",
    start_at: isoAtTodayHour(10, 0, 1),
    end_at: isoAtTodayHour(12, 0, 1),
    location: "Desk",
    source_type: "manual",
    is_busy: true,
  },
];

const demoAcademicSessionsSeed: AcademicSessionRecord[] = [
  { id: "session-1", name: "2026/2027", is_current: true },
];

const demoSemestersSeed: SemesterRecord[] = [
  {
    id: "semester-1",
    session_id: "session-1",
    name: "First Semester",
    start_date: "2026-09-01",
    end_date: "2027-01-31",
    is_current: true,
  },
  {
    id: "semester-2",
    session_id: "session-1",
    name: "Second Semester",
    start_date: "2027-02-01",
    end_date: "2027-06-30",
    is_current: false,
  },
];

const demoCoursesSeed: CourseRecord[] = [
  {
    id: "course-1",
    semester_id: "semester-1",
    code: "BME 303",
    title: "Biomechanics & Rehabilitation Engineering",
    lecturer_name: "Dr. A. Okafor",
    color_hex: "#68BC98",
    timetable: [
      { id: "tt-1", day_of_week: 1, start_time: "09:00", end_time: "11:00", venue: "Engineering LT-2", session_type: "lecture" },
      { id: "tt-2", day_of_week: 3, start_time: "14:00", end_time: "16:00", venue: "BioMech Lab 1", session_type: "lab" },
    ],
    assignments: [
      {
        id: "assign-1",
        task_id: "task-1",
        title: "Complete BME 303 Biomechanics Assignment",
        due_at: isoAtTodayHour(17, 0, 0),
        status: "in_progress",
        weight_percent: 15,
      },
    ],
  },
  {
    id: "course-2",
    semester_id: "semester-1",
    code: "BME 301",
    title: "Biomedical Signal Processing",
    lecturer_name: "Prof. K. Mensah",
    color_hex: "#7B7FDA",
    timetable: [
      { id: "tt-3", day_of_week: 2, start_time: "10:00", end_time: "12:00", venue: "Science Block 3B", session_type: "lecture" },
    ],
    assignments: [
      {
        id: "assign-2",
        task_id: "task-5",
        title: "Review BME 301 Signal Processing Lab Manual",
        due_at: isoAtTodayHour(21, 0, -1),
        status: "inbox",
        weight_percent: 10,
      },
    ],
  },
];

const demoProjectsSeed: ProjectRecord[] = [
  {
    id: "proj-1",
    space_id: "space-career",
    title: "NIVORA Personal OS — MVP Build",
    description: "Ship Release 1 with unified calendar, academic workspaces, and NOVA assistant.",
    status: "active",
    due_date: isoAtTodayHour(12, 0, 21).slice(0, 10),
    color_hex: "#988AA3",
    milestones: [
      { id: "ms-1", title: "Database schema & RLS policies", is_completed: true, due_date: isoAtTodayHour(12, 0, 3).slice(0, 10) },
      { id: "ms-2", title: "Unified Calendar + Conflict Engine", is_completed: false, due_date: isoAtTodayHour(12, 0, 10).slice(0, 10) },
      { id: "ms-3", title: "NOVA Tool Calling & Undo Log", is_completed: false, due_date: isoAtTodayHour(12, 0, 18).slice(0, 10) },
    ],
  },
];

const demoNotesSeed: NoteRecord[] = [
  {
    id: "note-1",
    title: "BME 303 — Joint Reaction Force Notes",
    content_markdown: "## Key Equations\n- Static equilibrium: $\\sum F = 0$, $\\sum M = 0$\n- Patellofemoral load scales sharply past 60° knee flexion.",
    note_type: "lecture",
    linked_label: "BME 303",
    links: [{ target_type: "course", target_id: "course-1" }],
    updated_at: isoAtTodayHour(11, 15, 0),
  },
  {
    id: "note-2",
    title: "NOVA Scheduling Guardrails",
    content_markdown: "Always run deterministic sweep-line overlap detection before presenting a proposed daily plan.",
    note_type: "project",
    linked_label: "NIVORA MVP",
    links: [{ target_type: "project", target_id: "proj-1" }],
    updated_at: isoAtTodayHour(8, 30, 0),
  },
];

const studyTextOne = `[Page 1]
Muscle mechanics is the study of how forces produced by muscles create movement at joints. A muscle-tendon unit transmits force from the muscle belly through the tendon to the bone. The origin is the attachment that remains relatively fixed during contraction, while the insertion is the attachment that moves.

[Page 2]
An agonist is the muscle primarily responsible for producing a movement. An antagonist is the muscle that opposes the agonist and helps control the movement. A synergist is a muscle that assists the agonist by stabilising a joint or contributing to the same movement. Co-contraction means simultaneous activation of agonist and antagonist muscles to increase joint stability.

[Page 3]
Muscle force depends on the physiological cross-sectional area and the number of active motor units. The length-tension relationship states that muscles produce the greatest active force at an intermediate sarcomere length. The force-velocity relationship states that concentric force decreases as shortening velocity increases.

[Page 4]
A moment arm is the perpendicular distance from the joint centre to the line of action of a force. Joint torque is calculated as force multiplied by the moment arm, so a larger moment arm increases torque for the same muscle force. The patellofemoral joint reaction force increases sharply beyond sixty degrees of knee flexion during a squat.`;

const studyTextTwo = `[Page 1]
Thermodynamics is the branch of physics that describes energy, heat, and work. The first law of thermodynamics states that energy cannot be created or destroyed, only transferred or converted. Internal energy is the total kinetic and potential energy of the particles in a system.

[Page 2]
The second law of thermodynamics states that the entropy of an isolated system never decreases. Entropy is a measure of the number of microscopic arrangements available to a system. A reversible process is an idealised process that can be reversed without leaving a net change in the surroundings.

[Page 3]
Heat is energy transferred because of a temperature difference. Work is energy transferred when a force moves an object through a distance. The efficiency of a heat engine is the useful work output divided by the heat input, and no real engine can reach one hundred percent efficiency.`;

const demoStudyDocumentsSeed: StudyDocumentRecord[] = [
  {
    id: "study-doc-1",
    user_id: "demo-user",
    title: "BME 303 — Muscle Mechanics Lecture Notes",
    file_name: "bme-303-muscle-mechanics.pdf",
    mime_type: "application/pdf",
    size_bytes: 184_320,
    page_count: 4,
    text_length: studyTextOne.length,
    storage_path: null,
    extracted_text: studyTextOne,
    status: "ready",
    error_message: null,
    created_at: isoAtTodayHour(9, 20, -2),
    updated_at: isoAtTodayHour(9, 20, -2),
  },
  {
    id: "study-doc-2",
    user_id: "demo-user",
    title: "PHY 201 — Thermodynamics Quick Notes",
    file_name: "phy-201-thermodynamics.pdf",
    mime_type: "application/pdf",
    size_bytes: 96_512,
    page_count: 3,
    text_length: studyTextTwo.length,
    storage_path: null,
    extracted_text: studyTextTwo,
    status: "ready",
    error_message: null,
    created_at: isoAtTodayHour(14, 5, -1),
    updated_at: isoAtTodayHour(14, 5, -1),
  },
];

const demoProposalsSeed: AIProposalRecord[] = [
  {
    id: "prop-1",
    proposal_type: "reschedule",
    summary: "Move 1 overdue task (BME 301 Lab Manual) and schedule tutoring prep into open gaps today.",
    status: "pending",
    operations: [
      {
        op: "time_block",
        title: "Review BME 301 Signal Processing Lab Manual",
        detail: "45 min open slot after Leadership Sync",
        start_at: isoAtTodayHour(17, 15, 0),
        end_at: isoAtTodayHour(18, 0, 0),
      },
      {
        op: "time_block",
        title: "Prepare Saturday Physics & Math Tutoring Slides",
        detail: "60 min evening focus slot",
        start_at: isoAtTodayHour(18, 15, 0),
        end_at: isoAtTodayHour(19, 15, 0),
      },
    ],
    created_at: isoAtTodayHour(8, 0, 0),
  },
];

const demoActionsSeed: AIActionRecord[] = [
  {
    id: "act-1",
    action_type: "create_event",
    target_table: "events",
    target_id: "evt-2",
    summary: "Time-blocked 'BME 303 Assignment' from 1:00 PM – 2:30 PM",
    permission_level: "execute",
    is_reverted: false,
    created_at: isoAtTodayHour(8, 5, 0),
  },
];

const demoProfileSeed: ProfileRecord = {
  id: "demo-user",
  full_name: "Alex Morgan",
  avatar_url: null,
  timezone: "UTC",
  email: "demo@nivora.app",
  onboarding_completed: true,
  role: "student",
};

const demoPreferencesSeed: UserPreferencesRecord = {
  user_id: "demo-user",
  theme: "dark",
  week_starts_on: 1,
  work_day_start: "08:00:00",
  work_day_end: "21:00:00",
  default_reminder_minutes: 15,
  nova_mode: "assistant",
  nova_auto_create_simple_tasks: true,
  nova_auto_reschedule: false,
  quiet_hours_start: "22:00:00",
  quiet_hours_end: "07:00:00",
  timezone: "UTC",
  height_cm: 175,
  weight_kg: 72,
  daily_step_goal: 8000,
};

function minutesFromNow(minutes: number): string {
  return new Date(Date.now() + minutes * 60000).toISOString();
}

const demoRemindersSeed: ReminderRecord[] = [
  {
    id: "rem-demo-1",
    user_id: "demo-user",
    target_type: "task",
    target_id: "task-1",
    remind_at: minutesFromNow(-4),
    channel: "in_app",
    status: "pending",
    idempotency_key: "task:task-1:in_app:15",
    sent_at: null,
    created_at: minutesFromNow(-60),
  },
  {
    id: "rem-demo-2",
    user_id: "demo-user",
    target_type: "task",
    target_id: "task-2",
    remind_at: minutesFromNow(45),
    channel: "in_app",
    status: "pending",
    idempotency_key: "task:task-2:in_app:15",
    sent_at: null,
    created_at: minutesFromNow(-30),
  },
  {
    id: "rem-demo-3",
    user_id: "demo-user",
    target_type: "event",
    target_id: "evt-3",
    remind_at: minutesFromNow(20),
    channel: "in_app",
    status: "pending",
    idempotency_key: "event:evt-3:in_app:15",
    sent_at: null,
    created_at: minutesFromNow(-20),
  },
];
const demoPushSubscriptionsSeed: PushSubscriptionRecord[] = [];
const demoAttachmentsSeed: AttachmentRecord[] = [];
const demoDailyActivitiesSeed: DailyActivityRecord[] = [];

/**
 * Next.js can evaluate this module once per route bundle. Keeping the mutable
 * demo data on `globalThis` means every route (for example POST /spaces and
 * PATCH /spaces/[id]) reads and writes the same in-memory store, so demo CRUD
 * behaves like the real database instead of losing records between handlers.
 */
interface DemoStore {
  spaces: LifeSpaceRecord[];
  tasks: TaskRecord[];
  labels: LabelRecord[];
  events: EventRecord[];
  academicSessions: AcademicSessionRecord[];
  semesters: SemesterRecord[];
  courses: CourseRecord[];
  projects: ProjectRecord[];
  notes: NoteRecord[];
  studyDocuments: StudyDocumentRecord[];
  proposals: AIProposalRecord[];
  actions: AIActionRecord[];
  profile: ProfileRecord;
  preferences: UserPreferencesRecord;
  reminders: ReminderRecord[];
  pushSubscriptions: PushSubscriptionRecord[];
  attachments: AttachmentRecord[];
  dailyActivities: DailyActivityRecord[];
}

type DemoStoreGlobal = typeof globalThis & {
  __nivoraDemoStore?: DemoStore;
};

const demoGlobal = globalThis as DemoStoreGlobal;

const demoStore: DemoStore =
  demoGlobal.__nivoraDemoStore ?? {
    spaces: demoSpacesSeed,
    tasks: demoTasksSeed,
    labels: demoLabelsSeed,
    events: demoEventsSeed,
    academicSessions: demoAcademicSessionsSeed,
    semesters: demoSemestersSeed,
    courses: demoCoursesSeed,
    projects: demoProjectsSeed,
    notes: demoNotesSeed,
    studyDocuments: demoStudyDocumentsSeed,
    proposals: demoProposalsSeed,
    actions: demoActionsSeed,
    profile: demoProfileSeed,
    preferences: demoPreferencesSeed,
    reminders: demoRemindersSeed,
    pushSubscriptions: demoPushSubscriptionsSeed,
    attachments: demoAttachmentsSeed,
    dailyActivities: demoDailyActivitiesSeed,
  };

demoGlobal.__nivoraDemoStore = demoStore;

export const demoSpaces = demoStore.spaces;
export const demoTasks = demoStore.tasks;
export const demoLabels = demoStore.labels;
export const demoEvents = demoStore.events;
export const demoAcademicSessions = demoStore.academicSessions;
export const demoSemesters = demoStore.semesters;
export const demoCourses = demoStore.courses;
export const demoProjects = demoStore.projects;
export const demoNotes = demoStore.notes;
export const demoStudyDocuments = demoStore.studyDocuments;
export const demoProposals = demoStore.proposals;
export const demoActions = demoStore.actions;
export const demoProfile = demoStore.profile;
export const demoPreferences = demoStore.preferences;
export const demoReminders = demoStore.reminders;
export const demoPushSubscriptions = demoStore.pushSubscriptions;
export const demoAttachments = demoStore.attachments;
export const demoDailyActivities = demoStore.dailyActivities;
