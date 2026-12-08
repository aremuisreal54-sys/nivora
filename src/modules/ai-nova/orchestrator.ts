import {
  GoogleGenAI,
  Type,
  type Content,
  type FunctionDeclaration,
} from "@google/genai";
import { getGeminiApiKey, getGeminiModel } from "@/lib/env";
import { log } from "@/lib/logger";
import {
  demoActions,
  demoEvents,
  demoProposals,
  demoTasks,
  type AIActionRecord,
  type AIProposalRecord,
} from "@/lib/demo-data";
import {
  listTasks,
  createTask,
  deleteTask,
} from "@/modules/tasks/service";
import {
  createEventWithConflictCheck,
  deleteEvent,
  listUnifiedCalendar,
} from "@/modules/calendar/service";
import {
  detectConflicts,
  findAvailableSlots,
} from "@/modules/calendar/conflict-engine";
import {
  getUserPreferences,
  getWorkWindow,
} from "@/modules/preferences/service";
import {
  ensureConversation,
  loadActionForRevert,
  loadProposal,
  markActionReverted,
  recordMessage,
  saveAction,
  saveProposal,
  setProposalStatus,
} from "./history";

export interface NovaReply {
  message: string;
  conversationId?: string;
  proposal?: AIProposalRecord;
  executedAction?: { id: string; summary: string };
}

const novaToolDeclarations: FunctionDeclaration[] = [
  {
    name: "create_task",
    description:
      "Create a new task in NIVORA when the user explicitly asks to add a task or set a reminder.",
    parameters: {
      type: Type.OBJECT,
      properties: {
        title: { type: Type.STRING, description: "Concise task title." },
        priority: {
          type: Type.STRING,
          description: "One of: low, medium, high, urgent.",
        },
        due_at: {
          type: Type.STRING,
          description:
            "Optional ISO-8601 datetime with offset (e.g. 2026-12-02T17:00:00.000Z) derived strictly from the user's request and current date/timezone.",
        },
        estimated_minutes: {
          type: Type.INTEGER,
          description: "Optional estimated duration in minutes.",
        },
      },
      required: ["title"],
    },
  },
  {
    name: "propose_schedule",
    description:
      "Stage a proposed daily plan or rescheduling plan for user approval. Use ONLY open windows from deterministicFreeSlotsToday.",
    parameters: {
      type: Type.OBJECT,
      properties: {
        proposal_type: {
          type: Type.STRING,
          description: "Either daily_plan or reschedule.",
        },
        summary: {
          type: Type.STRING,
          description: "Short human-readable summary of the proposed schedule.",
        },
        blocks: {
          type: Type.ARRAY,
          description: "Proposed conflict-free time blocks.",
          items: {
            type: Type.OBJECT,
            properties: {
              title: { type: Type.STRING, description: "Task or focus block title." },
              start_at: { type: Type.STRING, description: "ISO-8601 UTC start timestamp." },
              end_at: { type: Type.STRING, description: "ISO-8601 UTC end timestamp." },
              detail: { type: Type.STRING, description: "Why this slot was chosen." },
            },
            required: ["title", "start_at", "end_at"],
          },
        },
      },
      required: ["proposal_type", "summary", "blocks"],
    },
  },
];

function validIsoOrNull(value: unknown): string | null {
  if (typeof value !== "string" || !value.trim()) return null;
  const ms = new Date(value).getTime();
  return Number.isNaN(ms) ? null : new Date(ms).toISOString();
}

function normalizePriority(value: unknown): "low" | "medium" | "high" | "urgent" {
  if (value === "low" || value === "medium" || value === "high" || value === "urgent") {
    return value;
  }
  return "medium";
}

/**
 * Grounded NOVA Assistant Orchestrator (powered by Google Gemini).
 * Uses real application data + deterministic scheduling calculations; never fabricates commitments.
 */
