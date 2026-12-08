import { apiOk, handleApiError } from "@/lib/api/response";
import {
  getGeminiModel,
  getPushConfigStatus,
  getReminderEmailConfig,
  isNovaAiConfigured,
  isSupabaseConfigured,
} from "@/lib/env";
import { getDatabaseStatus } from "@/lib/supabase/health";

export async function GET() {
  try {
    return apiOk({
      service: "nivora",
      status: "healthy",
      mode: isSupabaseConfigured() ? "supabase" : "local-demo",
      database: await getDatabaseStatus(),
      aiProvider: "gemini",
      aiModel: getGeminiModel(),
      novaAiLive: isNovaAiConfigured(),
      pushConfigured: getPushConfigStatus().configured,
      emailRemindersConfigured: getReminderEmailConfig().configured,
      timestamp: new Date().toISOString(),
    });
  } catch (err) {
    return handleApiError(err);
  }
}
