import Link from "next/link";
import { ArrowLeft, Compass, Home } from "lucide-react";
import { buttonClasses } from "@/components/ui/button";
import { CommandCentreGlyph } from "@/components/layout/nav-icons";

export default function NotFound() {
  return (
    <div className="flex min-h-[75vh] items-center justify-center">
      <div className="nv-modal-panel relative w-full max-w-lg overflow-hidden rounded-2xl p-7 text-center sm:p-9">
        <div aria-hidden className="nv-modal-aura" />

        <div className="relative mx-auto flex h-16 w-16 items-center justify-center rounded-2xl border border-indigo-500/30 bg-indigo-500/10">
          <CommandCentreGlyph className="h-8 w-8" />
        </div>

        <p className="mt-6 text-[9px] font-bold uppercase tracking-[0.3em] text-indigo-300/80">
          Error 404
        </p>
        <h1 className="mt-2 bg-gradient-to-r from-zinc-100 via-indigo-300 to-fuchsia-300 bg-clip-text text-6xl font-semibold tracking-tighter text-transparent sm:text-7xl">
          404
        </h1>
        <h2 className="mt-2 text-lg font-semibold tracking-tight text-zinc-100">
          This corner of NIVORA doesn&apos;t exist
        </h2>
        <p className="mx-auto mt-2 max-w-sm text-sm leading-6 text-zinc-400">
          The page may have moved, or the link may be out of date. Everything in
          your workspace is still exactly where you left it.
        </p>

        <div className="mt-6 flex flex-wrap items-center justify-center gap-2">
          <Link href="/" className={buttonClasses({ size: "sm" })}>
            <Home className="h-3.5 w-3.5" />
            Command Centre
          </Link>
          <Link
            href="/calendar"
            className={buttonClasses({ variant: "secondary", size: "sm" })}
          >
            <Compass className="h-3.5 w-3.5" />
            Open calendar
          </Link>
        </div>

        <div className="mt-6 flex flex-wrap items-center justify-center gap-x-4 gap-y-1 text-[11px] text-zinc-500">
          <span>Popular destinations</span>
          <Link href="/tasks" className="hover:text-zinc-300">
            Tasks
          </Link>
          <Link href="/academics" className="hover:text-zinc-300">
            Academics
          </Link>
          <Link href="/community" className="hover:text-zinc-300">
            Community
          </Link>
          <Link
            href="/assistant"
            className="inline-flex items-center gap-1 hover:text-zinc-300"
          >
            <ArrowLeft className="h-3 w-3" />
            NOVA
          </Link>
        </div>
      </div>
    </div>
  );
}
