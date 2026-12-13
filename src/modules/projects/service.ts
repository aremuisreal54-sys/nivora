import { z } from "zod";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { demoProjects, type ProjectRecord } from "@/lib/demo-data";

const projectFields = {
  title: z.string().trim().min(2).max(200),
  description: z.string().max(2000),
  space_id: z.string().nullable().optional(),
  due_date: z.string().nullable().optional(),
  color_hex: z.string(),
};

export const createProjectSchema = z.object({
  ...projectFields,
  description: projectFields.description.default(""),
  color_hex: projectFields.color_hex.default("#988AA3"),
});

export const updateProjectSchema = z.object(projectFields).partial().extend({
  status: z.enum(["active", "on_hold", "completed", "archived"]).optional(),
});

export const createMilestoneSchema = z.object({
  title: z.string().trim().min(1).max(200),
  due_date: z.string().nullable().optional(),
});

export const updateMilestoneSchema = z.object({
  title: z.string().trim().min(1).max(200).optional(),
  due_date: z.string().nullable().optional(),
  is_completed: z.boolean().optional(),
});

export type MilestoneRecord = ProjectRecord["milestones"][number];

export async function listProjects(userId: string): Promise<ProjectRecord[]> {
  const supabase = await createSupabaseServerClient();
  if (!supabase) return demoProjects;

  const { data, error } = await supabase
    .from("projects")
    .select("id, space_id, title, description, status, due_date, color_hex, milestones(id, title, is_completed, due_date)")
    .eq("user_id", userId)
    .neq("status", "archived");

  if (error) throw new Error(error.message);
  return (data ?? []) as ProjectRecord[];
}

export async function createProject(
  userId: string,
  input: z.infer<typeof createProjectSchema>
): Promise<ProjectRecord> {
  const supabase = await createSupabaseServerClient();
  if (!supabase) {
    const proj: ProjectRecord = {
      id: `proj-${Date.now()}`,
      space_id: input.space_id ?? "space-personal",
      title: input.title,
      description: input.description,
      status: "active",
      due_date: input.due_date ?? null,
      color_hex: input.color_hex,
      milestones: [],
    };
    demoProjects.unshift(proj);
    return proj;
  }

  const { data, error } = await supabase
    .from("projects")
    .insert({ user_id: userId, ...input })
    .select()
    .single();
  if (error) throw new Error(error.message);
  return { ...(data as Omit<ProjectRecord, "milestones">), milestones: [] };
}

const PROJECT_SELECT =
  "id, space_id, title, description, status, due_date, color_hex, milestones(id, title, is_completed, due_date)";

export async function updateProject(
  userId: string,
  projectId: string,
  input: z.infer<typeof updateProjectSchema>
): Promise<ProjectRecord | null> {
  const supabase = await createSupabaseServerClient();
  if (!supabase) {
    const project = demoProjects.find((item) => item.id === projectId);
    if (!project) return null;
    Object.assign(project, input);
    return project;
  }

  const { data, error } = await supabase
    .from("projects")
    .update(input)
    .eq("id", projectId)
    .eq("user_id", userId)
    .select(PROJECT_SELECT)
    .maybeSingle();
  if (error) throw new Error(error.message);
  return (data as ProjectRecord | null) ?? null;
}

export async function archiveProject(
  userId: string,
  projectId: string
): Promise<boolean> {
  const supabase = await createSupabaseServerClient();
  if (!supabase) {
    const index = demoProjects.findIndex((item) => item.id === projectId);
    if (index < 0) return false;
    demoProjects.splice(index, 1);
    return true;
  }

  const { error } = await supabase
    .from("projects")
    .update({ status: "archived" })
    .eq("id", projectId)
    .eq("user_id", userId);
  if (error) throw new Error(error.message);
  return true;
}

export async function addMilestone(
  userId: string,
  projectId: string,
  input: z.infer<typeof createMilestoneSchema>
): Promise<MilestoneRecord | null> {
  const supabase = await createSupabaseServerClient();
  if (!supabase) {
    const project = demoProjects.find((item) => item.id === projectId);
    if (!project) return null;
    const milestone: MilestoneRecord = {
      id: `ms-${Date.now()}-${project.milestones.length}`,
      title: input.title,
      due_date: input.due_date ?? null,
      is_completed: false,
    };
    project.milestones.push(milestone);
    return milestone;
  }

  const { data, error } = await supabase
    .from("milestones")
    .insert({
      user_id: userId,
      project_id: projectId,
      title: input.title,
      due_date: input.due_date ?? null,
    })
    .select("id, title, is_completed, due_date")
    .single();
  if (error) throw new Error(error.message);
  return data as MilestoneRecord;
}

export async function updateMilestone(
  userId: string,
  projectId: string,
  milestoneId: string,
  input: z.infer<typeof updateMilestoneSchema>
): Promise<MilestoneRecord | null> {
  const supabase = await createSupabaseServerClient();
  if (!supabase) {
    const project = demoProjects.find((item) => item.id === projectId);
    const milestone = project?.milestones.find((item) => item.id === milestoneId);
    if (!milestone) return null;
    Object.assign(milestone, input);
    return milestone;
  }

  const { data, error } = await supabase
    .from("milestones")
    .update(input)
    .eq("id", milestoneId)
    .eq("project_id", projectId)
    .eq("user_id", userId)
    .select("id, title, is_completed, due_date")
    .maybeSingle();
  if (error) throw new Error(error.message);
  return (data as MilestoneRecord | null) ?? null;
}

export async function deleteMilestone(
  userId: string,
  projectId: string,
  milestoneId: string
): Promise<boolean> {
  const supabase = await createSupabaseServerClient();
  if (!supabase) {
    const project = demoProjects.find((item) => item.id === projectId);
    if (!project) return false;
    const index = project.milestones.findIndex((item) => item.id === milestoneId);
    if (index < 0) return false;
    project.milestones.splice(index, 1);
    return true;
  }

  const { error } = await supabase
    .from("milestones")
    .delete()
    .eq("id", milestoneId)
    .eq("project_id", projectId)
    .eq("user_id", userId);
  if (error) throw new Error(error.message);
  return true;
}
