"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import {
  ArrowRight,
  Check,
  ChevronLeft,
  Sparkles,
  X,
} from "lucide-react";
import { useProfile } from "@/components/profile-provider";
import { useUIStore } from "@/lib/store/ui-store";
import { isSupabaseConfigured } from "@/lib/env";
import {
  CalendarGlyph,
  CommandCentreGlyph,
  CommunityGlyph,
  NovaGlyph,
} from "@/components/layout/nav-icons";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

const STORAGE_PREFIX = "nivora-onboarding:v1:";

interface TourStep {
  kicker: string;
  title: string;
  body: string;
  points: string[];
  icon: React.ComponentType<React.SVGProps<SVGSVGElement>>;
  accentA: string;
  accentB: string;
}

const STEPS: TourStep[] = [
  {
    kicker: "Start here",
    title: "Your day, distilled",
    body: "The Command Centre pulls today's commitments, deadlines, reminders and projects into one calm view — so you always know what matters next.",
    points: [
      "See what is due today at a glance",
      "Capture a task from anywhere with Quick Capture",
      "Review your week without opening five tools",
    ],
    icon: CommandCentreGlyph,
    accentA: "#7b7fda",
    accentB: "#988aa3",
  },
  {
    kicker: "Meet NOVA",
    title: "Plan in plain language",
    body: "Ask NOVA to plan your day, reschedule work, or break a project into tasks. Every change arrives as an approvable proposal you can undo.",
    points: [
      "Speak or type requests naturally",
      "Approve or reject suggested changes",
      "Revert any action in one click",
    ],
    icon: NovaGlyph,
    accentA: "#7b7fda",
    accentB: "#ea7052",
  },
  {
    kicker: "Everything connected",
    title: "One system for the whole term",
    body: "Calendar, Academics, Community and Life Spaces share the same data. A colour-coded week keeps classes, deadlines and study blocks in one picture.",
    points: [
      "Colour signature for every day of the week",
      "Courses, assignments and exams in one place",
      "Study groups and live class rooms with coursemates",
    ],
    icon: CalendarGlyph,
    accentA: "#f9ad6d",
    accentB: "#ea7052",
  },
  {
    kicker: "Make it yours",
    title: "Your operating system",
    body: "Switch between light and dark, organise areas of life into spaces, and tune reminders so NIVORA works the way you do.",
    points: [
      "Light and dark themes that persist",
      "Life Spaces for work, health and personal life",
      "Settings for scheduling, body metrics and notifications",
    ],
    icon: CommunityGlyph,
    accentA: "#68bc98",
    accentB: "#7b7fda",
  },
];

function storageKey(email: string | null | undefined, id: string | undefined) {
  return `${STORAGE_PREFIX}${email ?? id ?? "anon"}`;
}

