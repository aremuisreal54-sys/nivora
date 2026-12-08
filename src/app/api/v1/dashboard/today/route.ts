import { apiError, apiOk, handleApiError } from "@/lib/api/response";
import { getAuthenticatedUserId } from "@/lib/supabase/server";
import { dateKeyFromInstant, dayBoundsUtc } from "@/lib/date";
import { listTasks } from "@/modules/tasks/service";
import { listUnifiedCalendar } from "@/modules/calendar/service";
import { listLifeSpaces } from "@/modules/spaces/service";
import { getUserPreferences } from "@/modules/preferences/service";
import { listPendingProposals } from "@/modules/ai-nova/history";

export async function GET() {
  try {
    const userId = await getAuthenticatedUserId();
    if (!userId) return apiError("UNAUTHORIZED", "Authentication required", 401);

    const preferences = await getUserPreferences(userId);
    const now = new Date();
    const todayKey = dateKeyFromInstant(now, preferences.timezone);
    const { start_at: startOfToday, end_at: endOfToday } = dayBoundsUtc(
      todayKey,
      preferences.timezone
    );
    const upcomingEnd = new Date(now.getTime() + 48 * 3600000).toISOString();

    const [tasks, calendar, spaces, pendingProposals] = await Promise.all([
      listTasks(userId),
      listUnifiedCalendar(userId, startOfToday, upcomingEnd),
      listLifeSpaces(userId),
      listPendingProposals(userId),
    ]);

    const startOfTodayMs = new Date(startOfToday).getTime();
    const endOfTodayMs = new Date(endOfToday).getTime();

    const overdueTasks = tasks.filter(
      (t) =>
        t.due_at &&
        new Date(t.due_at) < now &&
        t.status !== "completed" &&
        t.status !== "cancelled"
    );
    const todayTasks = tasks.filter((t) => {
      if (t.status === "cancelled") return false;
      if (!t.due_at) return true;
      const dueMs = new Date(t.due_at).getTime();
      return dueMs >= startOfTodayMs && dueMs <= endOfTodayMs;
    });
    const completedCount = tasks.filter((t) => t.status === "completed").length;
    const openCount = tasks.filter(
      (t) => t.status !== "completed" && t.status !== "cancelled"
    ).length;
    const upcomingEvents = calendar.events.filter(
      (event) => new Date(event.end_at).getTime() >= now.getTime()
    );

    return apiOk({
      date: now.toISOString(),
      spaces,
      todayTasks,
      overdueTasks,
      upcomingEvents,
      deadlines: calendar.deadlines,
      completionRate: tasks.length > 0 ? Math.round((completedCount / tasks.length) * 100) : 0,
      totalTasks: tasks.length,
      completedTasks: completedCount,
      openTasks: openCount,
      pendingProposals,
    });
  } catch (err) {
    return handleApiError(err);
  }
}
