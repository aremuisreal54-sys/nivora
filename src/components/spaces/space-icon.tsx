import React from "react";
import {
  Activity,
  Briefcase,
  GraduationCap,
  Heart,
  Home,
  Layers,
  Sparkles,
  User,
  type LucideIcon,
} from "lucide-react";
import { cn } from "@/lib/utils";

const ICONS: Record<string, LucideIcon> = {
  layers: Layers,
  "graduation-cap": GraduationCap,
  user: User,
  briefcase: Briefcase,
  heart: Heart,
  home: Home,
  activity: Activity,
  sparkles: Sparkles,
};

export function SpaceIcon({
  icon,
  className,
}: {
  icon: string | null | undefined;
  className?: string;
}) {
  const Icon = ICONS[icon ?? "layers"] ?? Layers;
  return <Icon className={cn("h-4 w-4", className)} aria-hidden />;
}
