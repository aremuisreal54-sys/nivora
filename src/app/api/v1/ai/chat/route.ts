import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { apiError, apiOk, handleApiError } from "@/lib/api/response";
import { consumeAiRequest } from "@/lib/ai-usage";
import { isGeminiConfigured } from "@/lib/env";
import { rateLimit, rateLimitHeaders } from "@/lib/rate-limit";
import { getAuthenticatedUserId } from "@/lib/supabase/server";
import { runNovaTurn, type NovaReply } from "@/modules/ai-nova/orchestrator";

const chatSchema = z.object({
  message: z.string().trim().min(1).max(4000),
  conversation_id: z.string().min(1).nullable().optional(),
});

const encoder = new TextEncoder();

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/** Splits a reply into small word-preserving chunks for visible streaming. */
function chunkText(text: string, size = 28): string[] {
  if (text.length <= size) return [text];
  const chunks: string[] = [];
  let cursor = 0;
  while (cursor < text.length) {
    let end = Math.min(text.length, cursor + size);
    if (end < text.length) {
      const nextSpace = text.indexOf(" ", end);
      if (nextSpace !== -1 && nextSpace - end < 12) end = nextSpace + 1;
    }
    chunks.push(text.slice(cursor, end));
    cursor = end;
  }
  return chunks;
}

function sseResponse(
  userId: string,
  message: string,
  conversationId: string | null
): Response {
  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      const send = (event: string, data: unknown) => {
        controller.enqueue(
          encoder.encode(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`)
        );
      };

      try {
        // Emit immediately so clients paint a response before the model resolves.
        send("status", { stage: "thinking" });

        const reply: NovaReply = await runNovaTurn(
          userId,
          message,
          conversationId
        );

        if (reply.conversationId) {
          send("meta", { conversationId: reply.conversationId });
        }

        const chunks = chunkText(reply.message);
        for (let index = 0; index < chunks.length; index += 1) {
          send("delta", { text: chunks[index] });
          if (chunks.length > 1) await sleep(12);
        }

        if (reply.proposal) send("proposal", reply.proposal);
        if (reply.executedAction) send("action", reply.executedAction);
        send("done", reply);
      } catch {
        send("error", {
          message: "NOVA could not complete that turn. Please try again.",
        });
      } finally {
        controller.close();
      }
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
      "X-Accel-Buffering": "no",
    },
  });
}

export async function POST(request: NextRequest) {
  try {
    const userId = await getAuthenticatedUserId();
    if (!userId) return apiError("UNAUTHORIZED", "Authentication required", 401);

    const limit = 20;
    const rl = rateLimit({ key: `ai:chat:${userId}`, limit, windowMs: 60_000 });
    const rlHeaders = rateLimitHeaders(rl, limit);
    if (!rl.ok) {
      return NextResponse.json(
        { ok: false, error: { code: "RATE_LIMITED", message: "Too many NOVA requests. Please wait a minute and try again." } },
        { status: 429, headers: { "Cache-Control": "no-store", ...rlHeaders } }
      );
    }

    const body = await request.json();
    const { message, conversation_id } = chatSchema.parse(body);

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
                  ? "NOVA's monthly AI budget is exhausted. Please try again next month."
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

    const wantsStream = (request.headers.get("accept") ?? "").includes(
      "text/event-stream"
    );
    if (wantsStream) {
      const response = sseResponse(userId, message, conversation_id ?? null);
      for (const [k, v] of Object.entries(rlHeaders)) response.headers.set(k, v);
      return response;
    }

    const reply = await runNovaTurn(userId, message, conversation_id ?? null);
    const res = apiOk(reply);
    for (const [k, v] of Object.entries(rlHeaders)) res.headers.set(k, v);
    return res;
  } catch (err) {
    return handleApiError(err);
  }
}
