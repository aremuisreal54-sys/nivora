import { describe, expect, it } from "vitest";
import {
  callChannelKey,
  canPresentCall,
  clampSlideIndex,
  createStarterDeck,
  moveSlide,
  normalizeDeck,
} from "@/modules/community/call";

describe("community call channels", () => {
  it("keeps room and group channels stable", () => {
    expect(callChannelKey("room", "room-1")).toBe("room:room-1");
    expect(callChannelKey("group", "group-1")).toBe("group:group-1");
  });

  it("orders direct-call ids so both people join the same channel", () => {
    expect(callChannelKey("direct", "ignored", "user-b", "user-a")).toBe(
      "direct:user-a:user-b"
    );
    expect(callChannelKey("direct", "ignored", "user-a", "user-b")).toBe(
      "direct:user-a:user-b"
    );
  });
});

describe("community call permissions", () => {
  it("lets teachers and room hosts present slides", () => {
    expect(canPresentCall("room", "teacher", { isHost: false })).toBe(true);
    expect(canPresentCall("room", "student", { isHost: true })).toBe(true);
    expect(canPresentCall("room", "student", { isHost: false })).toBe(false);
  });

  it("lets group owners present but never direct calls", () => {
    expect(canPresentCall("group", "student", { isOwner: true })).toBe(true);
    expect(canPresentCall("group", "student", { isOwner: false })).toBe(false);
    expect(canPresentCall("direct", "teacher", { isHost: true })).toBe(false);
  });
});

describe("community slide decks", () => {
  const createdAt = "2026-12-06T10:00:00.000Z";

  it("creates a starter deck with a presenter and three slides", () => {
    const deck = createStarterDeck(
      "  CS 301 live  ",
      "user-teacher",
      "Dr. Rossi",
      createdAt
    );
    expect(deck.title).toBe("CS 301 live");
    expect(deck.slides).toHaveLength(3);
    expect(deck.presenterId).toBe("user-teacher");
    expect(deck.presenterName).toBe("Dr. Rossi");
    expect(deck.activeIndex).toBe(0);
    expect(deck.updatedAt).toBe(createdAt);
  });

  it("clamps slide movement inside the deck", () => {
    const deck = createStarterDeck("Deck", "t", "Teacher", createdAt);
    expect(clampSlideIndex(-4, deck.slides.length)).toBe(0);
    expect(clampSlideIndex(99, deck.slides.length)).toBe(2);
    expect(moveSlide(deck, 1).activeIndex).toBe(1);
    expect(moveSlide({ ...deck, activeIndex: 2 }, 1).activeIndex).toBe(2);
    expect(moveSlide(deck, -1).activeIndex).toBe(0);
  });

  it("normalizes valid decks and rejects malformed ones", () => {
    const deck = normalizeDeck({
      title: "  Lecture  ",
      slides: [
        { id: "s1", title: " Intro ", body: "Hello" },
        { id: "s2", title: "", body: "Dropped" },
        { title: "Image", imageUrl: "https://example.edu/slide.png" },
      ],
      activeIndex: 9,
      presenterId: "u1",
      presenterName: "Teacher",
      updatedAt: createdAt,
    });

    expect(deck).not.toBeNull();
    expect(deck?.title).toBe("Lecture");
    expect(deck?.slides).toHaveLength(2);
    expect(deck?.slides[0].title).toBe("Intro");
    expect(deck?.slides[1].imageUrl).toBe("https://example.edu/slide.png");
    expect(deck?.activeIndex).toBe(1);

    expect(normalizeDeck(null)).toBeNull();
    expect(normalizeDeck({ slides: [] })).toBeNull();
    expect(normalizeDeck({ slides: [{ title: "  " }] })).toBeNull();
  });
});
