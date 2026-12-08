"use client";

import React, { useEffect } from "react";
import Link from "next/link";
import { AlertTriangle, Home, RotateCcw } from "lucide-react";
import { Button, buttonClasses } from "@/components/ui/button";

export default function ErrorPage({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <div className="flex min-h-[70vh] items-center justify-center">
      <div className="nv-modal-panel w-full max-w-md rounded-2xl p-6 text-center sm:p-8">
        <div aria-hidden className="nv-modal-aura" />
        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl border border-rose-500/30 bg-rose-500/10">
          <AlertTriangle className="h-6 w-6 text-rose-300" />
        </div>
        <p className="mt-5 text-[9px] font-bold uppercase tracking-[0.24em] text-rose-300/80">
          Something broke
        </p>
        <h1 className="mt-1 text-xl font-semibold tracking-tight text-zinc-100">
          This view hit a snag
        </h1>
        <p className="mt-2 text-sm leading-6 text-zinc-400">
          NIVORA caught the error so the rest of your workspace stays safe. Try
          again, or head back to the Command Centre.
        </p>
        <div className="mt-5 flex flex-wrap items-center justify-center gap-2">
          <Button size="sm" onClick={reset}>
            <RotateCcw className="h-3.5 w-3.5" />
            Try again
          </Button>
          <Link
            href="/"
            className={buttonClasses({ variant: "secondary", size: "sm" })}
          >
            <Home className="h-3.5 w-3.5" />
            Command Centre
          </Link>
        </div>
        {error.digest ? (
          <p className="mt-4 text-[10px] text-zinc-600">
            Reference: {error.digest}
          </p>
        ) : null}
      </div>
    </div>
  );
}
