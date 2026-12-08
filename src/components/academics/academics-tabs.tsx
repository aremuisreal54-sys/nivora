"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { BookOpen, FolderKanban, NotebookText } from "lucide-react";
import { cn } from "@/lib/utils";

const tabs = [
  { href: "/academics", label: "Courses", icon: BookOpen },
  { href: "/academics/projects", label: "Projects", icon: FolderKanban },
  { href: "/academics/notes", label: "Notes", icon: NotebookText },
];

export function AcademicsTabs() {
  const pathname = usePathname();

  return (
    <div className="mb-6 flex flex-wrap items-center gap-2 rounded-xl border border-zinc-800/80 bg-zinc-950/60 p-1.5">
      {tabs.map((tab) => {
        const Icon = tab.icon;
        const active =
          tab.href === "/academics"
            ? pathname === "/academics"
            : pathname.startsWith(tab.href);
        return (
          <Link
            key={tab.href}
            href={tab.href}
            className={cn(
              "nv-press group relative flex flex-1 items-center justify-center gap-2 rounded-lg px-3 py-2 text-sm transition-all duration-200 sm:flex-none",
              active
                ? "bg-gradient-to-r from-indigo-600/80 via-violet-600/70 to-fuchsia-600/60 font-medium text-white shadow-lg shadow-indigo-950/30"
                : "text-zinc-400 hover:-translate-y-px hover:bg-zinc-900 hover:text-zinc-100"
            )}
          >
            <Icon
              className={cn(
                "h-4 w-4 transition-transform duration-300",
                active ? "scale-110" : "group-hover:scale-110"
              )}
            />
            {tab.label}
          </Link>
        );
      })}
    </div>
  );
}
