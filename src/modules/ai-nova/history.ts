import { createSupabaseServerClient } from "@/lib/supabase/server";
import {
  demoActions,
  demoProposals,
  type AIActionRecord,
  type AIProposalRecord,
} from "@/lib/demo-data";

export interface ConversationRecord {
  id: string;
  title: string;
  last_message_at: string;
  created_at: string;
}

export interface MessageRecord {
  id: string;
  role: "user" | "assistant" | "tool";
  content: string;
  created_at: string;
}

function proposalFromRow(row: Record<string, unknown>): AIProposalRecord {
  return {
    id: row.id as string,
    proposal_type:
      (row.proposal_type as AIProposalRecord["proposal_type"]) ?? "daily_plan",
    summary: (row.summary as string) ?? "",
    status: (row.status as AIProposalRecord["status"]) ?? "pending",
    operations: (row.operations as AIProposalRecord["operations"]) ?? [],
    created_at: (row.created_at as string) ?? new Date().toISOString(),
  };
}

function actionFromRow(row: Record<string, unknown>): AIActionRecord {
  return {
    id: row.id as string,
    action_type: (row.action_type as string) ?? "unknown",
    target_table: (row.target_table as string) ?? "unknown",
    target_id: (row.target_id as string) ?? "",
    summary: (row.action_type as string) ?? "",
    permission_level:
      (row.permission_level as AIActionRecord["permission_level"]) ?? "execute",
    is_reverted: Boolean(row.is_reverted),
    created_at: (row.created_at as string) ?? new Date().toISOString(),
  };
}

export async function ensureConversation(
  userId: string,
  conversationId: string | null | undefined,
  titleHint?: string
): Promise<string | null> {
  const supabase = await createSupabaseServerClient();
  if (!supabase) return null;

  if (conversationId) {
    const { data } = await supabase
      .from("ai_conversations")
      .select("id")
      .eq("id", conversationId)
      .eq("user_id", userId)
      .maybeSingle();
    if (data?.id) return data.id as string;
  }

  const title = (titleHint ?? "").trim().slice(0, 80) || "New NOVA Session";
  const { data, error } = await supabase
    .from("ai_conversations")
    .insert({ user_id: userId, title })
    .select("id")
    .single();
  if (error) throw new Error(error.message);
  return data.id as string;
}

export async function recordMessage(
  userId: string,
  conversationId: string | null,
  role: MessageRecord["role"],
  content: string
): Promise<void> {
  const supabase = await createSupabaseServerClient();
  if (!supabase || !conversationId || !content.trim()) return;

  const now = new Date().toISOString();
  const { error } = await supabase.from("ai_messages").insert({
    user_id: userId,
    conversation_id: conversationId,
    role,
    content,
  });
  if (error) throw new Error(error.message);

  await supabase
    .from("ai_conversations")
    .update({ last_message_at: now, updated_at: now })
    .eq("id", conversationId)
    .eq("user_id", userId);
}

export async function saveProposal(
  userId: string,
  conversationId: string | null,
  proposal: AIProposalRecord
): Promise<AIProposalRecord> {
  const supabase = await createSupabaseServerClient();
  if (!supabase) {
    demoProposals.unshift(proposal);
    return proposal;
  }

  const { data, error } = await supabase
    .from("ai_proposals")
    .insert({
      user_id: userId,
      conversation_id: conversationId,
      proposal_type: proposal.proposal_type,
      summary: proposal.summary,
      operations: proposal.operations,
      status: proposal.status,
    })
    .select("id, proposal_type, summary, operations, status, created_at")
    .single();
  if (error) throw new Error(error.message);
  return proposalFromRow(data as Record<string, unknown>);
}

export async function saveAction(
  userId: string,
  conversationId: string | null,
  proposalId: string | null,
  action: AIActionRecord
): Promise<AIActionRecord> {
  const supabase = await createSupabaseServerClient();
  if (!supabase) {
    demoActions.unshift(action);
    return action;
  }

  const { data, error } = await supabase
    .from("ai_actions")
    .insert({
      user_id: userId,
      conversation_id: conversationId,
      proposal_id: proposalId,
      action_type: action.action_type,
      target_table: action.target_table,
      target_id: action.target_id,
      permission_level: action.permission_level,
    })
    .select(
      "id, action_type, target_table, target_id, permission_level, is_reverted, created_at"
    )
    .single();
  if (error) throw new Error(error.message);

  const mapped = actionFromRow(data as Record<string, unknown>);
  return { ...mapped, summary: action.summary };
}

