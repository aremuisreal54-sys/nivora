"use client";

import React, { useEffect, useState } from "react";
import {
  Sparkles,
  X,
  Send,
  CheckCircle2,
  RotateCcw,
  Mic,
  MicOff,
  XCircle,
} from "lucide-react";
import { consumeNovaStream } from "@/lib/nova-stream";
import { useUIStore } from "@/lib/store/ui-store";
import { useSpeechRecognition } from "@/lib/use-speech-recognition";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";

interface ChatMsg {
  id: string;
  role: "user" | "assistant";
  content: string;
  proposal?: {
    id: string;
    summary: string;
    status: string;
    operations: { title: string; detail: string }[];
  };
  executedAction?: { id: string; summary: string };
}

export function NovaDrawer() {
  const { novaDrawerOpen, setNovaDrawerOpen, novaDraft, setNovaDraft } = useUIStore();
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [conversationId, setConversationId] = useState<string | null>(null);
  const voice = useSpeechRecognition({
    onFinal: (transcript) => setInput(transcript),
  });
  const [messages, setMessages] = useState<ChatMsg[]>([
    {
      id: "welcome",
      role: "assistant",
      content:
        "I'm NOVA, your grounded personal assistant. Ask me to schedule your day and I'll place your tasks into your calendar automatically (and sync to Google Calendar when connected), or ask me to create tasks from natural language.",
    },
  ]);

  useEffect(() => {
    if (!novaDraft) return;
    setInput(novaDraft);
    setNovaDraft(null);
  }, [novaDraft, setNovaDraft]);

  const resetVoice = voice.reset;
  useEffect(() => {
    if (!novaDrawerOpen) resetVoice();
  }, [novaDrawerOpen, resetVoice]);

  if (!novaDrawerOpen) return null;

  async function handleSend(e: React.FormEvent) {
    e.preventDefault();
    if (!input.trim() || loading) return;
    voice.stop();
    const text = input.trim();
    setInput("");
    const replyId = `a-${Date.now()}`;
    setMessages((prev) => [
      ...prev,
      { id: `u-${Date.now()}`, role: "user", content: text },
      { id: replyId, role: "assistant", content: "" },
    ]);
    setLoading(true);
    try {
      const res = await fetch("/api/v1/ai/chat", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Accept: "text/event-stream",
        },
        body: JSON.stringify({ message: text, conversation_id: conversationId }),
      });
      const result = await consumeNovaStream(res, (_delta, accumulated) => {
        setMessages((prev) =>
          prev.map((m) =>
            m.id === replyId ? { ...m, content: accumulated } : m
          )
        );
      });
      if (!result) {
        setMessages((prev) =>
          prev.map((m) =>
            m.id === replyId
              ? { ...m, content: "NOVA could not answer that. Please try again." }
              : m
          )
        );
        return;
      }
      if (result.conversationId) {
        setConversationId(result.conversationId);
      }
      setMessages((prev) =>
        prev.map((m) =>
          m.id === replyId
            ? {
                ...m,
                content: result.message,
                proposal: result.proposal,
                executedAction: result.executedAction,
              }
            : m
        )
      );
    } catch {
      setMessages((prev) =>
        prev.map((m) =>
          m.id === replyId
            ? { ...m, content: "NOVA is unavailable right now. Please try again." }
            : m
        )
      );
    } finally {
      setLoading(false);
    }
  }

  async function approveProposal(proposalId: string) {
    const res = await fetch(`/api/v1/ai/proposals/${proposalId}/approve`, {
      method: "POST",
    });
    if (res.ok) {
      setMessages((prev) =>
        prev.map((m) =>
          m.proposal?.id === proposalId
            ? { ...m, proposal: { ...m.proposal, status: "approved" } }
            : m
        )
      );
    }
  }

  async function rejectProposal(proposalId: string) {
    const res = await fetch(`/api/v1/ai/proposals/${proposalId}/reject`, {
      method: "POST",
    });
    if (res.ok) {
      setMessages((prev) =>
        prev.map((m) =>
          m.proposal?.id === proposalId
            ? { ...m, proposal: { ...m.proposal, status: "rejected" } }
            : m
        )
      );
    }
  }

  async function revertAction(actionId: string) {
    const res = await fetch(`/api/v1/ai/actions/${actionId}/revert`, {
      method: "POST",
    });
    if (res.ok) {
      setMessages((prev) => [
        ...prev,
        {
          id: `rev-${Date.now()}`,
          role: "assistant",
          content: "Action reverted cleanly.",
        },
      ]);
    }
  }

  return (
    <aside className="nv-drawer-enter fixed inset-y-0 right-0 z-40 flex w-full max-w-md flex-col border-l border-zinc-800 bg-zinc-950">
      <div className="flex items-center justify-between border-b border-zinc-800 px-4 py-3">
        <div className="flex items-center gap-2">
          <Sparkles className="h-4 w-4 text-indigo-400" />
          <span className="text-sm font-semibold tracking-tight text-zinc-100">
            NOVA Assistant
          </span>
          <span className="rounded bg-indigo-500/15 px-1.5 py-0.5 text-xs font-medium text-indigo-300">
            Assistant Mode
          </span>
        </div>
        <button
          onClick={() => setNovaDrawerOpen(false)}
          className="rounded-md p-1 text-zinc-400 hover:bg-zinc-900 hover:text-zinc-100"
          aria-label="Close NOVA Drawer"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      <div className="flex-1 space-y-3 overflow-y-auto p-4">
        {messages.map((m) => (
          <div
            key={m.id}
            className={
              m.role === "user"
                ? "nv-message-enter ml-8 rounded-xl border border-indigo-500/30 bg-indigo-600/20 p-3 text-sm text-zinc-100"
                : "nv-message-enter mr-4 rounded-xl border border-zinc-800 bg-zinc-900/90 p-3 text-sm text-zinc-200"
            }
          >
            <p className="whitespace-pre-wrap leading-relaxed">
              {m.content ||
                (loading ? "NOVA is checking your schedule and tasks…" : "")}
            </p>

            {m.proposal && (
              <Card className="mt-3 border-indigo-500/30 bg-zinc-950 p-3">
                <p className="text-xs font-semibold text-indigo-300">
                  Proposed Schedule Changes
                </p>
                <p className="mt-1 text-xs text-zinc-400">{m.proposal.summary}</p>
                <ul className="mt-2 space-y-1.5">
                  {m.proposal.operations.map((op, i) => (
                    <li key={i} className="rounded bg-zinc-900 px-2 py-1.5 text-xs">
                      <div className="font-medium text-zinc-200">{op.title}</div>
                      <div className="text-zinc-400">{op.detail}</div>
                    </li>
                  ))}
                </ul>
                <div className="mt-3 flex items-center gap-2">
                  {m.proposal.status === "pending" ? (
                    <>
                      <Button
                        size="sm"
                        onClick={() => approveProposal(m.proposal!.id)}
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        Approve Plan
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => rejectProposal(m.proposal!.id)}
                      >
                        <XCircle className="h-3.5 w-3.5" />
                        Reject
                      </Button>
                    </>
                  ) : m.proposal.status === "approved" ? (
                    <span className="text-xs font-medium text-emerald-400">
                      Approved & applied to calendar
                    </span>
                  ) : (
                    <span className="text-xs font-medium text-zinc-400">
                      Rejected
                    </span>
                  )}
                </div>
              </Card>
            )}

            {m.executedAction && (
              <div className="mt-2 flex items-center justify-between rounded-lg border border-zinc-800 bg-zinc-950 px-2.5 py-1.5 text-xs">
                <span className="text-zinc-400">{m.executedAction.summary}</span>
                <button
                  onClick={() => revertAction(m.executedAction!.id)}
                  className="inline-flex items-center gap-1 text-amber-300 hover:underline"
                >
                  <RotateCcw className="h-3 w-3" /> Undo
                </button>
              </div>
            )}
          </div>
        ))}
        {loading && (
          <div className="nv-message-enter mr-4 rounded-xl border border-indigo-500/20 bg-zinc-900 p-3 text-xs text-indigo-200">
            <span className="inline-flex items-center gap-2">
              <span className="relative flex h-2 w-2">
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-indigo-400 opacity-75" />
                <span className="relative inline-flex h-2 w-2 rounded-full bg-indigo-500" />
              </span>
              NOVA is checking your schedule and tasks...
            </span>
          </div>
        )}
      </div>

      <form onSubmit={handleSend} className="border-t border-zinc-800 p-3">
        <div className="flex items-center gap-2">
          <input
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Schedule my day around my lectures..."
            className="flex-1 rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-2 text-sm text-zinc-100 placeholder:text-zinc-500 focus:border-indigo-500 focus:outline-none"
          />
          {voice.supported && (
            <Button
              type="button"
              variant={voice.listening ? "danger" : "secondary"}
              onClick={() => (voice.listening ? voice.stop() : voice.start())}
              disabled={loading}
              aria-label={voice.listening ? "Stop voice input" : "Start voice input"}
              title={voice.listening ? "Stop listening" : "Speak to NOVA"}
              className={voice.listening ? "animate-pulse" : undefined}
            >
              {voice.listening ? (
                <MicOff className="h-4 w-4" />
              ) : (
                <Mic className="h-4 w-4" />
              )}
            </Button>
          )}
          <Button type="submit" disabled={loading}>
            <Send className="h-4 w-4" />
          </Button>
        </div>
        {(voice.listening || voice.interim) && (
          <p className="mt-2 flex items-center gap-1.5 text-xs text-indigo-300">
            <span className="relative flex h-2 w-2">
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-indigo-400 opacity-75" />
              <span className="relative inline-flex h-2 w-2 rounded-full bg-indigo-500" />
            </span>
            {voice.interim || "Listening… speak now"}
          </p>
        )}
        {voice.error && (
          <p className="mt-2 text-xs text-rose-400">{voice.error}</p>
        )}
      </form>
    </aside>
  );
}
