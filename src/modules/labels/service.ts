import { createSupabaseServerClient } from "@/lib/supabase/server";
import { demoLabels, demoTasks, type LabelRecord } from "@/lib/demo-data";
import type { CreateLabelInput, UpdateLabelInput } from "./schema";

const LABEL_SELECT = "id, name, color_hex";

function normaliseName(name: string): string {
  return name.trim().toLowerCase();
}

function duplicateName(name: string, exceptId?: string): boolean {
  return demoLabels.some(
    (label) =>
      label.id !== exceptId && normaliseName(label.name) === normaliseName(name)
  );
}

export async function listLabels(userId: string): Promise<LabelRecord[]> {
  const supabase = await createSupabaseServerClient();
  if (!supabase) {
    return [...demoLabels].sort((a, b) => a.name.localeCompare(b.name));
  }

  const { data, error } = await supabase
    .from("labels")
    .select(LABEL_SELECT)
    .eq("user_id", userId)
    .order("name", { ascending: true });

  if (error) throw new Error(error.message);
  return (data ?? []) as LabelRecord[];
}

export async function createLabel(
  userId: string,
  input: CreateLabelInput
): Promise<LabelRecord> {
  const name = input.name.trim();
  const supabase = await createSupabaseServerClient();
  if (!supabase) {
    if (duplicateName(name)) {
      throw new Error("A label with that name already exists.");
    }
    const created: LabelRecord = {
      id: `label-${Date.now()}`,
      name,
      color_hex: input.color_hex,
    };
    demoLabels.push(created);
    return created;
  }

  const { data, error } = await supabase
    .from("labels")
    .insert({ user_id: userId, name, color_hex: input.color_hex })
    .select(LABEL_SELECT)
    .single();

  if (error) {
    if (error.code === "23505") {
      throw new Error("A label with that name already exists.");
    }
    throw new Error(error.message);
  }
  return data as LabelRecord;
}

export async function updateLabel(
  userId: string,
  labelId: string,
  input: UpdateLabelInput
): Promise<LabelRecord | null> {
  const name = input.name?.trim();
  const supabase = await createSupabaseServerClient();
  if (!supabase) {
    const idx = demoLabels.findIndex((label) => label.id === labelId);
    if (idx === -1) return null;
    if (name && duplicateName(name, labelId)) {
      throw new Error("A label with that name already exists.");
    }
    demoLabels[idx] = {
      ...demoLabels[idx],
      ...(name !== undefined ? { name } : {}),
      ...(input.color_hex !== undefined ? { color_hex: input.color_hex } : {}),
    };
    // Keep the denormalised demo labels on tasks in sync with the rename.
    if (name !== undefined || input.color_hex !== undefined) {
      for (const task of demoTasks) {
        task.labels = task.labels.map((label) =>
          label.id === labelId ? { ...demoLabels[idx] } : label
        );
      }
    }
    return demoLabels[idx];
  }

  const { data, error } = await supabase
    .from("labels")
    .update({
      ...(name !== undefined ? { name } : {}),
      ...(input.color_hex !== undefined ? { color_hex: input.color_hex } : {}),
    })
    .eq("id", labelId)
    .eq("user_id", userId)
    .select(LABEL_SELECT)
    .maybeSingle();

  if (error) {
    if (error.code === "23505") {
      throw new Error("A label with that name already exists.");
    }
    throw new Error(error.message);
  }
  return (data as LabelRecord | null) ?? null;
}

export async function deleteLabel(userId: string, labelId: string): Promise<boolean> {
  const supabase = await createSupabaseServerClient();
  if (!supabase) {
    const idx = demoLabels.findIndex((label) => label.id === labelId);
    if (idx === -1) return false;
    demoLabels.splice(idx, 1);
    for (const task of demoTasks) {
      task.labels = task.labels.filter((label) => label.id !== labelId);
    }
    return true;
  }

  const { data, error } = await supabase
    .from("labels")
    .delete()
    .eq("id", labelId)
    .eq("user_id", userId)
    .select("id")
    .maybeSingle();

  if (error) throw new Error(error.message);
  return Boolean(data);
}
