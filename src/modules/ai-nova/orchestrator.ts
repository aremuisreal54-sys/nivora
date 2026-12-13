import {
  GoogleGenAI,
  Type,
  type Content,
  type FunctionDeclaration,
} from "@google/genai";
import { getGeminiApiKey, getGeminiModel, getGeminiTimeoutMs } from "@/lib/env";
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
import { triggerAutoGCalSync } from "@/modules/integrations/gcal/service";
import { getGCalStatus } from "@/modules/integrations/gcal/service";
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

type ProposalOperation = AIProposalRecord["operations"][number];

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
    name: "schedule_plan",
    description:
      "Schedule a day plan directly into the user's NIVORA calendar (and Google Calendar when connected). Use ONLY open windows from deterministicFreeSlotsToday. Prefer this when the user asks to schedule/plan/add to calendar.",
    parameters: {
      type: Type.OBJECT,
      properties: {
        proposal_type: {
          type: Type.STRING,
          description: "Either daily_plan or reschedule.",
        },
        summary: {
          type: Type.STRING,
          description: "Short human-readable summary of what was scheduled.",
        },
        blocks: {
          type: Type.ARRAY,
          description: "Conflict-free time blocks to place on the calendar.",
          items: {
            type: Type.OBJECT,
            properties: {
              title: { type: Type.STRING, description: "Task or focus block title." },
              start_at: { type: Type.STRING, description: "ISO-8601 UTC start timestamp." },
              end_at: { type: Type.STRING, description: "ISO-8601 UTC end timestamp." },
              detail: { type: Type.STRING, description: "Why this slot was chosen." },
              task_title: {
                type: Type.STRING,
                description: "If this block is for an existing task, the exact task title.",
              },
            },
            required: ["title", "start_at", "end_at"],
          },
        },
      },
      required: ["proposal_type", "summary", "blocks"],
    },
  },
  {
    name: "propose_schedule",
    description:
      "Stage a proposed rescheduling plan for user approval when the user wants to review before applying, or when confidence is low. Use ONLY open windows from deterministicFreeSlotsToday.",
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
              task_title: { type: Type.STRING, description: "Optional exact existing task title." },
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

function wantsDirectSchedule(prompt: string): boolean {
  const lower = prompt.toLowerCase();
  const asksToSchedule =
    lower.includes("schedule") ||
    lower.includes("plan my day") ||
    lower.includes("plan today") ||
    lower.includes("time block") ||
    lower.includes("add to calendar") ||
    lower.includes("put on my calendar") ||
    lower.includes("block time");
  const asksToReviewOnly =
    lower.includes("propose") ||
    lower.includes("suggest") ||
    lower.includes("draft") ||
    lower.includes("show me options") ||
    lower.includes("don't apply") ||
    lower.includes("do not apply");
  return asksToSchedule && !asksToReviewOnly;
}

function findTaskIdByTitle(
  tasks: Array<{ id: string; title: string; status: string }>,
  taskTitle: unknown,
  fallbackTitle: string
): string | null {
  const needle = String(taskTitle ?? fallbackTitle).trim().toLowerCase();
  if (!needle) return null;
  const active = tasks.filter((t) => t.status !== "completed" && t.status !== "cancelled");
  const exact = active.find((t) => t.title.trim().toLowerCase() === needle);
  if (exact) return exact.id;
  const contains = active.find(
    (t) =>
      t.title.trim().toLowerCase().includes(needle) ||
      needle.includes(t.title.trim().toLowerCase())
  );
  return contains?.id ?? null;
}

async function buildVerifiedOperations(
  userId: string,
  rawBlocks: unknown[],
  calendarBusyItems: Array<{ id: string; title: string; start_at: string; end_at: string; is_busy?: boolean }>,
  tasks: Array<{ id: string; title: string; status: string; estimated_minutes?: number | null }>
): Promise<ProposalOperation[]> {
  const verified: ProposalOperation[] = [];
  const busy = [...calendarBusyItems];

  for (const rawBlock of rawBlocks) {
    if (!rawBlock || typeof rawBlock !== "object") continue;
    const block = rawBlock as Record<string, unknown>;
    const startAt = validIsoOrNull(block.start_at);
    const endAt = validIsoOrNull(block.end_at);
    const title = typeof block.title === "string" ? block.title.trim() : "";
    if (!title || !startAt || !endAt) continue;
    if (new Date(endAt).getTime() <= new Date(startAt).getTime()) continue;

    const conflict = detectConflicts({ start_at: startAt, end_at: endAt }, busy);
    if (conflict.hasConflict) continue;

    const taskId = findTaskIdByTitle(tasks, block.task_title, title);
    verified.push({
      op: "time_block",
      title,
      detail:
        typeof block.detail === "string" && block.detail.trim()
          ? block.detail.trim()
          : "Scheduled by NOVA in a conflict-free window",
      start_at: startAt,
      end_at: endAt,
      ...(taskId ? { task_id: taskId } : {}),
    } as ProposalOperation & { task_id?: string });

    busy.push({
      id: `nova-proposed-${verified.length}`,
      title,
      start_at: startAt,
      end_at: endAt,
      is_busy: true,
    });
  }

  return verified;
}

async function applyOperations(
  userId: string,
  proposalId: string | null,
  operations: ProposalOperation[]
): Promise<{ createdCount: number; actionIds: string[] }> {
  let createdCount = 0;
  const actionIds: string[] = [];

  for (const op of operations) {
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
        task_id: ((op as ProposalOperation & { task_id?: string }).task_id ?? null) as string | null,
      },
      false
    );
    if (!created) continue;
    createdCount += 1;

    const saved = await saveAction(userId, null, proposalId, {
      id: `act-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      action_type: "create_event",
      target_table: "events",
      target_id: created.id,
      summary: `Scheduled '${op.title}' on your calendar`,
      permission_level: "execute",
      is_reverted: false,
      created_at: new Date().toISOString(),
    });
    actionIds.push(saved.id);
  }

  return { createdCount, actionIds };
}

function formatLocalRange(startAt: string, endAt: string, timeZone: string): string {
  const fmt = new Intl.DateTimeFormat("en-US", {
    timeZone,
    hour: "numeric",
    minute: "2-digit",
  });
  return `${fmt.format(new Date(startAt))}–${fmt.format(new Date(endAt))}`;
}

async function gcalSyncNote(userId: string): Promise<string> {
  try {
    const status = await getGCalStatus(userId);
    if (status.connected && status.syncEnabled) {
      return " Google Calendar sync is connected, so these blocks will sync to your phone calendar automatically.";
    }
    if (status.connected && !status.syncEnabled) {
      return " Google Calendar is connected but sync is paused; turn sync on in Settings to update your phone calendar.";
    }
  } catch {
    // ignore
  }
  return " Connect Google Calendar in Settings if you want these blocks to appear on your phone automatically.";
}

async function autoScheduleFromSlots(
  userId: string,
  conversationId: string | null,
  activeTasks: Array<{ id: string; title: string; estimated_minutes?: number | null }>,
  freeSlots: Array<{ start_at: string; end_at: string; durationMinutes: number }>,
  timeZone: string,
  label: "daily_plan" | "reschedule"
): Promise<NovaReply> {
  const topTasks = activeTasks.slice(0, Math.max(1, Math.min(4, freeSlots.length)));
  const operations: ProposalOperation[] = [];
  for (let i = 0; i < topTasks.length; i++) {
    const task = topTasks[i];
    const slot = freeSlots[i];
    if (!slot) continue;
    const minutes = Math.min(task.estimated_minutes ?? 60, slot.durationMinutes, 120);
    const endAt = new Date(
      Math.min(
        new Date(slot.end_at).getTime(),
        new Date(slot.start_at).getTime() + minutes * 60000
      )
    ).toISOString();
    operations.push({
      op: "time_block",
      title: task.title,
      detail: `Scheduled by NOVA (${minutes} min) in a conflict-free window`,
      start_at: slot.start_at,
      end_at: endAt,
      ...( { task_id: task.id } as Record<string, unknown> ),
    } as ProposalOperation & { task_id?: string });
  }

  if (operations.length === 0) {
    return {
      message: "I couldn't find open time blocks in your working window today. Try widening your work hours in Settings or moving an existing event.",
    };
  }

  const { createdCount, actionIds } = await applyOperations(userId, null, operations);
  if (createdCount === 0) {
    return {
      message: "I found open slots, but they became busy before I could place them. Ask me again and I'll re-check your calendar.",
    };
  }

  // Save a record of the plan for history/audit (approved/applied).
  const proposal: AIProposalRecord = {
    id: `prop-${Date.now()}`,
    proposal_type: label,
    summary: `Scheduled ${createdCount} task block${createdCount === 1 ? "" : "s"} into your calendar.`,
    status: "approved",
    operations,
    created_at: new Date().toISOString(),
  };
  const savedProposal = await saveProposal(userId, conversationId, proposal);

  const lines = operations.slice(0, createdCount).map(
    (op) => `- **${op.title}**: ${formatLocalRange(op.start_at!, op.end_at!, timeZone)}`
  );
  const note = await gcalSyncNote(userId);

  return {
    message: `Done — I scheduled ${createdCount} task${createdCount === 1 ? "" : "s"} into your calendar:\n${lines.join("\n")}\n\nYou can undo each block from the action confirmation below.${note}`,
    proposal: savedProposal,
    ...(actionIds[0]
      ? { executedAction: { id: actionIds[actionIds.length - 1], summary: `Scheduled ${createdCount} calendar block${createdCount === 1 ? "" : "s"}` } }
      : {}),
  };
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
      const ai = new GoogleGenAI({
        apiKey: geminiApiKey,
        httpOptions: { timeout: getGeminiTimeoutMs() },
      });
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
        "When the user asks to schedule/plan/time-block their day, call `schedule_plan` so the blocks are written to the calendar immediately (conflict-free).",
        "Only call `propose_schedule` when the user asks to review options first or explicitly asks for a proposal.",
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
        // If the user asked to schedule but the model replied with text, do it deterministically.
        if (wantsDirectSchedule(userPrompt) && activeTasks.length > 0 && freeSlots.length > 0) {
          return autoScheduleFromSlots(
            userId,
            conversationId,
            activeTasks,
            freeSlots,
            workWindow.timeZone,
            userPrompt.toLowerCase().includes("reschedule") ? "reschedule" : "daily_plan"
          );
        }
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
          const savedAction = await saveAction(userId, conversationId, null, action);
          executedAction = { id: savedAction.id, summary: savedAction.summary };
          toolResponseParts.push({
            functionResponse: {
              name: "create_task",
              response: { ok: true, task: created },
            },
          });
        } else if (call.name === "schedule_plan" || call.name === "propose_schedule") {
          const rawBlocks = Array.isArray(args.blocks) ? args.blocks : [];
          const verifiedOperations = await buildVerifiedOperations(
            userId,
            rawBlocks,
            calendar.busyItems,
            activeTasks
          );

          const isDirect = call.name === "schedule_plan" && wantsDirectSchedule(userPrompt);
          if (isDirect) {
            const { createdCount, actionIds } = await applyOperations(userId, null, verifiedOperations);
            const summary =
              typeof args.summary === "string" && args.summary.trim()
                ? args.summary.trim()
                : `Scheduled ${createdCount} conflict-free time blocks.`;

            const proposal: AIProposalRecord = {
              id: `prop-${Date.now()}`,
              proposal_type: args.proposal_type === "reschedule" ? "reschedule" : "daily_plan",
              summary,
              status: "approved",
              operations: verifiedOperations,
              created_at: new Date().toISOString(),
            };
            createdProposal = await saveProposal(userId, conversationId, proposal);
            if (actionIds[0]) {
              executedAction = {
                id: actionIds[actionIds.length - 1],
                summary: `Scheduled ${createdCount} calendar block${createdCount === 1 ? "" : "s"}`,
              };
            }
            toolResponseParts.push({
              functionResponse: {
                name: call.name,
                response: { ok: true, scheduled: createdCount, proposal: createdProposal },
              },
            });
          } else {
            const proposal: AIProposalRecord = {
              id: `prop-${Date.now()}`,
              proposal_type: args.proposal_type === "reschedule" ? "reschedule" : "daily_plan",
              summary:
                typeof args.summary === "string" && args.summary.trim()
                  ? args.summary.trim()
                  : `Proposed ${verifiedOperations.length} conflict-free time blocks.`,
              status: "pending",
              operations: verifiedOperations,
              created_at: new Date().toISOString(),
            };
            createdProposal = await saveProposal(userId, conversationId, proposal);
            toolResponseParts.push({
              functionResponse: {
                name: call.name,
                response: { ok: true, proposal: createdProposal },
              },
            });
          }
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
        config: { systemInstruction, temperature: 0.2 },
      });

      const baseMessage =
        secondResponse.text?.trim() ||
        createdProposal?.summary ||
        executedAction?.summary ||
        "Done.";

      // Append a concrete Google Calendar note when we actually scheduled blocks.
      const scheduledCount = createdProposal?.status === "approved"
        ? createdProposal.operations.filter((o) => o.op === "time_block").length
        : 0;
      const note = scheduledCount > 0 ? `\n\n${(await gcalSyncNote(userId)).trim()}` : "";

      return {
        message: `${baseMessage}${note}`.trim(),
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
    // Directly schedule into the calendar (and trigger Google sync via calendar service).
    if (wantsDirectSchedule(userPrompt) && activeTasks.length > 0) {
      return autoScheduleFromSlots(
        userId,
        conversationId,
        activeTasks,
        freeSlots,
        workWindow.timeZone,
        lower.includes("reschedule") || lower.includes("rearrange") ? "reschedule" : "daily_plan"
      );
    }

    // Fallback to proposal when there are no tasks/slots or the user asked to review.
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
        task_id: task.id,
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
    const savedProposal = await saveProposal(userId, conversationId, proposal);

    return {
      message: `I inspected your ${calendar.busyItems.length} busy blocks and found ${freeSlots.length} open time windows in your ${workWindow.timeZone} work day. Review the proposed schedule below and click **Approve Plan** to add it to your calendar.`,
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
    message: `You currently have **${activeTasks.length} open tasks**, **${calendar.busyItems.length} busy blocks**, and **${freeSlots.length} available time slots** in your working window. Ask me to *"Schedule my day"* and I'll place your tasks into your calendar automatically (and sync to Google Calendar when connected).`,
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
        task_id: ((op as ProposalOperation & { task_id?: string }).task_id ?? null) as string | null,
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
  // Nudge sync so a just-approved plan reaches the phone calendar promptly.
  triggerAutoGCalSync(userId);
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
        task_id: ((op as ProposalOperation & { task_id?: string }).task_id ?? null) as string | null,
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