async function generateNovaReply(
  userId: string,
  userPrompt: string,
  conversationId: string | null
): Promise<Omit<NovaReply, "conversationId">> {
  const [tasks, calendar, workWindow, preferences] = await Promise.all([
    listTasks(userId),
    listUnifiedCalendar(userId),
    getWorkWindow(userId),
    getUserPreferences(userId),
  ]);

  const now = new Date();
  const freeSlots = findAvailableSlots(
    workWindow.start_at,
    workWindow.end_at,
    calendar.busyItems,
    30,
    10
  );

  const activeTasks = tasks.filter(
    (t) => t.status !== "completed" && t.status !== "cancelled"
  );

  const geminiApiKey = getGeminiApiKey();
  if (geminiApiKey) {
    try {
      const ai = new GoogleGenAI({ apiKey: geminiApiKey });
      const model = getGeminiModel();

      const systemContext = {
        nowIso: now.toISOString(),
        timeZone: workWindow.timeZone,
        novaMode: preferences.nova_mode,
        workingWindow: {
          start_at: workWindow.start_at,
          end_at: workWindow.end_at,
        },
        openTasks: activeTasks.map((t) => ({
          id: t.id,
          title: t.title,
          priority: t.priority,
          due_at: t.due_at,
          estimated_minutes: t.estimated_minutes,
        })),
        busyBlocksToday: calendar.busyItems.map((e) => ({
          id: e.id,
          title: e.title,
          start_at: e.start_at,
          end_at: e.end_at,
        })),
        deterministicFreeSlotsToday: freeSlots,
      };

      const systemInstruction = [
        "You are NOVA, NIVORA's grounded personal assistant.",
        "Use ONLY the provided AUTHORIZED_CONTEXT of real tasks, events, and deterministic free slots.",
        "Never invent deadlines, events, or completed tasks.",
        "When asked to plan or reschedule, call `propose_schedule` using slots from `deterministicFreeSlotsToday` so the user can approve the plan.",
        "When asked to add a task or reminder, call `create_task`.",
        "Keep replies concise, clear, and actionable.",
        `AUTHORIZED_CONTEXT:\n${JSON.stringify(systemContext)}`,
      ].join("\n");

      const firstResponse = await ai.models.generateContent({
        model,
        contents: userPrompt,
        config: {
          systemInstruction,
          temperature: 0.2,
          tools: [{ functionDeclarations: novaToolDeclarations }],
        },
      });

      const functionCalls = firstResponse.functionCalls ?? [];
      if (functionCalls.length === 0) {
        return {
          message:
            firstResponse.text?.trim() ||
            "I checked your schedule and tasks, but could not generate a response.",
        };
      }

      let createdProposal: AIProposalRecord | undefined;
      let executedAction: { id: string; summary: string } | undefined;
      const toolResponseParts: NonNullable<Content["parts"]> = [];

      for (const call of functionCalls) {
        const args = (call.args ?? {}) as Record<string, unknown>;

        if (call.name === "create_task") {
          const title =
            typeof args.title === "string" && args.title.trim()
              ? args.title.trim()
              : "New task from NOVA";
          const created = await createTask(userId, {
            title,
            status: "upcoming",
            priority: normalizePriority(args.priority),
            due_at: validIsoOrNull(args.due_at),
            estimated_minutes:
              typeof args.estimated_minutes === "number" && args.estimated_minutes > 0
                ? Math.min(1440, Math.round(args.estimated_minutes))
                : null,
          });
          const action: AIActionRecord = {
            id: `act-${Date.now()}`,
            action_type: "create_task",
            target_table: "tasks",
            target_id: created.id,
            summary: `Created task '${created.title}'`,
            permission_level: "execute",
            is_reverted: false,
            created_at: new Date().toISOString(),
          };
          const savedAction = await saveAction(
            userId,
            conversationId,
            null,
            action
          );
          executedAction = {
            id: savedAction.id,
            summary: savedAction.summary,
          };
          toolResponseParts.push({
            functionResponse: {
              name: "create_task",
              response: { ok: true, task: created },
            },
          });
        } else if (call.name === "propose_schedule") {
          const rawBlocks = Array.isArray(args.blocks) ? args.blocks : [];
          const verifiedOperations: AIProposalRecord["operations"] = [];

          for (const rawBlock of rawBlocks) {
            if (!rawBlock || typeof rawBlock !== "object") continue;
            const block = rawBlock as Record<string, unknown>;
            const startAt = validIsoOrNull(block.start_at);
            const endAt = validIsoOrNull(block.end_at);
            const title = typeof block.title === "string" ? block.title.trim() : "";
            if (!title || !startAt || !endAt) continue;
            if (new Date(endAt).getTime() <= new Date(startAt).getTime()) continue;

            const conflict = detectConflicts(
              { start_at: startAt, end_at: endAt },
              calendar.busyItems
            );
            if (conflict.hasConflict) continue;

            verifiedOperations.push({
              op: "time_block",
              title,
              detail:
                typeof block.detail === "string" && block.detail.trim()
                  ? block.detail.trim()
                  : "Verified conflict-free window",
              start_at: startAt,
              end_at: endAt,
            });
          }

          const proposal: AIProposalRecord = {
            id: `prop-${Date.now()}`,
            proposal_type:
              args.proposal_type === "reschedule" ? "reschedule" : "daily_plan",
            summary:
              typeof args.summary === "string" && args.summary.trim()
                ? args.summary.trim()
                : `Proposed ${verifiedOperations.length} conflict-free time blocks.`,
            status: "pending",
            operations: verifiedOperations,
            created_at: new Date().toISOString(),
          };
          createdProposal = await saveProposal(
            userId,
            conversationId,
            proposal
          );

          toolResponseParts.push({
            functionResponse: {
              name: "propose_schedule",
              response: { ok: true, proposal: createdProposal },
            },
          });
        }
      }

      const modelParts = firstResponse.candidates?.[0]?.content?.parts ?? [];
      const followUpContents: Content[] = [
        { role: "user", parts: [{ text: userPrompt }] },
        { role: "model", parts: modelParts },
        { role: "user", parts: toolResponseParts },
      ];

      const secondResponse = await ai.models.generateContent({
        model,
        contents: followUpContents,
        config: {
          systemInstruction,
          temperature: 0.2,
        },
      });

      return {
        message:
          secondResponse.text?.trim() ||
          createdProposal?.summary ||
          executedAction?.summary ||
          "Done.",
        ...(createdProposal ? { proposal: createdProposal } : {}),
        ...(executedAction ? { executedAction } : {}),
      };
    } catch (error) {
      log("warn", "nova.gemini_fallback", {
        userId,
        error: error instanceof Error ? error.message : String(error),
      });
    }
  }

  // Deterministic local assistant mode when GEMINI_API_KEY is not yet configured or unavailable.
  const lower = userPrompt.toLowerCase();

  if (
    lower.includes("plan") ||
    lower.includes("schedule") ||
    lower.includes("rearrange") ||
    lower.includes("reschedule")
  ) {
    const topTasks = activeTasks.slice(0, 2);
    const operations = topTasks.map((task, idx) => {
      const slot = freeSlots[idx];
      return {
        op: "time_block",
        title: task.title,
        detail: slot
          ? `Fits open ${slot.durationMinutes}m window without conflicts`
          : "Suggested next available day slot",
        start_at: slot?.start_at,
        end_at: slot
          ? new Date(
              Math.min(
                new Date(slot.end_at).getTime(),
                new Date(slot.start_at).getTime() +
                  (task.estimated_minutes ?? 60) * 60000
              )
            ).toISOString()
          : undefined,
      };
    });

    const proposal: AIProposalRecord = {
      id: `prop-${Date.now()}`,
      proposal_type:
        lower.includes("reschedule") || lower.includes("rearrange")
          ? "reschedule"
          : "daily_plan",
      summary: `Proposed ${operations.length} conflict-free time blocks across ${freeSlots.length} open windows today.`,
      status: "pending",
      operations,
      created_at: now.toISOString(),
    };
    const savedProposal = await saveProposal(
      userId,
      conversationId,
      proposal
    );

    return {
      message: `I inspected your ${calendar.busyItems.length} busy blocks and found ${freeSlots.length} open time windows in your ${workWindow.timeZone} work day. Review the proposed schedule below and click **Approve Plan** to commit it to your calendar.`,
      proposal: savedProposal,
    };
  }

  if (
    lower.startsWith("remind me") ||
    lower.startsWith("add task") ||
    lower.startsWith("create task")
  ) {
    const cleanedTitle = userPrompt
      .replace(/^(remind me to|add task|create task)\s+/i, "")
      .trim();
    const created = await createTask(userId, {
      title: cleanedTitle || "New task from NOVA",
      status: "upcoming",
      priority: "medium",
    });

    const action: AIActionRecord = {
      id: `act-${Date.now()}`,
      action_type: "create_task",
      target_table: "tasks",
      target_id: created.id,
      summary: `Created task '${created.title}'`,
      permission_level: "execute",
      is_reverted: false,
      created_at: now.toISOString(),
    };
    const savedAction = await saveAction(userId, conversationId, null, action);

    return {
      message: `Done — I created task **"${created.title}"** in your Upcoming queue. You can undo this action at any time.`,
      executedAction: {
        id: savedAction.id,
        summary: savedAction.summary,
      },
    };
  }

  return {
    message: `You currently have **${activeTasks.length} open tasks**, **${calendar.busyItems.length} busy blocks**, and **${freeSlots.length} available time slots** in your working window. Ask me to *"Plan my day"*, *"Rearrange overdue tasks"*, or *"Remind me to..."*`,
  };
}

