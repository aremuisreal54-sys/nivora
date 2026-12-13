import { NextResponse } from "next/server";
import { ZodError } from "zod";
import {
  DATABASE_SETUP_MESSAGE,
  isDatabaseUnavailableError,
} from "@/lib/supabase/errors";

export type ApiErrorCode =
  | "BAD_REQUEST"
  | "UNAUTHORIZED"
  | "FORBIDDEN"
  | "NOT_FOUND"
  | "CONFLICT_DETECTED"
  | "SETUP_REQUIRED"
  | "INTERNAL_ERROR";

/** Domain error that carries its own HTTP status instead of becoming a 500. */
export class ServiceError extends Error {
  constructor(
    public code: ApiErrorCode,
    message: string,
    public status = 400
  ) {
    super(message);
    this.name = "ServiceError";
  }
}

// Mutations are immediately followed by client refetches, so API responses must
// never be served from the browser's heuristic cache.
const NO_STORE = { "Cache-Control": "no-store" };

export function apiOk<T>(data: T, status = 200) {
  return NextResponse.json({ ok: true, data }, { status, headers: NO_STORE });
}

export function apiError(
  code: ApiErrorCode,
  message: string,
  status = 400,
  details?: unknown
) {
  return NextResponse.json(
    {
      ok: false,
      error: {
        code,
        message,
        ...(details !== undefined ? { details } : {}),
      },
    },
    { status, headers: NO_STORE }
  );
}

export function handleApiError(err: unknown) {
  if (err instanceof ZodError) {
    return apiError("BAD_REQUEST", "Validation failed", 400, err.flatten());
  }
  if (err instanceof ServiceError) {
    return apiError(err.code, err.message, err.status);
  }
  // Auth can be live while the database is still unprovisioned. Report that as
  // an actionable setup state instead of a generic 500.
  if (isDatabaseUnavailableError(err)) {
    return apiError("SETUP_REQUIRED", DATABASE_SETUP_MESSAGE, 503);
  }
  // Unknown errors may contain SQL, provider, or filesystem details. Log them
  // for operators but never return the raw message to the client.
  console.error("[api] Unhandled error", err);
  return apiError("INTERNAL_ERROR", "An unexpected error occurred", 500);
}
