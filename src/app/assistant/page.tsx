"use client";

import React, { useEffect, useState } from "react";
import {
  CheckCircle2,
  Mic,
  MicOff,
  RotateCcw,
  Send,
  ShieldCheck,
  Sparkles,
  XCircle,
} from "lucide-react";
import { Badge, Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { consumeNovaStream } from "@/lib/nova-stream";
import { useSpeechRecognition } from "@/lib/use-speech-recognition";

const SUGGESTED_PROMPTS = [
  "Plan my day around my lectures and project work",
  "Rearrange yesterday's overdue tasks into open slots",
  "Remind me to complete my BME 303 assignment on Wednesday by 5 PM",
];

export default function AssistantWorkspacePage() {
  const [prompt, setPrompt] = useState("");
  const [loading, setLoading] = useState(false);
  const [conversationId, setConversationId] = useState<string | null>(null);
  const [history, setHistory] = useState<
    {
      role: "user" | "assistant";
      content: string;
      proposal?: {
        id: string;
        summary: string;
        status: string;
        operations: { title: string; detail: string }[];
      };
      executedAction?: { id: string; summary: string };
    }[]
  >([]);
  const voice = useSpeechRecognition({
    onFinal: (transcript) => setPrompt(transcript),
  });

  // Restore the most recent persisted conversation when Supabase is configured.
  useEffect(() => {
    let active = true;

    async function restoreConversation() {
      try {
        const listRes = await fetch("/api/v1/ai/conversations");
        const listJson = await listRes.json();
        const latest = listJson?.ok
          ? listJson.data.conversations?.[0]
          : undefined;
        if (!active || !latest) return;

        const msgRes = await fetch(
          `/api/v1/ai/conversations/${latest.id}/messages`
        );
        const msgJson = await msgRes.json();
        if (!active || !msgJson?.ok) return;

        const restored = (
          msgJson.data.messages as { role: string; content: string }[]
        )
          .filter((m) => m.role === "user" || m.role === "assistant")
          .map((m) => ({
            role: m.role as "user" | "assistant",
            content: m.content,
          }));
        setConversationId(latest.id);
        setHistory(restored);
      } catch {
        // Demo mode or offline: keep the fresh session.
      }
    }

    restoreConversation();
    return () => {
      active = false;
    };
  }, []);

  async function sendPrompt(text: string) {
    if (!text.trim() || loading) return;
    voice.stop();
    setPrompt("");
    setHistory((h) => [
      ...h,
      { role: "user", content: text },
      { role: "assistant", content: "" },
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
        setHistory((h) => {
          const next = h.slice();
          next[next.length - 1] = {
            ...next[next.length - 1],
            role: "assistant",
            content: accumulated,
          };
          return next;
        });
      });
      if (!result) {
        setHistory((h) => {
          const next = h.slice();
          next[next.length - 1] = {
            role: "assistant",
            content: "NOVA could not answer that. Please try again.",
          };
          return next;
        });
        return;
      }
      if (result.conversationId) {
        setConversationId(result.conversationId);
      }
      setHistory((h) => {
        const next = h.slice();
        next[next.length - 1] = {
          role: "assistant",
          content: result.message,
          proposal: result.proposal,
          executedAction: result.executedAction,
        };
        return next;
      });
    } catch {
      setHistory((h) => {
        const next = h.slice();
        next[next.length - 1] = {
          role: "assistant",
          content: "NOVA is unavailable right now. Please try again.",
        };
        return next;
      });
    } finally {
      setLoading(false);
    }
  }

  async function approve(id: string) {
    const res = await fetch(`/api/v1/ai/proposals/${id}/approve`, {
      method: "POST",
    });
    if (res.ok) {
      setHistory((prev) =>
        prev.map((m) =>
          m.proposal?.id === id
            ? { ...m, proposal: { ...m.proposal, status: "approved" } }
            : m
        )
      );
    }
  }

  async function reject(id: string) {
    const res = await fetch(`/api/v1/ai/proposals/${id}/reject`, {
      method: "POST",
    });
    if (res.ok) {
      setHistory((prev) =>
        prev.map((m) =>
          m.proposal?.id === id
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
      setHistory((prev) => [
        ...prev,
        { role: "assistant", content: "Action reverted cleanly." },
      ]);
    }
  }

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <div className="flex items-center gap-2">
            <Sparkles className="h-5 w-5 text-indigo-400" />
            <h1 className="text-2xl font-semibold tracking-tight">
              NOVA Workspace
            </h1>
          </div>
          <p className="mt-1 text-sm text-zinc-400">
            Grounded planning, conflict-free rescheduling, and reversible task execution.
          </p>
        </div>
        <Badge className="border-emerald-500/30 text-emerald-300">
          <ShieldCheck className="mr-1 h-3 w-3" /> Read · Recommend · Execute
        </Badge>
      </div>

      <div className="flex flex-wrap gap-2">
        {SUGGESTED_PROMPTS.map((s) => (
          <button
            key={s}
            onClick={() => sendPrompt(s)}
            className="nv-press rounded-full border border-zinc-800 bg-zinc-900 px-3 py-1.5 text-xs text-zinc-300 transition-all duration-200 hover:-translate-y-px hover:border-indigo-500/50 hover:text-indigo-200"
          >
            {s}
          </button>
        ))}
      </div>

      <Card className="min-h-[340px] space-y-3 border-indigo-500/15">
        {history.length === 0 ? (
          <div className="py-16 text-center text-sm text-zinc-500">
            Select a prompt above or ask NOVA to organize your day.
          </div>
        ) : (
          history.map((m, idx) => (
            <div
              key={idx}
              className={
                m.role === "user"
                  ? "nv-message-enter ml-auto max-w-xl rounded-xl border border-indigo-500/30 bg-indigo-600/20 p-3 text-sm"
                  : "nv-message-enter mr-auto max-w-2xl rounded-xl border border-zinc-800 bg-zinc-900 p-3 text-sm"
              }
            >
              <p className="whitespace-pre-wrap">
                {m.content ||
                  (loading && idx === history.length - 1
                    ? "NOVA is checking your schedule and tasks…"
                    : "")}
              </p>
              {m.proposal && (
                <div className="mt-3 rounded-lg border border-zinc-800 bg-zinc-950 p-3">
                  <div className="text-xs font-semibold text-indigo-300">
                    {m.proposal.summary}
                  </div>
                  <ul className="mt-2 space-y-1 text-xs text-zinc-400">
                    {m.proposal.operations.map((o, i) => (
                      <li key={i}>
                        • <span className="text-zinc-200">{o.title}</span> — {o.detail}
                      </li>
                    ))}
                  </ul>
                  <div className="mt-3 flex items-center gap-2">
                    {m.proposal.status === "pending" ? (
                      <>
                        <Button size="sm" onClick={() => approve(m.proposal!.id)}>
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          Approve Proposal
                        </Button>
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={() => reject(m.proposal!.id)}
                        >
                          <XCircle className="h-3.5 w-3.5" />
                          Reject
                        </Button>
                      </>
                    ) : m.proposal.status === "approved" ? (
                      <span className="text-xs text-emerald-400">Approved</span>
                    ) : (
                      <span className="text-xs text-zinc-400">Rejected</span>
                    )}
                  </div>
                </div>
              )}
              {m.executedAction && (
                <div className="mt-3 flex items-center justify-between rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 text-xs">
                  <span className="text-zinc-400">{m.executedAction.summary}</span>
                  <button
                    onClick={() => revertAction(m.executedAction!.id)}
                    className="inline-flex items-center gap-1 font-medium text-amber-300 hover:underline"
                  >
                    <RotateCcw className="h-3 w-3" /> Undo
                  </button>
                </div>
              )}
            </div>
          ))
        )}
      </Card>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          sendPrompt(prompt);
        }}
        className="space-y-2"
      >
        <div className="flex gap-2">
          <input
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            placeholder="Ask NOVA anything about your schedule, assignments, or priorities..."
            className="flex-1 rounded-lg border border-zinc-800 bg-zinc-900 px-3.5 py-2.5 text-sm text-zinc-100 placeholder:text-zinc-500 focus:border-indigo-500 focus:outline-none"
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
            Send
          </Button>
        </div>
        {(voice.listening || voice.interim) && (
          <p className="flex items-center gap-1.5 text-xs text-indigo-300">
            <span className="relative flex h-2 w-2">
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-indigo-400 opacity-75" />
              <span className="relative inline-flex h-2 w-2 rounded-full bg-indigo-500" />
            </span>
            {voice.interim || "Listening… speak now"}
          </p>
        )}
        {voice.error && <p className="text-xs text-rose-400">{voice.error}</p>}
      </form>
    </div>
  );
}
