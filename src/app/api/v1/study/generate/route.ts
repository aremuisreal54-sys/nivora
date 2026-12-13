import { NextRequest, NextResponse } from "next/server";
import { apiError, apiOk } from "@/lib/api/response";
import { consumeAiRequest } from "@/lib/ai-usage";
import { isGeminiConfigured } from "@/lib/env";
import { rateLimit, rateLimitHeaders } from "@/lib/rate-limit";
import { getAuthenticatedUserId } from "@/lib/supabase/server";
import { generateStudySchema } from "@/modules/study/schema";
import { generateStudyMaterial } from "@/modules/study/service";
import { handleStudyRouteError } from "../_shared";

export const runtime = "nodejs";
export const maxDuration = 60;

export async function POST(request: NextRequest) {
  try {
    const userId = await getAuthenticatedUserId();
    if (!userId) return apiError("UNAUTHORIZED", "Authentication required", 401);

    const limit = 10;
    const rl = rateLimit({ key: `ai:study:${userId}`, limit, windowMs: 60_000 });
    const rlHeaders = rateLimitHeaders(rl, limit);
    if (!rl.ok) {
      return NextResponse.json(
        { ok: false, error: { code: "RATE_LIMITED", message: "Too many study generation requests. Please wait a minute and try again." } },
        { status: 429, headers: { "Cache-Control": "no-store", ...rlHeaders } }
      );
    }

    const input = generateStudySchema.parse(await request.json());

    if (isGeminiConfigured()) {
      const usage = await consumeAiRequest(userId);
      if (!usage.allowed) {
        if (usage.block === "authentication") {
          return apiError("UNAUTHORIZED", "Authentication required", 401);
        }
        return NextResponse.json(
          {
            ok: false,
            error: {
              code: "RATE_LIMITED",
              message:
                usage.block === "monthly"
                  ? "Study generation's monthly AI budget is exhausted. Please try again next month."
                  : "You've reached today's AI limit. Please try again after midnight UTC.",
            },
          },
          {
            status: 429,
            headers: {
              "Cache-Control": "no-store",
              "Retry-After": String(usage.retryAfterSeconds),
              ...rlHeaders,
            },
          }
        );
      }
    }

    const result = await generateStudyMaterial(userId, input);
    const res = apiOk({ result });
    for (const [k, v] of Object.entries(rlHeaders)) res.headers.set(k, v);
    return res;
  } catch (err) {
    return handleStudyRouteError(err);
  }
}
