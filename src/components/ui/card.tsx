import * as React from "react";
import { cn } from "@/lib/utils";

export function Card({
  className,
  ...props
}: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn(
        "nv-card-interactive rounded-xl border border-zinc-800/80 bg-zinc-950/80 p-4 shadow-sm",
        className
      )}
      {...props}
    />
  );
}

export function Badge({
  className,
  ...props
}: React.HTMLAttributes<HTMLSpanElement>) {
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-md border border-zinc-800 bg-zinc-900 px-2 py-0.5 text-xs font-medium text-zinc-300 transition-all duration-200 hover:border-indigo-500/30 hover:text-zinc-100",
        className
      )}
      {...props}
    />
  );
}
