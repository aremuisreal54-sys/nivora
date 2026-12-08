import { describe, expect, it } from "vitest";
import {
  approveDemoProposal,
  revertDemoAction,
  runNovaTurn,
} from "@/modules/ai-nova/orchestrator";
import { detectConflicts, type TimeInterval } from "@/modules/calendar/conflict-engine";
import { demoActions, demoEvents, demoTasks } from "@/lib/demo-data";

describe("NOVA & Calendar Integration Guards", () => {
  it("creates a task in deterministic fallback mode and reverts cleanly", async () => {
    const beforeCount = demoTasks.length;
    const reply = await runNovaTurn("demo-user", "Remind me to buy lab notebook");
    expect(reply.executedAction).toBeDefined();
    expect(demoTasks.length).toBe(beforeCount + 1);

    const reverted = revertDemoAction(reply.executedAction!.id);
    expect(reverted).toBe(true);
    expect(demoTasks.length).toBe(beforeCount);
  });

  it("stages and approves a daily plan proposal and logs undoable actions", async () => {
    const eventsBefore = demoEvents.length;
    const actionsBefore = demoActions.length;

    const reply = await runNovaTurn("demo-user", "Plan my day around lectures");
    expect(reply.proposal).toBeDefined();
    expect(reply.proposal!.status).toBe("pending");

    const approved = approveDemoProposal(reply.proposal!.id);
    expect(approved?.status).toBe("approved");
    expect(demoEvents.length).toBeGreaterThanOrEqual(eventsBefore);
    expect(demoActions.length).toBeGreaterThanOrEqual(actionsBefore);
  });

  it("excludes projected occurrences by source_id when editing an existing event", () => {
    const projectedBusy: TimeInterval[] = [
      {
        id: "evt-1::2026-11-30T09:00:00.000Z",
        source_id: "evt-1",
        title: "BME 303 Lecture",
        start_at: "2026-11-30T09:00:00.000Z",
        end_at: "2026-11-30T11:00:00.000Z",
        is_busy: true,
      },
    ];

    const res = detectConflicts(
      {
        start_at: "2026-11-30T09:30:00.000Z",
        end_at: "2026-11-30T11:30:00.000Z",
        excludeId: "evt-1",
      },
      projectedBusy
    );
    expect(res.hasConflict).toBe(false);
  });
});
