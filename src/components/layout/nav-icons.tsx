"use client";

import * as React from "react";
import { cn } from "@/lib/utils";

type GlyphProps = React.SVGProps<SVGSVGElement>;

function useGradientId(prefix: string) {
  const raw = React.useId();
  return `${prefix}-${raw.replace(/[^a-zA-Z0-9_-]/g, "")}`;
}

function Gradient({ id }: { id: string }) {
  return (
    <defs>
      <linearGradient
        id={id}
        x1="3"
        y1="3"
        x2="21"
        y2="21"
        gradientUnits="userSpaceOnUse"
      >
        <stop stopColor="var(--nav-a, #818cf8)" />
        <stop offset="1" stopColor="var(--nav-b, #a78bfa)" />
      </linearGradient>
    </defs>
  );
}

function Glyph({ className, children, ...props }: GlyphProps) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
      className={cn("nv-nav-glyph", className)}
      {...props}
    >
      {children}
    </svg>
  );
}

/** Precision geometric NIVORA monogram mark. */
export function NivoraLogoMark({ className, ...props }: GlyphProps) {
  const id = useGradientId("nivora-mark");
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
      className={className}
      {...props}
    >
      <defs>
        <linearGradient id={id} x1="4" y1="3" x2="20" y2="21" gradientUnits="userSpaceOnUse">
          <stop stopColor="#ffffff" />
          <stop offset="1" stopColor="#c7d2fe" />
        </linearGradient>
      </defs>
      <path
        d="M6.5 18.5V5.5L17.5 18.5V5.5"
        stroke={`url(#${id})`}
        strokeWidth="2.3"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle cx="17.5" cy="5.5" r="1.5" fill="#ffffff" />
    </svg>
  );
}

/** Executive Bento Grid — Command Centre. */
export function CommandCentreGlyph({ className, ...props }: GlyphProps) {
  const id = useGradientId("command");
  return (
    <Glyph className={className} {...props}>
      <Gradient id={id} />
      <rect
        x="3.5"
        y="3.5"
        width="7.25"
        height="9.25"
        rx="2"
        fill={`url(#${id})`}
        fillOpacity="0.22"
        stroke={`url(#${id})`}
        strokeWidth="1.6"
      />
      <rect
        x="13.25"
        y="3.5"
        width="7.25"
        height="5.5"
        rx="2"
        stroke={`url(#${id})`}
        strokeWidth="1.6"
      />
      <rect
        x="13.25"
        y="11.25"
        width="7.25"
        height="9.25"
        rx="2"
        fill={`url(#${id})`}
        fillOpacity="0.22"
        stroke={`url(#${id})`}
        strokeWidth="1.6"
      />
      <rect
        x="3.5"
        y="15"
        width="7.25"
        height="5.5"
        rx="2"
        stroke={`url(#${id})`}
        strokeWidth="1.6"
      />
    </Glyph>
  );
}

/** Precision duotone check-square — Task Management. */
export function TasksGlyph({ className, ...props }: GlyphProps) {
  const id = useGradientId("tasks");
  return (
    <Glyph className={className} {...props}>
      <Gradient id={id} />
      <rect
        x="3.75"
        y="3.75"
        width="16.5"
        height="16.5"
        rx="4"
        fill={`url(#${id})`}
        fillOpacity="0.16"
        stroke={`url(#${id})`}
        strokeWidth="1.6"
      />
      <path
        d="M8.5 12.25l2.35 2.35 4.9-5.1"
        stroke={`url(#${id})`}
        strokeWidth="1.85"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Glyph>
  );
}

/** Crisp architectural calendar grid — Unified Calendar. */
export function CalendarGlyph({ className, ...props }: GlyphProps) {
  const id = useGradientId("calendar");
  return (
    <Glyph className={className} {...props}>
      <Gradient id={id} />
      <rect
        x="3.5"
        y="4.75"
        width="17"
        height="15.5"
        rx="3.25"
        fill={`url(#${id})`}
        fillOpacity="0.14"
        stroke={`url(#${id})`}
        strokeWidth="1.6"
      />
      <path
        d="M3.5 9.5h17"
        stroke={`url(#${id})`}
        strokeWidth="1.5"
      />
      <path
        d="M8 2.75v3.5M16 2.75v3.5"
        stroke={`url(#${id})`}
        strokeWidth="1.7"
        strokeLinecap="round"
      />
      <rect x="7.25" y="12.5" width="3.5" height="3.5" rx="0.9" fill={`url(#${id})`} />
      <rect x="13.25" y="12.5" width="3.5" height="3.5" rx="0.9" fill={`url(#${id})`} fillOpacity="0.45" />
    </Glyph>
  );
}

