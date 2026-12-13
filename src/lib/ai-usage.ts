import "server-only";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { rateLimit } from "@/lib/rate-limit";

export type AiUsageBlock = "authentication" | "daily" | "monthly";

export interface AiUsageResult {
  allowed: boolean;
  block: AiUsageBlock | null;
  limit: number;
  retryAfterSeconds: number;
}

function positiveInt(raw: string | undefined, fallback: number): number {
  const parsed = Number.parseInt(raw ?? "", 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
}

export function getAiDailyRequestLimit(): number {
  return positiveInt(process.env.AI_DAILY_REQUEST_LIMIT, 200);
}

export function getAiMonthlyRequestLimit(): number {
  return positiveInt(process.env.GEMINI_MONTHLY_REQUEST_LIMIT, 3000);
}

function secondsUntilUtcMidnight(now: Date): number {
  const next = Date.UTC(
    now.getUTCFullYear(),
    now.getUTCMonth(),
    now.getUTCDate() + 1
  );
  return Math.max(1, Math.ceil((next - now.getTime()) / 1000));
}

function secondsUntilNextUtcMonth(now: Date): number {
  const next = Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1);
  return Math.max(1, Math.ceil((next - now.getTime()) / 1000));
}

/**
 * Process-local fallback for local development, demo mode, or a database that
 * has not run migration 0012 yet. Production uses the atomic SQL budget.
 */
function consumeInMemory(
  userId: string,
  dailyLimit: number,
  monthlyLimit: number
): AiUsageResult {
  const now = new Date();
  const day = now.toISOString().slice(0, 10);
  const month = day.slice(0, 7);

  const daily = rateLimit({
    key: `ai-budget:${userId}:${day}`,
    limit: dailyLimit,
    windowMs: 24 * 60 * 60 * 1000,
  });
  if (!daily.ok) {
    return {
      allowed: false,
      block: "daily",
      limit: dailyLimit,
      retryAfterSeconds: secondsUntilUtcMidnight(now),
    };
  }

  const monthly = rateLimit({
    key: `ai-budget:month:${month}`,
    limit: monthlyLimit,
    windowMs: 32 * 24 * 60 * 60 * 1000,
  });
  if (!monthly.ok) {
    return {
      allowed: false,
      block: "monthly",
      limit: monthlyLimit,
      retryAfterSeconds: secondsUntilNextUtcMonth(now),
    };
  }

  return { allowed: true, block: null, limit: dailyLimit, retryAfterSeconds: 0 };
}

/**
 * Consume one AI request against the per-user daily cap and the deployment-wide
 * monthly cap. Both are checked atomically by `consume_ai_request` when the
 * database is available.
 */
export async function consumeAiRequest(
  userId: string
): Promise<AiUsageResult> {
  const dailyLimit = getAiDailyRequestLimit();
  const monthlyLimit = getAiMonthlyRequestLimit();

  const supabase = await createSupabaseServerClient();
  if (supabase) {
    const { data, error } = await supabase.rpc("consume_ai_request", {
      p_daily_limit: dailyLimit,
      p_monthly_limit: monthlyLimit,
    });

    if (!error && typeof data === "string") {
      if (data === "ok") {
        return {
          allowed: true,
          block: null,
          limit: dailyLimit,
          retryAfterSeconds: 0,
        };
      }
      if (data === "daily") {
        return {
          allowed: false,
          block: "daily",
          limit: dailyLimit,
          retryAfterSeconds: secondsUntilUtcMidnight(new Date()),
        };
      }
      if (data === "monthly") {
        return {
          allowed: false,
          block: "monthly",
          limit: monthlyLimit,
          retryAfterSeconds: secondsUntilNextUtcMonth(new Date()),
        };
      }
      if (data === "unauthenticated") {
        return {
          allowed: false,
          block: "authentication",
          limit: dailyLimit,
          retryAfterSeconds: 0,
        };
      }
    }

    // 42883 / PGRST202 mean migration 0012 has not run yet; other failures are
    // worth logging but should not take NOVA offline.
    if (
      error &&
      error.code !== "42883" &&
      error.code !== "PGRST202"
    ) {
      console.error("[ai] Usage budget check failed", error.code, error.message);
    }
  }

  return consumeInMemory(userId, dailyLimit, monthlyLimit);
}
