"use client";

import React, { useEffect, useRef, useState } from "react";
import { Download, Paperclip, Trash2, Upload } from "lucide-react";
import type { AttachmentRecord } from "@/lib/demo-data";

function formatBytes(bytes: number | null): string {
  if (!bytes) return "0 B";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

interface AttachmentListProps {
  targetType: AttachmentRecord["target_type"];
  targetId: string;
}

export function AttachmentList({ targetType, targetId }: AttachmentListProps) {
  const [attachments, setAttachments] = useState<AttachmentRecord[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);

  async function load() {
    const response = await fetch(
      `/api/v1/attachments?target_type=${targetType}&target_id=${encodeURIComponent(
        targetId
      )}`
    );
    const json = await response.json();
    if (json.ok) setAttachments(json.data.attachments);
  }

  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [targetType, targetId]);

  async function upload(file: File) {
    setBusy(true);
    setError("");
    try {
      const form = new FormData();
      form.append("file", file);
      form.append("target_type", targetType);
      form.append("target_id", targetId);
      const response = await fetch("/api/v1/attachments", {
        method: "POST",
        body: form,
      });
      const json = await response.json();
      if (!response.ok || !json.ok) {
        throw new Error(json.error?.message ?? "Could not upload the attachment.");
      }
      await load();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Upload failed.");
    } finally {
      setBusy(false);
      if (inputRef.current) inputRef.current.value = "";
    }
  }

  async function remove(attachment: AttachmentRecord) {
    if (!window.confirm(`Delete ${attachment.file_name}?`)) return;
    setError("");
    const response = await fetch(`/api/v1/attachments/${attachment.id}`, {
      method: "DELETE",
    });
    const json = await response.json();
    if (!response.ok || !json.ok) {
      setError(json.error?.message ?? "Could not delete the attachment.");
      return;
    }
    setAttachments((current) =>
      current.filter((item) => item.id !== attachment.id)
    );
  }

  return (
    <div className="mt-2 space-y-1.5">
      {attachments.map((attachment) => (
        <div
          key={attachment.id}
          className="flex items-center justify-between gap-2 rounded-lg border border-zinc-800/80 bg-zinc-950/60 px-2.5 py-1.5 text-[11px]"
        >
          <span className="flex min-w-0 items-center gap-1.5 text-zinc-300">
            <Paperclip className="h-3 w-3 flex-shrink-0 text-zinc-500" />
            <span className="truncate">{attachment.file_name}</span>
            <span className="flex-shrink-0 text-zinc-500">
              {formatBytes(attachment.size_bytes)}
            </span>
          </span>
          <span className="flex flex-shrink-0 items-center gap-1">
            <a
              href={`/api/v1/attachments/${attachment.id}/download`}
              className="rounded p-1 text-zinc-500 hover:text-indigo-300"
              aria-label={`Download ${attachment.file_name}`}
            >
              <Download className="h-3 w-3" />
            </a>
            <button
              type="button"
              onClick={() => remove(attachment)}
              className="rounded p-1 text-zinc-500 hover:text-rose-400"
              aria-label={`Delete ${attachment.file_name}`}
            >
              <Trash2 className="h-3 w-3" />
            </button>
          </span>
        </div>
      ))}

      <label
        className={`inline-flex cursor-pointer items-center gap-1.5 rounded-md border border-zinc-800 bg-zinc-900 px-2 py-1 text-[11px] text-zinc-400 transition hover:text-zinc-200 ${
          busy ? "cursor-wait opacity-60" : ""
        }`}
      >
        <Upload className="h-3 w-3" />
        {busy ? "Uploading…" : "Attach file"}
        <input
          ref={inputRef}
          type="file"
          className="sr-only"
          disabled={busy}
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) void upload(file);
          }}
        />
      </label>
      {error && <p className="text-[11px] text-rose-400">{error}</p>}
    </div>
  );
}
