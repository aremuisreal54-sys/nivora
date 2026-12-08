/**
 * Client-side SSE reader for the NOVA chat endpoint. Streams text deltas into
 * the caller's render callback, then resolves with the authoritative reply.
 */

export interface NovaStreamProposal {
  id: string;
  summary: string;
  status: string;
  operations: { title: string; detail: string }[];
}

export interface NovaStreamResult {
  conversationId: string | null;
  message: string;
  proposal?: NovaStreamProposal;
  executedAction?: { id: string; summary: string };
}

interface NovaDonePayload {
  conversationId?: string;
  message?: string;
  proposal?: NovaStreamProposal;
  executedAction?: { id: string; summary: string };
}

type DeltaHandler = (delta: string, accumulated: string) => void;

export async function consumeNovaStream(
  response: Response,
  onDelta: DeltaHandler
): Promise<NovaStreamResult | null> {
  if (!response.ok || !response.body) return null;

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  let accumulated = "";
  let conversationId: string | null = null;
  let proposal: NovaStreamProposal | undefined;
  let executedAction: NovaStreamResult["executedAction"];

  function handleEvent(event: string, rawData: string) {
    if (!rawData) return;
    let data: unknown;
    try {
      data = JSON.parse(rawData);
    } catch {
      return;
    }

    if (event === "meta") {
      const meta = data as { conversationId?: string };
      if (meta.conversationId) conversationId = meta.conversationId;
      return;
    }

    if (event === "delta") {
      const delta = data as { text?: string };
      if (typeof delta.text === "string") {
        accumulated += delta.text;
        onDelta(delta.text, accumulated);
      }
      return;
    }

    if (event === "proposal") {
      proposal = data as NovaStreamProposal;
      return;
    }

    if (event === "action") {
      executedAction = data as { id: string; summary: string };
      return;
    }

    if (event === "done") {
      const done = data as NovaDonePayload;
      if (done.conversationId) conversationId = done.conversationId;
      if (typeof done.message === "string" && done.message) {
        accumulated = done.message;
      }
      proposal = done.proposal ?? proposal;
      executedAction = done.executedAction ?? executedAction;
      return;
    }

    if (event === "error") {
      const error = data as { message?: string };
      throw new Error(error.message || "NOVA stream failed");
    }
  }

  while (true) {
    const { value, done } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });

    let boundary = buffer.indexOf("\n\n");
    while (boundary >= 0) {
      const block = buffer.slice(0, boundary);
      buffer = buffer.slice(boundary + 2);
      let event = "message";
      const dataLines: string[] = [];
      for (const line of block.split("\n")) {
        if (line.startsWith("event:")) event = line.slice(6).trim();
        else if (line.startsWith("data:")) dataLines.push(line.slice(5).trim());
      }
      handleEvent(event, dataLines.join("\n"));
      boundary = buffer.indexOf("\n\n");
    }
  }

  return { conversationId, message: accumulated, proposal, executedAction };
}
