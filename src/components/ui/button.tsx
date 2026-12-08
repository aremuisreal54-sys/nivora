import * as React from "react";
import { cn } from "@/lib/utils";

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: "primary" | "secondary" | "ghost" | "danger";
  size?: "sm" | "md";
}

interface ButtonClassesOptions {
  variant?: ButtonProps["variant"];
  size?: ButtonProps["size"];
  className?: string;
}

/** Shared classes so links can look like buttons without nesting a <button>. */
export function buttonClasses({
  variant = "primary",
  size = "md",
  className,
}: ButtonClassesOptions = {}): string {
  return cn(
    "nv-press inline-flex items-center justify-center gap-2 rounded-lg font-medium transition-all duration-200 disabled:pointer-events-none disabled:opacity-50",
    size === "sm" ? "px-2.5 py-1.5 text-xs" : "px-3.5 py-2 text-sm",
    variant === "primary" &&
      "nv-btn-primary bg-gradient-to-r from-indigo-700 via-indigo-600 to-indigo-500 text-white shadow-lg shadow-indigo-950/25 hover:from-indigo-600 hover:via-indigo-500 hover:to-indigo-400 hover:shadow-indigo-700/35",
    variant === "secondary" &&
      "border border-zinc-800 bg-zinc-900 text-zinc-200 hover:-translate-y-px hover:border-indigo-500/40 hover:bg-zinc-800",
    variant === "ghost" &&
      "text-zinc-400 hover:bg-zinc-900 hover:text-zinc-100",
    variant === "danger" &&
      "border border-rose-500/30 bg-rose-600/20 text-rose-300 hover:-translate-y-px hover:bg-rose-600/30 hover:shadow-lg hover:shadow-rose-950/30",
    className
  );
}

export function Button({
  className,
  variant = "primary",
  size = "md",
  ...props
}: ButtonProps) {
  return (
    <button
      className={buttonClasses({ variant, size, className })}
      {...props}
    />
  );
}