export async function loadProposal(
  userId: string,
  proposalId: string
): Promise<AIProposalRecord | null> {
  const supabase = await createSupabaseServerClient();
  if (!supabase) {
    return demoProposals.find((item) => item.id === proposalId) ?? null;
  }

  const { data, error } = await supabase
    .from("ai_proposals")
    .select("id, proposal_type, summary, operations, status, created_at")
    .eq("id", proposalId)
    .eq("user_id", userId)
    .maybeSingle();
  if (error) throw new Error(error.message);
  return data ? proposalFromRow(data as Record<string, unknown>) : null;
}

/**
 * Real pending proposals for the dashboard. Demo mode still returns the seeded
 * recommendations; a signed-in user only ever sees their own saved proposals.
 * Missing tables/grants degrade to an empty list instead of breaking the day.
 */
export async function listPendingProposals(
  userId: string
): Promise<Pick<AIProposalRecord, "id" | "summary">[]> {
  const supabase = await createSupabaseServerClient();
  if (!supabase) {
    return demoProposals
      .filter((item) => item.status === "pending")
      .sort((a, b) => b.created_at.localeCompare(a.created_at))
      .map(({ id, summary }) => ({ id, summary }));
  }

  const { data, error } = await supabase
    .from("ai_proposals")
    .select("id, summary")
    .eq("user_id", userId)
    .eq("status", "pending")
    .order("created_at", { ascending: false })
    .limit(5);

  if (error) {
    if (error.code === "42P01" || error.code === "42501") return [];
    throw new Error(error.message);
  }
  return (data ?? []).map((row) => ({
    id: row.id as string,
    summary: (row.summary as string) ?? "",
  }));
}

export async function setProposalStatus(
  userId: string,
  proposalId: string,
  status: AIProposalRecord["status"]
): Promise<boolean> {
  const supabase = await createSupabaseServerClient();
  if (!supabase) {
    const proposal = demoProposals.find((item) => item.id === proposalId);
    if (!proposal) return false;
    proposal.status = status;
    return true;
  }

  const { error } = await supabase
    .from("ai_proposals")
    .update({ status, updated_at: new Date().toISOString() })
    .eq("id", proposalId)
    .eq("user_id", userId);
  if (error) throw new Error(error.message);
  return true;
}

export async function markActionReverted(
  userId: string,
  actionId: string
): Promise<boolean> {
  const supabase = await createSupabaseServerClient();
  if (!supabase) {
    const action = demoActions.find((item) => item.id === actionId);
    if (!action || action.is_reverted) return false;
    action.is_reverted = true;
    return true;
  }

  const { error } = await supabase
    .from("ai_actions")
    .update({ is_reverted: true, reverted_at: new Date().toISOString() })
    .eq("id", actionId)
    .eq("user_id", userId)
    .eq("is_reverted", false);
  if (error) throw new Error(error.message);
  return true;
}

export async function loadActionForRevert(
  userId: string,
  actionId: string
): Promise<AIActionRecord | null> {
  const supabase = await createSupabaseServerClient();
  if (!supabase) {
    const action = demoActions.find((item) => item.id === actionId);
    return action && !action.is_reverted ? action : null;
  }

  const { data, error } = await supabase
    .from("ai_actions")
    .select(
      "id, action_type, target_table, target_id, permission_level, is_reverted, created_at"
    )
    .eq("id", actionId)
    .eq("user_id", userId)
    .eq("is_reverted", false)
    .maybeSingle();
  if (error) throw new Error(error.message);
  return data ? actionFromRow(data as Record<string, unknown>) : null;
}

export async function listConversations(
  userId: string
): Promise<ConversationRecord[]> {
  const supabase = await createSupabaseServerClient();
  if (!supabase) return [];

  const { data, error } = await supabase
    .from("ai_conversations")
    .select("id, title, last_message_at, created_at")
    .eq("user_id", userId)
    .order("last_message_at", { ascending: false })
    .limit(50);
  if (error) throw new Error(error.message);
  return (data ?? []) as ConversationRecord[];
}

export async function listMessages(
  userId: string,
  conversationId: string
): Promise<MessageRecord[]> {
  const supabase = await createSupabaseServerClient();
  if (!supabase) return [];

  const { data, error } = await supabase
    .from("ai_messages")
    .select("id, role, content, created_at")
    .eq("user_id", userId)
    .eq("conversation_id", conversationId)
    .order("created_at", { ascending: true })
    .limit(200);
  if (error) throw new Error(error.message);
  return (data ?? []) as MessageRecord[];
}