/**
 * Public entry point. Creates/reuses a conversation, records the exchange when
 * Supabase is configured, and always returns a usable reply (demo mode included).
 */
export async function runNovaTurn(
  userId: string,
  userPrompt: string,
  conversationIdInput?: string | null
): Promise<NovaReply> {
  let conversationId: string | null = null;

  try {
    conversationId = await ensureConversation(
      userId,
      conversationIdInput ?? null,
      userPrompt
    );
    await recordMessage(userId, conversationId, "user", userPrompt);
  } catch (error) {
    log("warn", "nova.conversation_start_failed", {
      userId,
      error: error instanceof Error ? error.message : String(error),
    });
  }

  const reply = await generateNovaReply(userId, userPrompt, conversationId);

  try {
    await recordMessage(userId, conversationId, "assistant", reply.message);
  } catch (error) {
    log("warn", "nova.conversation_record_failed", {
      userId,
      error: error instanceof Error ? error.message : String(error),
    });
  }

  return {
    ...reply,
    ...(conversationId ? { conversationId } : {}),
  };
}

export async function approveProposal(
  userId: string,
  proposalId: string
): Promise<AIProposalRecord | null> {
  const proposal = await loadProposal(userId, proposalId);
  if (!proposal || proposal.status !== "pending") return null;

  for (const op of proposal.operations) {
    if (op.op !== "time_block" || !op.start_at || !op.end_at) continue;

    const { created } = await createEventWithConflictCheck(
      userId,
      {
        title: `Time Block: ${op.title}`,
        description: op.detail || "Scheduled by NOVA",
        category: "projects",
        start_at: op.start_at,
        end_at: op.end_at,
        is_all_day: false,
        source_type: "time_block",
        is_busy: true,
      },
      true
    );
    if (!created) continue;

    await saveAction(userId, null, proposal.id, {
      id: `act-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      action_type: "create_event",
      target_table: "events",
      target_id: created.id,
      summary: `Scheduled '${op.title}' via approved proposal`,
      permission_level: "execute",
      is_reverted: false,
      created_at: new Date().toISOString(),
    });
  }

  await setProposalStatus(userId, proposal.id, "approved");
  return { ...proposal, status: "approved" };
}

export async function rejectProposal(
  userId: string,
  proposalId: string
): Promise<AIProposalRecord | null> {
  const proposal = await loadProposal(userId, proposalId);
  if (!proposal || proposal.status !== "pending") return null;
  await setProposalStatus(userId, proposal.id, "rejected");
  return { ...proposal, status: "rejected" };
}

export async function revertAction(
  userId: string,
  actionId: string
): Promise<boolean> {
  const action = await loadActionForRevert(userId, actionId);
  if (!action) return false;

  if (action.target_table === "tasks") {
    await deleteTask(userId, action.target_id);
  } else if (action.target_table === "events") {
    await deleteEvent(userId, action.target_id);
  }

  await markActionReverted(userId, actionId);
  return true;
}

/** Demo-only synchronous helpers retained for local tests and offline flows. */
export function approveDemoProposal(proposalId: string): AIProposalRecord | null {
  const proposal = demoProposals.find((p) => p.id === proposalId);
  if (!proposal || proposal.status !== "pending") return null;
  proposal.status = "approved";

  for (const op of proposal.operations) {
    if (op.op === "time_block" && op.start_at && op.end_at) {
      const eventId = `evt-${Date.now()}-${Math.floor(Math.random() * 1000)}`;
      demoEvents.push({
        id: eventId,
        space_id: "space-personal",
        task_id: null,
        title: `Time Block: ${op.title}`,
        category: "projects",
        start_at: op.start_at,
        end_at: op.end_at,
        location: "Planned by NOVA",
        source_type: "time_block",
        is_busy: true,
      });
      demoActions.unshift({
        id: `act-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
        action_type: "create_event",
        target_table: "events",
        target_id: eventId,
        summary: `Scheduled '${op.title}' via approved proposal`,
        permission_level: "execute",
        is_reverted: false,
        created_at: new Date().toISOString(),
      });
    }
  }
  return proposal;
}

export function revertDemoAction(actionId: string): boolean {
  const action = demoActions.find((a) => a.id === actionId);
  if (!action || action.is_reverted) return false;
  action.is_reverted = true;

  if (action.target_table === "tasks") {
    const idx = demoTasks.findIndex((t) => t.id === action.target_id);
    if (idx !== -1) demoTasks.splice(idx, 1);
  } else if (action.target_table === "events") {
    const idx = demoEvents.findIndex((e) => e.id === action.target_id);
    if (idx !== -1) demoEvents.splice(idx, 1);
  }
  return true;
}
