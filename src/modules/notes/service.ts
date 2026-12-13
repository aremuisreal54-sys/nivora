import { z } from "zod";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import {
  demoNotes,
  type NoteLinkRecord,
  type NoteRecord,
} from "@/lib/demo-data";

export const noteLinkSchema = z.object({
  target_type: z.enum(["task", "course", "project", "event"]),
  target_id: z.string().trim().min(1),
});

const noteFields = {
  title: z.string().trim().min(1).max(200),
  content_markdown: z.string(),
  note_type: z.enum(["quick", "lecture", "meeting", "idea", "project"]),
  links: z.array(noteLinkSchema),
};

export const createNoteSchema = z.object({
  ...noteFields,
  content_markdown: noteFields.content_markdown.default(""),
  note_type: noteFields.note_type.default("quick"),
  links: noteFields.links.default([]),
});

export const updateNoteSchema = z.object(noteFields).partial().extend({
  is_archived: z.boolean().optional(),
});

function withoutLinks<T extends { links?: unknown }>(
  input: T
): Omit<T, "links"> {
  const columns = { ...input };
  delete columns.links;
  return columns;
}

function uniqueLinks(links: NoteLinkRecord[]): NoteLinkRecord[] {
  const seen = new Set<string>();
  return links.filter((link) => {
    const key = `${link.target_type}:${link.target_id}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

async function attachNoteLinks(
  userId: string,
  notes: NoteRecord[]
): Promise<NoteRecord[]> {
  const supabase = await createSupabaseServerClient();
  if (!supabase || notes.length === 0) return notes;

  const { data, error } = await supabase
    .from("note_links")
    .select("note_id, target_type, target_id")
    .eq("user_id", userId)
    .in(
      "note_id",
      notes.map((note) => note.id)
    );
  if (error) throw new Error(error.message);

  const byNote = new Map<string, NoteLinkRecord[]>();
  for (const link of data ?? []) {
    const current = byNote.get(link.note_id as string) ?? [];
    current.push({
      target_type: link.target_type as NoteLinkRecord["target_type"],
      target_id: link.target_id as string,
    });
    byNote.set(link.note_id as string, current);
  }

  return notes.map((note) => ({ ...note, links: byNote.get(note.id) ?? [] }));
}

async function syncNoteLinks(
  userId: string,
  noteId: string,
  links: NoteLinkRecord[]
): Promise<void> {
  const supabase = await createSupabaseServerClient();
  const nextLinks = uniqueLinks(links);
  if (!supabase) {
    const note = demoNotes.find((item) => item.id === noteId);
    if (note) note.links = nextLinks;
    return;
  }

  const { error: deleteError } = await supabase
    .from("note_links")
    .delete()
    .eq("user_id", userId)
    .eq("note_id", noteId);
  if (deleteError) throw new Error(deleteError.message);
  if (nextLinks.length === 0) return;

  const { error: insertError } = await supabase.from("note_links").insert(
    nextLinks.map((link) => ({
      user_id: userId,
      note_id: noteId,
      target_type: link.target_type,
      target_id: link.target_id,
    }))
  );
  if (insertError) throw new Error(insertError.message);
}

export async function listNotes(userId: string, query?: string): Promise<NoteRecord[]> {
  const supabase = await createSupabaseServerClient();
  if (!supabase) {
    const matching = !query
      ? demoNotes
      : demoNotes.filter(
          (n) =>
            n.title.toLowerCase().includes(query.toLowerCase()) ||
            n.content_markdown.toLowerCase().includes(query.toLowerCase())
        );
    return matching.map((note) => ({ ...note, links: [...note.links] }));
  }

  let builder = supabase
    .from("notes")
    .select("id, title, content_markdown, note_type, updated_at")
    .eq("user_id", userId)
    .eq("is_archived", false)
    .order("updated_at", { ascending: false });

  if (query) {
    builder = builder.textSearch("search_vector", query, { type: "websearch" });
  }

  const { data, error } = await builder;
  if (error) throw new Error(error.message);
  return attachNoteLinks(
    userId,
    (data ?? []).map((n) => ({ ...n, linked_label: null, links: [] })) as NoteRecord[]
  );
}

export async function createNote(
  userId: string,
  input: z.infer<typeof createNoteSchema>
): Promise<NoteRecord> {
  const supabase = await createSupabaseServerClient();
  if (!supabase) {
    const note: NoteRecord = {
      id: `note-${Date.now()}`,
      title: input.title,
      content_markdown: input.content_markdown,
      note_type: input.note_type,
      linked_label: null,
      links: uniqueLinks(input.links),
      updated_at: new Date().toISOString(),
    };
    demoNotes.unshift(note);
    return note;
  }

  const { data, error } = await supabase
    .from("notes")
    .insert({ user_id: userId, ...withoutLinks(input) })
    .select("id, title, content_markdown, note_type, updated_at")
    .single();
  if (error) throw new Error(error.message);
  const created = { ...data, linked_label: null, links: [] } as NoteRecord;
  await syncNoteLinks(userId, created.id, input.links);
  const [hydrated] = await attachNoteLinks(userId, [created]);
  return hydrated;
}

export async function updateNote(
  userId: string,
  noteId: string,
  input: z.infer<typeof updateNoteSchema>
): Promise<NoteRecord | null> {
  const supabase = await createSupabaseServerClient();
  if (!supabase) {
    const note = demoNotes.find((item) => item.id === noteId);
    if (!note) return null;
    const { links, ...columns } = input;
    Object.assign(note, columns, { updated_at: new Date().toISOString() });
    if (links) await syncNoteLinks(userId, noteId, links);
    return note;
  }

  const { data, error } = await supabase
    .from("notes")
    .update({ ...withoutLinks(input), updated_at: new Date().toISOString() })
    .eq("id", noteId)
    .eq("user_id", userId)
    .select("id, title, content_markdown, note_type, updated_at")
    .maybeSingle();
  if (error) throw new Error(error.message);
  if (!data) return null;

  const updated = { ...data, linked_label: null, links: [] } as NoteRecord;
  if (input.links) await syncNoteLinks(userId, noteId, input.links);
  const [hydrated] = await attachNoteLinks(userId, [updated]);
  return hydrated;
}

export async function archiveNote(
  userId: string,
  noteId: string
): Promise<boolean> {
  const supabase = await createSupabaseServerClient();
  if (!supabase) {
    const index = demoNotes.findIndex((item) => item.id === noteId);
    if (index < 0) return false;
    demoNotes.splice(index, 1);
    return true;
  }

  const { error } = await supabase
    .from("notes")
    .update({ is_archived: true, updated_at: new Date().toISOString() })
    .eq("id", noteId)
    .eq("user_id", userId);
  if (error) throw new Error(error.message);
  return true;
}