/** Clean academic mortarboard & spine — Academics. */
export function AcademicsGlyph({ className, ...props }: GlyphProps) {
  const id = useGradientId("academics");
  return (
    <Glyph className={className} {...props}>
      <Gradient id={id} />
      <path
        d="M12 4.5 2.75 9.25 12 14l9.25-4.75L12 4.5Z"
        fill={`url(#${id})`}
        fillOpacity="0.22"
        stroke={`url(#${id})`}
        strokeWidth="1.6"
        strokeLinejoin="round"
      />
      <path
        d="M6.25 11.5v4.5c0 1.45 2.57 2.65 5.75 2.65s5.75-1.2 5.75-2.65v-4.5"
        stroke={`url(#${id})`}
        strokeWidth="1.6"
        strokeLinecap="round"
      />
      <path
        d="M21 9.75v5.5"
        stroke={`url(#${id})`}
        strokeWidth="1.5"
        strokeLinecap="round"
      />
    </Glyph>
  );
}

/** Minimalist network nodes — Community. */
export function CommunityGlyph({ className, ...props }: GlyphProps) {
  const id = useGradientId("community");
  return (
    <Glyph className={className} {...props}>
      <Gradient id={id} />
      <circle
        cx="9"
        cy="8.25"
        r="3.25"
        fill={`url(#${id})`}
        fillOpacity="0.2"
        stroke={`url(#${id})`}
        strokeWidth="1.6"
      />
      <path
        d="M3.75 18.75c0-2.65 2.35-4.5 5.25-4.5s5.25 1.85 5.25 4.5"
        stroke={`url(#${id})`}
        strokeWidth="1.6"
        strokeLinecap="round"
      />
      <circle
        cx="16.5"
        cy="9.25"
        r="2.25"
        stroke={`url(#${id})`}
        strokeWidth="1.5"
      />
      <path
        d="M16.25 14.5c2.25.25 4 1.85 4 4.25"
        stroke={`url(#${id})`}
        strokeWidth="1.5"
        strokeLinecap="round"
      />
    </Glyph>
  );
}

/** Stacked architectural planes — Life Spaces. */
export function SpacesGlyph({ className, ...props }: GlyphProps) {
  const id = useGradientId("spaces");
  return (
    <Glyph className={className} {...props}>
      <Gradient id={id} />
      <path
        d="M12 3.75 20 8l-8 4.25L4 8l8-4.25Z"
        fill={`url(#${id})`}
        fillOpacity="0.24"
        stroke={`url(#${id})`}
        strokeWidth="1.6"
        strokeLinejoin="round"
      />
      <path
        d="M4 12l8 4.25L20 12"
        stroke={`url(#${id})`}
        strokeWidth="1.6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M4 16l8 4.25L20 16"
        stroke={`url(#${id})`}
        strokeWidth="1.6"
        strokeLinecap="round"
        strokeLinejoin="round"
        opacity="0.6"
      />
    </Glyph>
  );
}

/** Precision AI prism — NOVA Workspace. */
export function NovaGlyph({ className, ...props }: GlyphProps) {
  const id = useGradientId("nova");
  return (
    <Glyph className={className} {...props}>
      <Gradient id={id} />
      <path
        d="M12 3.25c.85 4.9 2.85 6.9 7.75 7.75-4.9.85-6.9 2.85-7.75 7.75-.85-4.9-2.85-6.9-7.75-7.75 4.9-.85 6.9-2.85 7.75-7.75Z"
        fill={`url(#${id})`}
        fillOpacity="0.24"
        stroke={`url(#${id})`}
        strokeWidth="1.6"
        strokeLinejoin="round"
      />
      <circle cx="19" cy="18.5" r="1.35" fill={`url(#${id})`} />
    </Glyph>
  );
}

/** Precision sliders — Settings. */
export function SettingsGlyph({ className, ...props }: GlyphProps) {
  const id = useGradientId("settings");
  return (
    <Glyph className={className} {...props}>
      <Gradient id={id} />
      <path
        d="M4 7h16M4 12h16M4 17h16"
        stroke={`url(#${id})`}
        strokeWidth="1.5"
        strokeLinecap="round"
        opacity="0.55"
      />
      <circle
        cx="9"
        cy="7"
        r="2"
        fill="var(--bg-surface, #13101e)"
        stroke={`url(#${id})`}
        strokeWidth="1.7"
      />
      <circle
        cx="15.25"
        cy="12"
        r="2"
        fill="var(--bg-surface, #13101e)"
        stroke={`url(#${id})`}
        strokeWidth="1.7"
      />
      <circle
        cx="8"
        cy="17"
        r="2"
        fill="var(--bg-surface, #13101e)"
        stroke={`url(#${id})`}
        strokeWidth="1.7"
      />
    </Glyph>
  );
}
