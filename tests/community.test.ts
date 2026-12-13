import { describe, expect, it } from "vitest";
import {
  communityMaterialSchema,
  communityMessageSchema,
  createCommunityGroupSchema,
  createCommunityRoomSchema,
  friendshipStateFor,
  hasConversationTarget,
  updateCommunityRoomSchema,
} from "@/modules/community/schema";

const SELF = "user-self";
const OTHER = "user-other";

describe("community friendships", () => {
  it("reports self, none, and accepted states", () => {
    expect(friendshipStateFor(SELF, SELF, [])).toEqual({
      state: "self",
      requestId: null,
    });
    expect(friendshipStateFor(SELF, OTHER, [])).toEqual({
      state: "none",
      requestId: null,
    });
    expect(
      friendshipStateFor(SELF, OTHER, [
        {
          id: "f-1",
          requester_id: SELF,
          addressee_id: OTHER,
          status: "accepted",
        },
      ])
    ).toEqual({ state: "friends", requestId: null });
  });

  it("distinguishes incoming and outgoing pending requests", () => {
    expect(
      friendshipStateFor(SELF, OTHER, [
        {
          id: "f-out",
          requester_id: SELF,
          addressee_id: OTHER,
          status: "pending",
        },
      ])
    ).toEqual({ state: "outgoing", requestId: "f-out" });

    expect(
      friendshipStateFor(SELF, OTHER, [
        {
          id: "f-in",
          requester_id: OTHER,
          addressee_id: SELF,
          status: "pending",
        },
      ])
    ).toEqual({ state: "incoming", requestId: "f-in" });
  });

  it("matches relationships in either direction", () => {
    expect(
      friendshipStateFor(SELF, OTHER, [
        {
          id: "f-reverse",
          requester_id: OTHER,
          addressee_id: SELF,
          status: "accepted",
        },
      ]).state
    ).toBe("friends");
  });
});

describe("community message and material validation", () => {
  it("requires exactly one conversation target", () => {
    expect(
      communityMessageSchema.safeParse({
        group_id: "g-1",
        body: "Hello",
      }).success
    ).toBe(true);
    expect(
      communityMessageSchema.safeParse({
        room_id: "r-1",
        body: "Hello",
      }).success
    ).toBe(true);
    expect(
      communityMessageSchema.safeParse({
        friend_id: OTHER,
        body: "Hello",
      }).success
    ).toBe(true);
    expect(
      communityMessageSchema.safeParse({
        group_id: "g-1",
        room_id: "r-1",
        body: "Hello",
      }).success
    ).toBe(false);
    expect(
      communityMessageSchema.safeParse({
        friend_id: OTHER,
        room_id: "r-1",
        body: "Hello",
      }).success
    ).toBe(false);
    expect(
      communityMessageSchema.safeParse({ body: "Hello" }).success
    ).toBe(false);
    expect(
      communityMessageSchema.safeParse({ group_id: "g-1", body: "   " })
        .success
    ).toBe(false);
  });

  it("allows material links to be omitted or empty", () => {
    expect(
      communityMaterialSchema.safeParse({
        group_id: "g-1",
        title: "Slides",
      }).success
    ).toBe(true);

    const parsed = communityMaterialSchema.safeParse({
      room_id: "r-1",
      title: "Slides",
      url: "",
    });
    expect(parsed.success).toBe(true);
    if (parsed.success) expect(parsed.data.url).toBe("");

    expect(
      communityMaterialSchema.safeParse({
        room_id: "r-1",
        title: "Slides",
        url: "not-a-url",
      }).success
    ).toBe(false);
  });

  it("provides a shared target helper", () => {
    expect(hasConversationTarget({ group_id: "g" })).toBe(true);
    expect(hasConversationTarget({ room_id: "r" })).toBe(true);
    expect(hasConversationTarget({ friend_id: "f" })).toBe(true);
    expect(hasConversationTarget({})).toBe(false);
    expect(hasConversationTarget({ group_id: "g", room_id: "r" })).toBe(false);
    expect(hasConversationTarget({ group_id: "g", friend_id: "f" })).toBe(false);
  });
});

describe("community group and room forms", () => {
  it("trims group names and defaults description and members", () => {
    const parsed = createCommunityGroupSchema.parse({
      name: "  CS 301 Study Circle  ",
    });
    expect(parsed.name).toBe("CS 301 Study Circle");
    expect(parsed.description).toBe("");
    expect(parsed.member_ids).toEqual([]);
  });

  it("rejects group names that are too short", () => {
    expect(
      createCommunityGroupSchema.safeParse({ name: "A" }).success
    ).toBe(false);
  });

  it("accepts ISO start times for class rooms", () => {
    const parsed = createCommunityRoomSchema.parse({
      title: "Graph Algorithms",
      starts_at: "2026-12-05T14:30:00.000Z",
    });
    expect(parsed.course_code).toBe("");
    expect(parsed.starts_at).toBe("2026-12-05T14:30:00.000Z");
    expect(
      createCommunityRoomSchema.safeParse({
        title: "Graph Algorithms",
        starts_at: "tomorrow",
      }).success
    ).toBe(false);
  });

  it("limits room actions to join, leave, start, and end", () => {
    for (const action of ["join", "leave", "start", "end"]) {
      expect(updateCommunityRoomSchema.safeParse({ action }).success).toBe(true);
    }
    expect(
      updateCommunityRoomSchema.safeParse({ action: "delete" }).success
    ).toBe(false);
  });
});
