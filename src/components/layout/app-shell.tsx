"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  AlertTriangle,
  ChevronRight,
  LogIn,
  LogOut,
  Moon,
  MoreHorizontal,
  Plus,
  Sparkles,
  Sun,
  X,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { getClientDatabaseStatus } from "@/lib/client-database-status";
import {
  AcademicsGlyph,
  CalendarGlyph,
  CommandCentreGlyph,
  CommunityGlyph,
  NivoraLogoMark,
  NovaGlyph,
  SettingsGlyph,
  SpacesGlyph,
  TasksGlyph,
} from "@/components/layout/nav-icons";
import { useUIStore } from "@/lib/store/ui-store";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import { isSupabaseConfigured } from "@/lib/env";
import { NovaDrawer } from "@/components/nova/nova-drawer";
import { QuickCaptureModal } from "@/components/layout/quick-capture-modal";
import { NotificationBell } from "@/components/layout/notification-bell";
import { OnboardingTour } from "@/components/onboarding/onboarding-tour";
import { useProfile } from "@/components/profile-provider";
import { useTheme } from "@/components/theme-provider";
import { displayName, profileInitials } from "@/lib/user-display";
import { Button, buttonClasses } from "@/components/ui/button";

const navItems = [
  { href: "/", label: "Command Centre", icon: CommandCentreGlyph, accent: "command" },
  { href: "/tasks", label: "Tasks", icon: TasksGlyph, accent: "tasks" },
  { href: "/calendar", label: "Calendar", icon: CalendarGlyph, accent: "calendar" },
  { href: "/academics", label: "Academics", icon: AcademicsGlyph, accent: "academics" },
  { href: "/community", label: "Community", icon: CommunityGlyph, accent: "community" },
  { href: "/spaces", label: "Life Spaces", icon: SpacesGlyph, accent: "spaces" },
  { href: "/assistant", label: "NOVA Workspace", icon: NovaGlyph, accent: "nova" },
  { href: "/settings", label: "Settings", icon: SettingsGlyph, accent: "settings" },
];

