"use client";

import React, { useState } from "react";
import { Link2, Plus, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { NoteLinkRecord } from "@/lib/demo-data";

export type NoteLinkOptions = Record<NoteLinkRecord["target_type"], { value: string; label: string }[]>;

const LINK_TYPES: { value: NoteLinkRecord["target_type"]; label: string }[] = [
  { value: "course", label: "Course" },
  { value: "project", label: "Project" },
  { value: "task", label: "Task" },
  { value: "event", label: "Event" },
];

export const EMPTY_LINK_OPTIONS: NoteLinkOptions = {
  course: [],
  project: [],
  task: [],
  event: [],
};

export function describeNoteLink(
  link: NoteLinkRecord,
  options: NoteLinkOptions
): string {
  return (
    options[link.target_type]?.find((option) => option.value === link.target_id)?.label ??
    link.target_id
  );
}

interface NoteLinkPickerProps {
  links: NoteLinkRecord[];
  options: NoteLinkOptions;
  onChange: (links: NoteLinkRecord[]) => void;
}

export function NoteLinkPicker({ links, options, onChange }: NoteLinkPickerProps) {
  const [targetType, setTargetType] = useState<NoteLinkRecord["target_type"]>("course");
  const [targetId, setTargetId] = useState("");
  const available = options[targetType] ?? [];

  function addLink() {
    if (!targetId) return;
    const next = { target_type: targetType, target_id: targetId };
    if (
      links.some(
        (link) =>
          link.target_type === next.target_type && link.target_id === next.target_id
      )
    ) {
      return;
    }
    onChange([...links, next]);
    setTargetId("");
  }

  return (
    <div className="rounded-lg border border-zinc-800 bg-zinc-950/60 p-2.5">
      <div className="flex items-center gap-1.5 text-xs font-semibold text-zinc-300">
        <Link2 className="h-3.5 w-3.5 text-indigo-400" />
        Linked to
      </div>
      <div className="mt-2 flex flex-col gap-2 sm:flex-row">
        <select
          value={targetType}
          onChange={(e) => {
            setTargetType(e.target.value as NoteLinkRecord["target_type"]);
            setTargetId("");
          }}
          aria-label="Link target type"
          className="rounded-lg border border-zinc-800 bg-zinc-900 px-2.5 py-1.5 text-xs text-zinc-200"
        >
          {LINK_TYPES.map((type) => (
            <option key={type.value} value={type.value}>
              {type.label}
            </option>
          ))}
        </select>
        <select
          value={targetId}
          onChange={(e) => setTargetId(e.target.value)}
          aria-label="Link target"
          className="flex-1 rounded-lg border border-zinc-800 bg-zinc-900 px-2.5 py-1.5 text-xs text-zinc-200"
        >
          <option value="">Choose a {targetType}...</option>
          {available.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
        <Button
          type="button"
          size="sm"
          variant="secondary"
          onClick={addLink}
          disabled={!targetId}
        >
          <Plus className="h-3.5 w-3.5" /> Link
        </Button>
      </div>
      {links.length > 0 && (
        <div className="mt-2 flex flex-wrap gap-1.5">
          {links.map((link) => (
            <span
              key={`${link.target_type}:${link.target_id}`}
              className="flex items-center gap-1 rounded-full border border-indigo-500/30 bg-indigo-500/10 px-2 py-0.5 text-[11px] text-indigo-300"
            >
              {describeNoteLink(link, options)}
              <button
                type="button"
                onClick={() =>
                  onChange(
                    links.filter(
                      (item) =>
                        !(
                          item.target_type === link.target_type &&
                          item.target_id === link.target_id
                        )
                    )
                  )
                }
                aria-label={`Unlink ${describeNoteLink(link, options)}`}
                className="hover:text-indigo-100"
              >
                <X className="h-3 w-3" />
              </button>
            </span>
          ))}
        </div>
      )}
    </div>
  );
}