export function OnboardingTour() {
  const pathname = usePathname();
  const { profile, refresh } = useProfile();
  const onboardingOpen = useUIStore((state) => state.onboardingOpen);
  const setOnboardingOpen = useUIStore((state) => state.setOnboardingOpen);

  const [index, setIndex] = useState(0);
  const [autoChecked, setAutoChecked] = useState(false);
  const panelRef = useRef<HTMLDivElement | null>(null);

  // Decide whether a first-run tour is due. Demo mode shows it once per browser
  // so new visitors always get an introduction; real accounts respect the
  // persisted onboarding flag.
  useEffect(() => {
    if (autoChecked || !profile || pathname === "/login") return;

    const key = storageKey(profile.email, profile.id);
    let seen = false;
    try {
      seen = Boolean(localStorage.getItem(key));
    } catch {
      seen = false;
    }

    const configured = isSupabaseConfigured();
    const shouldShow = configured
      ? profile.onboarding_completed === false
      : true;

    if (!seen && shouldShow) setOnboardingOpen(true);
    setAutoChecked(true);
  }, [autoChecked, pathname, profile, setOnboardingOpen]);

  // Always rewind to the first slide when the tour is (re)opened.
  useEffect(() => {
    if (onboardingOpen) setIndex(0);
  }, [onboardingOpen]);

  // Lock background scroll and focus the panel while open.
  useEffect(() => {
    if (!onboardingOpen) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const frame = window.requestAnimationFrame(() => panelRef.current?.focus());
    return () => {
      document.body.style.overflow = previousOverflow;
      window.cancelAnimationFrame(frame);
    };
  }, [onboardingOpen]);

  const finish = useCallback(async () => {
    const key = storageKey(profile?.email, profile?.id);
    try {
      localStorage.setItem(key, new Date().toISOString());
    } catch {
      // Storage can be blocked; the tour still closes for this session.
    }
    setOnboardingOpen(false);

    if (
      profile &&
      isSupabaseConfigured() &&
      !profile.onboarding_completed
    ) {
      try {
        await fetch("/api/v1/profile", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ onboarding_completed: true }),
        });
        await refresh();
      } catch {
        // Non-blocking: the local flag already prevents the tour repeating.
      }
    }
  }, [profile, refresh, setOnboardingOpen]);

  useEffect(() => {
    if (!onboardingOpen) return;
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        event.preventDefault();
        void finish();
      }
    }
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [finish, onboardingOpen]);

  if (!onboardingOpen) return null;

  const step = STEPS[index];
  const isLast = index === STEPS.length - 1;
  const Icon = step.icon;
  const toneStyle = {
    "--nav-a": step.accentA,
    "--nav-b": step.accentB,
    backgroundImage: `linear-gradient(135deg, ${step.accentA}2e, ${step.accentB}14)`,
    borderColor: `${step.accentA}59`,
    boxShadow: `0 14px 34px -22px ${step.accentA}`,
  } as React.CSSProperties;

  return (
    <div
      className="nv-modal-backdrop fixed inset-0 z-[70] flex items-center justify-center p-4"
      role="presentation"
    >
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="nv-onboarding-title"
        aria-describedby="nv-onboarding-body"
        tabIndex={-1}
        className="nv-modal-panel w-full max-w-lg rounded-2xl p-6 outline-none sm:p-7"
      >
        <div aria-hidden className="nv-modal-aura" />

        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <span className="rounded-full border border-indigo-500/30 bg-indigo-500/10 px-2 py-0.5 text-[9px] font-bold uppercase tracking-[0.2em] text-indigo-300">
              Welcome tour
            </span>
            <span className="text-[10px] font-medium tabular-nums text-zinc-500">
              {index + 1} / {STEPS.length}
            </span>
          </div>
          <button
            type="button"
            onClick={() => void finish()}
            aria-label="Close welcome tour"
            className="rounded-md p-1 text-zinc-500 transition-colors hover:bg-zinc-800/60 hover:text-zinc-200"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div key={index} className="nv-pop mt-5">
          <div
            className="flex h-14 w-14 items-center justify-center rounded-2xl border"
            style={toneStyle}
          >
            <Icon className="h-7 w-7" />
          </div>

          <p className="mt-4 text-[9px] font-bold uppercase tracking-[0.24em] text-zinc-500">
            {step.kicker}
          </p>
          <h2
            id="nv-onboarding-title"
            className="mt-1 text-2xl font-semibold tracking-tight text-zinc-100"
          >
            {step.title}
          </h2>
          <p
            id="nv-onboarding-body"
            className="mt-2 text-sm leading-6 text-zinc-400"
          >
            {step.body}
          </p>

          <ul className="mt-4 space-y-2">
            {step.points.map((point) => (
              <li
                key={point}
                className="flex items-start gap-2 text-xs leading-5 text-zinc-300"
              >
                <span
                  className="mt-0.5 flex h-4 w-4 flex-none items-center justify-center rounded-full"
                  style={{ backgroundColor: `${step.accentA}26` }}
                >
                  <Check
                    className="h-2.5 w-2.5"
                    style={{ color: step.accentA }}
                    strokeWidth={3}
                  />
                </span>
                {point}
              </li>
            ))}
          </ul>
        </div>

        <div className="mt-6 flex items-center justify-between gap-3 border-t border-zinc-800 pt-4">
          <button
            type="button"
            onClick={() => void finish()}
            className="text-xs font-medium text-zinc-500 transition-colors hover:text-zinc-300"
          >
            Skip tour
          </button>
          <div className="flex items-center gap-2">
            {index > 0 ? (
              <Button
                variant="secondary"
                size="sm"
                type="button"
                onClick={() => setIndex((current) => Math.max(0, current - 1))}
              >
                <ChevronLeft className="h-3.5 w-3.5" />
                Back
              </Button>
            ) : null}
            <Button
              size="sm"
              type="button"
              onClick={() => {
                if (isLast) void finish();
                else setIndex((current) => Math.min(STEPS.length - 1, current + 1));
              }}
            >
              {isLast ? (
                <>
                  <Sparkles className="h-3.5 w-3.5" />
                  Enter NIVORA
                </>
              ) : (
                <>
                  Next
                  <ArrowRight className="h-3.5 w-3.5" />
                </>
              )}
            </Button>
          </div>
        </div>

        <div className="mt-4 flex justify-center gap-1.5" aria-hidden="true">
          {STEPS.map((item, dotIndex) => (
            <span
              key={item.title}
              className={cn(
                "h-1.5 rounded-full transition-all duration-300",
                dotIndex === index
                  ? "w-6 bg-gradient-to-r from-indigo-400 to-fuchsia-400"
                  : "w-1.5 bg-zinc-700"
              )}
            />
          ))}
        </div>
      </div>
    </div>
  );
}
