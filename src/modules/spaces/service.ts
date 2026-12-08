import { createSupabaseServerClient } from "@/lib/supabase/server";
import { demoProjects, demoSpaces, demoTasks, type LifeSpaceRecord } from "@/lib/demo-data";
import {
  SpaceNameConflictError,
  slugifySpaceName,
  uniqueSpaceSlug,
  type CreateSpaceInput,
  type UpdateSpaceInput,
} from "./schema";

export {
  SPACE_ICONS,
  SpaceNameConflictError,
  createSpaceSchema,
  slugifySpaceName,
  uniqueSpaceSlug,
  updateSpaceSchema,
} from "./schema";
export type { CreateSpaceInput, UpdateSpaceInput, SpaceIcon } from "./schema";

const SPACE_SELECT = "id, name, slug, color_hex, icon";

function assertUniqueName(
  name: string,
  spaces: { id?: string; name: string }[],
  ignoreId?: string
): void {
  const normalized = name.trim().toLowerCase();
  const duplicate = spaces.some(
    (space) =>
      space.id !== ignoreId && space.name.trim().toLowerCase() === normalized
  );
  if (duplicate) {
    throw new SpaceNameConflictError();
  }
}

export async function listLifeSpaces(userId: string): Promise<LifeSpaceRecord[]> {
  const supabase = await createSupabaseServerClient();
  if (!supabase) return demoSpaces;

  const { data, error } = await supabase
    .from("life_spaces")
    .select(SPACE_SELECT)
    .eq("user_id", userId)
    .order("sort_order", { ascending: true });

  if (error) throw new Error(error.message);
  return (data ?? []) as LifeSpaceRecord[];
}

export async function createLifeSpace(
  userId: string,
  input: CreateSpaceInput
): Promise<LifeSpaceRecord> {
  const supabase = await createSupabaseServerClient();

  if (!supabase) {
    assertUniqueName(input.name, demoSpaces);
    const slug = uniqueSpaceSlug(
      slugifySpaceName(input.name),
      demoSpaces.map((space) => space.slug)
    );
    const space: LifeSpaceRecord = {
      id: `space-${Date.now()}`,
      name: input.name,
      slug,
      color_hex: input.color_hex,
      icon: input.icon,
    };
    demoSpaces.push(space);
    return space;
  }

  const { data: existing, error: existingError } = await supabase
    .from("life_spaces")
    .select("id, name, slug")
    .eq("user_id", userId);
  if (existingError) throw new Error(existingError.message);

  const rows = (existing ?? []) as { id: string; name: string; slug: string }[];
  assertUniqueName(input.name, rows);
  const slug = uniqueSpaceSlug(
    slugifySpaceName(input.name),
    rows.map((space) => space.slug)
  );

  const { data, error } = await supabase
    .from("life_spaces")
    .insert({
      user_id: userId,
      name: input.name,
      slug,
      color_hex: input.color_hex,
      icon: input.icon,
      sort_order: rows.length + 1,
    })
    .select(SPACE_SELECT)
    .single();

  if (error) throw new Error(error.message);
  return data as LifeSpaceRecord;
}

export async function updateLifeSpace(
  userId: string,
  spaceId: string,
  input: UpdateSpaceInput
): Promise<LifeSpaceRecord | null> {
  const supabase = await createSupabaseServerClient();

  if (!supabase) {
    const space = demoSpaces.find((item) => item.id === spaceId);
    if (!space) return null;
    if (input.name) assertUniqueName(input.name, demoSpaces, spaceId);
    Object.assign(space, input);
    return space;
  }

  if (input.name) {
    const { data: existing, error: existingError } = await supabase
      .from("life_spaces")
      .select("id, name")
      .eq("user_id", userId);
    if (existingError) throw new Error(existingError.message);
    assertUniqueName(
      input.name,
      (existing ?? []) as { id: string; name: string }[],
      spaceId
    );
  }

  const { data, error } = await supabase
    .from("life_spaces")
    .update(input)
    .eq("id", spaceId)
    .eq("user_id", userId)
    .select(SPACE_SELECT)
    .maybeSingle();

  if (error) throw new Error(error.message);
  return (data as LifeSpaceRecord | null) ?? null;
}

export async function deleteLifeSpace(
  userId: string,
  spaceId: string
): Promise<boolean> {
  const supabase = await createSupabaseServerClient();

  if (!supabase) {
    const index = demoSpaces.findIndex((space) => space.id === spaceId);
    if (index === -1) return false;
    demoSpaces.splice(index, 1);
    // Mirror the database's ON DELETE SET NULL behaviour so demo data stays coherent.
    for (const task of demoTasks) {
      if (task.space_id === spaceId) task.space_id = null;
    }
    for (const project of demoProjects) {
      if (project.space_id === spaceId) project.space_id = null;
    }
    return true;
  }

  const { error, count } = await supabase
    .from("life_spaces")
    .delete({ count: "exact" })
    .eq("id", spaceId)
    .eq("user_id", userId);

  if (error) throw new Error(error.message);
  return (count ?? 0) > 0;
}