function isNavItemActive(pathname: string, href: string): boolean {
  if (href === "/") return pathname === "/";
  return pathname === href || pathname.startsWith(`${href}/`);
}

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const { toggleNovaDrawer, setQuickCaptureOpen } = useUIStore();
  const { theme, toggleTheme } = useTheme();
  const { profile, loading: profileLoading } = useProfile();
  const hasSupabase = isSupabaseConfigured();
  const [moreOpen, setMoreOpen] = useState(false);
  const [databaseStatus, setDatabaseStatus] = useState<string | null>(null);
  const [setupDismissed, setSetupDismissed] = useState(false);

  const primaryItems = navItems.slice(0, 5);
  const overflowItems = navItems.slice(5);
  const overflowActive = overflowItems.some((item) =>
    isNavItemActive(pathname, item.href)
  );

  useEffect(() => {
    if (!moreOpen) return;
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") setMoreOpen(false);
    }
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [moreOpen]);

  useEffect(() => {
    setMoreOpen(false);
  }, [pathname]);

  useEffect(() => {
    try {
      if (window.sessionStorage.getItem("nivora:db-setup-dismissed") === "1") {
        setSetupDismissed(true);
      }
    } catch {
      // Storage can be unavailable; keep the notice visible.
    }
  }, []);

  useEffect(() => {
    if (!hasSupabase) return;
    let active = true;
    getClientDatabaseStatus().then((status) => {
      if (active) setDatabaseStatus(status);
    });
    return () => {
      active = false;
    };
  }, [hasSupabase]);

  function dismissSetupNotice() {
    setSetupDismissed(true);
    try {
      window.sessionStorage.setItem("nivora:db-setup-dismissed", "1");
    } catch {
      // Ignore storage failures.
    }
  }

  const name = profileLoading
    ? "…"
    : displayName(profile?.full_name, profile?.email);
  const initials = profileInitials(profile?.full_name, profile?.email);
  const accountDetail = hasSupabase
    ? profile?.email ?? "Signed in"
    : "Demo workspace";
  const loginHref = `/login?next=${encodeURIComponent(pathname)}`;
  const signupHref = `/login?mode=signup&next=${encodeURIComponent(pathname)}`;

  async function handleLogout() {
    const supabase = createSupabaseBrowserClient();
    await supabase?.auth.signOut();
    router.push("/login");
  }

  if (
    pathname === "/login" ||
    pathname === "/reset-password" ||
    pathname === "/verify-email"
  ) {
    return <>{children}</>;
  }

  return (
    <div className="flex min-h-screen text-zinc-100">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-[100] focus:rounded-lg focus:bg-indigo-600 focus:px-3 focus:py-2 focus:text-sm focus:font-medium focus:text-white focus:shadow-lg"
      >
        Skip to content
      </a>
      {/* Desktop Sidebar */}
      <aside className="hidden w-64 shrink-0 flex-col border-r border-zinc-800/80 bg-zinc-950/60 md:flex">
        <div className="flex items-center gap-2.5 border-b border-zinc-800/80 px-5 py-4">
          <div className="nv-logo-glow flex h-8 w-8 items-center justify-center rounded-lg bg-gradient-to-br from-indigo-500 via-indigo-600 to-violet-700 text-white">
            <NivoraLogoMark className="h-5 w-5" />
          </div>
          <div>
            <div className="text-sm font-semibold tracking-wider text-zinc-100">
              NIVORA
            </div>
            <div className="text-xs text-zinc-500">Personal Operating System</div>
          </div>
        </div>

        <nav className="flex-1 space-y-1 p-3">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = isNavItemActive(pathname, item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                data-accent={item.accent}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "nv-nav-link group flex items-center gap-2.5 rounded-xl px-2.5 py-2 text-[13px]",
                  active
                    ? "nv-nav-active font-medium text-zinc-100"
                    : "text-zinc-400 hover:bg-zinc-900 hover:text-zinc-100"
                )}
              >
                <span
                  className={cn(
                    "nv-nav-icon flex h-7 w-7 shrink-0 items-center justify-center rounded-[9px]",
                    active && "is-active"
                  )}
                >
                  <Icon className="h-[17px] w-[17px]" />
                </span>
                <span className="nv-nav-label truncate">{item.label}</span>
              </Link>
            );
          })}
        </nav>

        <div className="border-t border-zinc-800/80 p-3">
          <Link
            href={hasSupabase ? "/settings" : signupHref}
            title={
              hasSupabase
                ? "Open profile settings"
                : "Sign in or create an account"
            }
            className={cn(
              "group mb-3 flex items-center gap-2.5 rounded-lg border px-2.5 py-2 transition-colors",
              hasSupabase
                ? "border-zinc-800/80 bg-zinc-900/50 hover:border-zinc-700"
                : "border-indigo-500/30 bg-indigo-500/10 hover:border-indigo-500/50 hover:bg-indigo-500/15"
            )}
          >
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-indigo-500/30 to-violet-500/20 text-xs font-semibold text-indigo-300 transition-transform duration-300 group-hover:scale-110">
              {initials}
            </div>
            <div className="min-w-0 flex-1">
              <div className="truncate text-xs font-medium text-zinc-200">
                {name}
              </div>
              <div
                className={cn(
                  "truncate text-xs",
                  hasSupabase ? "text-zinc-500" : "font-medium text-indigo-300"
                )}
              >
                {hasSupabase ? accountDetail : "Create an account"}
              </div>
            </div>
            <ChevronRight className="h-3.5 w-3.5 shrink-0 text-zinc-500 transition-transform group-hover:translate-x-0.5" />
          </Link>
          <Button
            variant="secondary"
            className="w-full justify-start"
            onClick={() => setQuickCaptureOpen(true)}
          >
            <Plus className="h-4 w-4 text-indigo-400" />
            <span>Quick Capture</span>
            <kbd className="ml-auto rounded bg-zinc-800 px-1.5 py-0.5 text-xs text-zinc-400">
              ⌘K
            </kbd>
          </Button>
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-20 flex items-center justify-between gap-2 border-b border-zinc-800/80 bg-[#09090b]/90 px-3 py-2.5 backdrop-blur-md md:px-6 md:py-3">
          <div className="flex min-w-0 items-center gap-2 md:hidden">
            <div className="nv-logo-glow flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-gradient-to-br from-indigo-500 via-indigo-600 to-violet-700 text-white">
              <NivoraLogoMark className="h-4 w-4" />
            </div>
            <div className="truncate text-sm font-semibold tracking-wide text-zinc-100">
              NIVORA
            </div>
          </div>

          <div className="hidden items-center gap-2.5 md:flex">
            <div className="flex h-8 w-8 items-center justify-center rounded-full bg-gradient-to-br from-indigo-500/30 to-violet-500/20 text-xs font-semibold text-indigo-300">
              {initials}
            </div>
            <div className="leading-tight">
              <div className="text-xs font-medium text-zinc-200">{name}</div>
              <div className="text-xs text-zinc-500">{accountDetail}</div>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {!hasSupabase && (
              <Link
                href={loginHref}
                className={buttonClasses({ variant: "secondary", size: "sm" })}
                title="Sign in or create an account"
              >
                <LogIn className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Sign in</span>
              </Link>
            )}
            <NotificationBell />
            <Button
              variant="ghost"
              size="sm"
              className="hidden sm:inline-flex"
              onClick={toggleTheme}
              aria-label={`Switch to ${theme === "dark" ? "light" : "dark"} mode`}
              title={`Switch to ${theme === "dark" ? "light" : "dark"} mode`}
            >
              {theme === "dark" ? (
                <Sun className="h-4 w-4" />
              ) : (
                <Moon className="h-4 w-4" />
              )}
            </Button>
            {hasSupabase && (
              <Button
                variant="ghost"
                size="sm"
                className="hidden sm:inline-flex"
                onClick={handleLogout}
                aria-label="Sign out"
                title="Sign out"
              >
                <LogOut className="h-4 w-4" />
              </Button>
            )}
            <Button
              variant="secondary"
              size="sm"
              className="md:hidden"
              onClick={() => setQuickCaptureOpen(true)}
              aria-label="Quick add a task"
              title="Quick add a task"
            >
              <Plus className="h-3.5 w-3.5" />
              <span className="hidden min-[380px]:inline">Task</span>
            </Button>
            <Button
              size="sm"
              onClick={toggleNovaDrawer}
              aria-label="Ask NOVA"
              title="Ask NOVA"
            >
              <Sparkles className="h-3.5 w-3.5" />
              <span className="hidden min-[380px]:inline">Ask NOVA</span>
            </Button>
          </div>
        </header>

        {databaseStatus === "not_ready" && !setupDismissed && (
          <div className="border-b border-amber-500/30 bg-amber-500/10 px-4 py-2.5 md:px-6">
            <div className="flex items-start gap-2.5">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
              <div className="min-w-0 flex-1 text-xs leading-relaxed text-amber-100">
                <span className="font-semibold">Database setup required.</span>{" "}
                Sign-in works, but tasks, notes, and calendar need the NIVORA
                tables. Run{" "}
                <code className="rounded bg-amber-500/15 px-1 py-0.5 text-amber-200">
                  supabase/setup.sql
                </code>{" "}
                in the Supabase SQL editor, then reload.{" "}
                <Link
                  href="/settings"
                  className="font-medium underline underline-offset-2 hover:text-white"
                >
                  View status
                </Link>
              </div>
              <button
                type="button"
                onClick={dismissSetupNotice}
                aria-label="Dismiss database setup notice"
                title="Dismiss"
                className="rounded p-1 text-amber-300/80 hover:bg-amber-500/15 hover:text-amber-200"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        )}

        <main id="main-content" tabIndex={-1} key={pathname} className="nv-page-enter min-w-0 flex-1 overflow-x-clip p-4 pb-24 outline-none md:p-6 md:pb-8">{children}</main>
      </div>

      {/* Mobile Bottom Navigation */}
      <nav
        aria-label="Primary navigation"
        className="fixed inset-x-0 bottom-0 z-30 flex items-center justify-around gap-0.5 border-t border-zinc-800 bg-zinc-950/95 px-1 py-2 backdrop-blur md:hidden"
      >
        {primaryItems.map((item) => {
          const Icon = item.icon;
          const active = isNavItemActive(pathname, item.href);
          return (
            <Link
              key={item.href}
              href={item.href}
              data-accent={item.accent}
              aria-current={active ? "page" : undefined}
              className={cn(
                "nv-press flex min-w-0 flex-1 flex-col items-center gap-1 rounded-xl px-1 py-1 text-xs transition-colors",
                active
                  ? "font-medium text-zinc-100"
                  : "text-zinc-500 hover:text-zinc-300"
              )}
            >
              <span
                className={cn(
                  "nv-nav-icon nv-nav-icon-sm flex h-6 w-6 items-center justify-center rounded-lg",
                  active && "is-active"
                )}
              >
                <Icon className="h-4 w-4" />
              </span>
              <span className="w-full truncate text-center">
                {item.label.split(" ")[0]}
              </span>
            </Link>
          );
        })}
        <button
          type="button"
          onClick={() => setMoreOpen((open) => !open)}
          aria-expanded={moreOpen}
          aria-controls="mobile-more-menu"
          aria-label="More sections"
          className={cn(
            "nv-press flex min-w-0 flex-1 flex-col items-center gap-1 rounded-xl px-1 py-1 text-xs transition-colors",
            overflowActive || moreOpen
              ? "font-medium text-zinc-100"
              : "text-zinc-500 hover:text-zinc-300"
          )}
        >
          <span
            className={cn(
              "nv-nav-icon nv-nav-icon-sm flex h-6 w-6 items-center justify-center rounded-lg",
              (overflowActive || moreOpen) && "is-active"
            )}
            style={
              {
                "--nav-a": "#b9afc6",
                "--nav-b": "#7b7fda",
                "--nav-rgb": "185 175 198",
                "--nav-b-rgb": "123 127 218",
              } as React.CSSProperties
            }
          >
            <MoreHorizontal className="h-4 w-4" />
          </span>
          <span className="w-full truncate text-center">More</span>
        </button>
      </nav>

      {moreOpen ? (
        <div className="fixed inset-0 z-40 md:hidden" role="presentation">
          <button
            type="button"
            aria-label="Close more menu"
            className="absolute inset-0 bg-black/60 backdrop-blur-sm"
            onClick={() => setMoreOpen(false)}
          />
          <div
            id="mobile-more-menu"
            role="dialog"
            aria-modal="true"
            aria-label="More sections"
            className="nv-modal-panel absolute inset-x-3 bottom-24 overflow-hidden rounded-2xl p-3"
          >
            <div aria-hidden className="nv-modal-aura" />
            <div className="space-y-1">
              {overflowItems.map((item) => {
                const Icon = item.icon;
                const active = isNavItemActive(pathname, item.href);
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    data-accent={item.accent}
                    aria-current={active ? "page" : undefined}
                    onClick={() => setMoreOpen(false)}
                    className={cn(
                      "nv-nav-link flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm",
                      active
                        ? "nv-nav-active font-medium text-zinc-100"
                        : "text-zinc-300 hover:bg-zinc-900 hover:text-zinc-100"
                    )}
                  >
                    <span
                      className={cn(
                        "nv-nav-icon flex h-8 w-8 items-center justify-center rounded-[10px]",
                        active && "is-active"
                      )}
                    >
                      <Icon className="h-4 w-4" />
                    </span>
                    <span className="flex-1">{item.label}</span>
                    <ChevronRight className="h-3.5 w-3.5 text-zinc-500" />
                  </Link>
                );
              })}
            </div>

            <div className="mt-2 grid grid-cols-2 gap-2 border-t border-zinc-800 pt-2">
              <button
                type="button"
                onClick={() => {
                  setMoreOpen(false);
                  setQuickCaptureOpen(true);
                }}
                className={buttonClasses({ variant: "secondary", size: "sm" })}
              >
                <Plus className="h-3.5 w-3.5 text-indigo-400" />
                Quick Capture
              </button>
              <button
                type="button"
                onClick={toggleTheme}
                className={buttonClasses({ variant: "secondary", size: "sm" })}
              >
                {theme === "dark" ? (
                  <Sun className="h-3.5 w-3.5" />
                ) : (
                  <Moon className="h-3.5 w-3.5" />
                )}
                {theme === "dark" ? "Light mode" : "Dark mode"}
              </button>
            </div>

            {hasSupabase ? (
              <button
                type="button"
                onClick={() => {
                  setMoreOpen(false);
                  void handleLogout();
                }}
                className={cn(
                  buttonClasses({ variant: "ghost", size: "sm" }),
                  "mt-1 w-full justify-start text-rose-300 hover:bg-rose-500/10 hover:text-rose-200"
                )}
              >
                <LogOut className="h-3.5 w-3.5" />
                Sign out
              </button>
            ) : null}
          </div>
        </div>
      ) : null}

      <NovaDrawer />
      <QuickCaptureModal />
      <OnboardingTour />
    </div>
  );
}
