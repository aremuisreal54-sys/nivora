import type { CommunityRole } from "./types";

export type CallKind = "room" | "group" | "direct";
export type CallMode = "audio" | "video";

export interface CallSlide {
  id: string;
  title: string;
  body: string;
  imageUrl?: string;
}

export interface CallDeck {
  title: string;
  slides: CallSlide[];
  activeIndex: number;
  presenterId: string;
  presenterName: string;
  updatedAt: string;
}

/**
 * Stable, symmetric channel names. Direct calls use both user ids sorted so
 * either person opening the call lands in the same signalling room.
 */
export function callChannelKey(
  kind: CallKind,
  id: string,
  selfId?: string,
  otherId?: string
): string {
  if (kind === "direct") {
    const pair = [selfId ?? "", otherId ?? ""].filter(Boolean).sort();
    return `direct:${pair.join(":") || id}`;
  }
  return `${kind}:${id}`;
}

/** Only a class host or a teacher may present slides; group owners can too. */
export function canPresentCall(
  kind: CallKind,
  role: CommunityRole,
  options: { isHost?: boolean; isOwner?: boolean } = {}
): boolean {
  if (kind === "direct") return false;
  if (role === "teacher") return true;
  return kind === "room" ? Boolean(options.isHost) : Boolean(options.isOwner);
}

export function createStarterDeck(
  title: string,
  presenterId: string,
  presenterName: string,
  now: string = new Date().toISOString()
): CallDeck {
  return {
    title: title.trim() || "Untitled live deck",
    slides: [
      {
        id: "slide-welcome",
        title: "Welcome",
        body: "Set the agenda and show the class what today's session will cover.",
      },
      {
        id: "slide-idea",
        title: "Key idea",
        body: "Add the concept, worked example, or diagram you want to walk through.",
      },
      {
        id: "slide-questions",
        title: "Questions",
        body: "Open the floor for questions and capture follow-ups for the group chat.",
      },
    ],
    activeIndex: 0,
    presenterId,
    presenterName,
    updatedAt: now,
  };
}

export function clampSlideIndex(index: number, total: number): number {
  if (!Number.isFinite(index) || total <= 0) return 0;
  return Math.min(Math.max(Math.round(index), 0), total - 1);
}

export function moveSlide(deck: CallDeck, delta: number): CallDeck {
  return {
    ...deck,
    activeIndex: clampSlideIndex(deck.activeIndex + delta, deck.slides.length),
  };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function cleanString(value: unknown, fallback = ""): string {
  return typeof value === "string" ? value : fallback;
}

/** Validate a deck loaded from storage or received over the wire. */
export function normalizeDeck(value: unknown): CallDeck | null {
  if (!isRecord(value) || !Array.isArray(value.slides)) return null;

  const slides: CallSlide[] = value.slides
    .map((slide, index) => {
      if (!isRecord(slide)) return null;
      const title = cleanString(slide.title).trim();
      if (!title) return null;
      const imageUrl = cleanString(slide.imageUrl).trim();
      return {
        id: cleanString(slide.id) || `slide-${index + 1}`,
        title,
        body: cleanString(slide.body),
        ...(imageUrl ? { imageUrl } : {}),
      };
    })
    .filter((slide): slide is CallSlide => Boolean(slide));

  if (slides.length === 0) return null;

  return {
    title: cleanString(value.title).trim() || "Live deck",
    slides,
    activeIndex: clampSlideIndex(
      typeof value.activeIndex === "number" ? value.activeIndex : 0,
      slides.length
    ),
    presenterId: cleanString(value.presenterId),
    presenterName: cleanString(value.presenterName) || "Presenter",
    updatedAt: cleanString(value.updatedAt),
  };
}
