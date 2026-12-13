import { z } from "zod";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { log } from "@/lib/logger";
import { demoAttachments, type AttachmentRecord } from "@/lib/demo-data";

const STORAGE_BUCKET = "nivora-attachments";
export const MAX_ATTACHMENT_BYTES = 10 * 1024 * 1024;

export const attachmentTargetSchema = z.enum(["note", "project", "task", "course"]);

export class AttachmentInputError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "AttachmentInputError";
  }
}

export class AttachmentNotFoundError extends Error {
  constructor(message = "Attachment not found.") {
    super(message);
    this.name = "AttachmentNotFoundError";
  }
}

export class AttachmentSetupError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "AttachmentSetupError";
  }
}

function safeFileName(fileName: string): string {
  const base = fileName.replace(/[^a-zA-Z0-9._-]+/g, "_").replace(/^_+/, "");
  return (base || "attachment").slice(-140);
}

export async function listAttachments(
  userId: string,
  targetType?: AttachmentRecord["target_type"],
  targetId?: string
): Promise<AttachmentRecord[]> {
  const supabase = await createSupabaseServerClient();
  if (!supabase) {
    return demoAttachments
      .filter(
        (attachment) =>
          attachment.user_id === userId &&
          (!targetType || attachment.target_type === targetType) &&
          (!targetId || attachment.target_id === targetId)
      )
      .sort((a, b) => b.created_at.localeCompare(a.created_at))
      .map((attachment) => ({ ...attachment, data_url: null }));
  }

  let builder = supabase
    .from("attachments")
    .select(
      "id, user_id, target_type, target_id, file_name, mime_type, size_bytes, storage_path, created_at"
    )
    .eq("user_id", userId)
    .order("created_at", { ascending: false });
  if (targetType) builder = builder.eq("target_type", targetType);
  if (targetId) builder = builder.eq("target_id", targetId);

  const { data, error } = await builder;
  if (error) throw new Error(error.message);
  return (data ?? []).map((row) => ({
    ...(row as AttachmentRecord),
    data_url: null,
  }));
}

export async function uploadAttachment(
  userId: string,
  input: {
    target_type: AttachmentRecord["target_type"];
    target_id: string;
    file: File;
  }
): Promise<AttachmentRecord> {
  if (!input.target_id.trim()) {
    throw new AttachmentInputError("A target is required for the attachment.");
  }
  if (input.file.size <= 0) {
    throw new AttachmentInputError("The selected file is empty.");
  }
  if (input.file.size > MAX_ATTACHMENT_BYTES) {
    throw new AttachmentInputError("Attachments must be 10 MB or smaller.");
  }

  const id = crypto.randomUUID();
  const bytes = new Uint8Array(await input.file.arrayBuffer());
  const now = new Date().toISOString();
  const mimeType = input.file.type || "application/octet-stream";
  const supabase = await createSupabaseServerClient();

  if (!supabase) {
    const record: AttachmentRecord = {
      id,
      user_id: userId,
      target_type: input.target_type,
      target_id: input.target_id,
      file_name: input.file.name,
      mime_type: mimeType,
      size_bytes: input.file.size,
      storage_path: null,
      data_url: `data:${mimeType};base64,${Buffer.from(bytes).toString("base64")}`,
      created_at: now,
    };
    demoAttachments.unshift(record);
    return { ...record, data_url: null };
  }

  const storagePath = `${userId}/attachments/${input.target_type}/${id}/${safeFileName(
    input.file.name
  )}`;
  const { error: uploadError } = await supabase.storage
    .from(STORAGE_BUCKET)
    .upload(storagePath, bytes, { contentType: mimeType, upsert: false });
  if (uploadError) {
    log("error", "attachment.storage_upload_failed", {
      target_type: input.target_type,
      code: uploadError.name,
    });
    throw new AttachmentSetupError(
      "Could not store the attachment. Confirm the nivora-attachments bucket exists (run migration 0002), then try again."
    );
  }

  const { data, error } = await supabase
    .from("attachments")
    .insert({
      id,
      user_id: userId,
      target_type: input.target_type,
      target_id: input.target_id,
      file_name: input.file.name,
      mime_type: mimeType,
      size_bytes: input.file.size,
      storage_path: storagePath,
    })
    .select(
      "id, user_id, target_type, target_id, file_name, mime_type, size_bytes, storage_path, created_at"
    )
    .single();
  if (error) {
    await supabase.storage.from(STORAGE_BUCKET).remove([storagePath]);
    if (error.code === "42P01") {
      throw new AttachmentSetupError(
        "The attachments table is missing. Run supabase/migrations/0001_initial_schema.sql, then try again."
      );
    }
    throw new Error(error.message);
  }

  return { ...(data as AttachmentRecord), data_url: null };
}

export async function getAttachment(
  userId: string,
  attachmentId: string
): Promise<AttachmentRecord | null> {
  const supabase = await createSupabaseServerClient();
  if (!supabase) {
    return (
      demoAttachments.find(
        (attachment) => attachment.id === attachmentId && attachment.user_id === userId
      ) ?? null
    );
  }

  const { data, error } = await supabase
    .from("attachments")
    .select(
      "id, user_id, target_type, target_id, file_name, mime_type, size_bytes, storage_path, created_at"
    )
    .eq("id", attachmentId)
    .eq("user_id", userId)
    .maybeSingle();
  if (error) throw new Error(error.message);
  return data ? { ...(data as AttachmentRecord), data_url: null } : null;
}

export async function createAttachmentDownloadUrl(
  userId: string,
  attachmentId: string
): Promise<{ fileName: string; url: string } | null> {
  const attachment = await getAttachment(userId, attachmentId);
  if (!attachment) return null;
  if (attachment.data_url) {
    return { fileName: attachment.file_name, url: attachment.data_url };
  }

  const supabase = await createSupabaseServerClient();
  if (!supabase || !attachment.storage_path) {
    throw new AttachmentSetupError("Attachment storage is unavailable.");
  }
  const { data, error } = await supabase.storage
    .from(STORAGE_BUCKET)
    .createSignedUrl(attachment.storage_path, 60 * 10, {
      download: attachment.file_name,
    });
  if (error) throw new Error(error.message);
  return { fileName: attachment.file_name, url: data.signedUrl };
}

export async function deleteAttachment(
  userId: string,
  attachmentId: string
): Promise<boolean> {
  const supabase = await createSupabaseServerClient();
  if (!supabase) {
    const index = demoAttachments.findIndex(
      (attachment) => attachment.id === attachmentId && attachment.user_id === userId
    );
    if (index < 0) return false;
    demoAttachments.splice(index, 1);
    return true;
  }

  const attachment = await getAttachment(userId, attachmentId);
  if (!attachment) return false;
  if (attachment.storage_path) {
    await supabase.storage.from(STORAGE_BUCKET).remove([attachment.storage_path]);
  }
  const { error } = await supabase
    .from("attachments")
    .delete()
    .eq("id", attachmentId)
    .eq("user_id", userId);
  if (error) throw new Error(error.message);
  return true;
}
