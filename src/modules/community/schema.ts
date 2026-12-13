import { z } from "zod";

const targetRefinement = (value: {
  group_id?: string;
  room_id?: string;
  friend_id?: string;
}): boolean =>
  [value.group_id, value.room_id, value.friend_id].filter(Boolean).length === 1;

export const sendFriendRequestSchema = z.object({
  user_id: z.string().min(1, "Choose a person to add"),
});

export const respondFriendRequestSchema = z.object({
  action: z.enum(["accept", "decline"]),
});

export const createCommunityGroupSchema = z.object({
  name: z.string().trim().min(2, "Group name is too short").max(80),
  description: z.string().trim().max(500).optional().default(""),
  member_ids: z.array(z.string().min(1)).max(50).optional().default([]),
});

export const updateCommunityGroupSchema = z.object({
  action: z.literal("join"),
});

export const createCommunityRoomSchema = z.object({
  title: z.string().trim().min(3, "Room title is too short").max(120),
  description: z.string().trim().max(500).optional().default(""),
  course_code: z.string().trim().max(24).optional().default(""),
  starts_at: z.string().datetime().optional(),
});

export const updateCommunityRoomSchema = z.object({
  action: z.enum(["join", "leave", "start", "end"]),
});

export const communityMessageSchema = z
  .object({
    group_id: z.string().min(1).optional(),
    room_id: z.string().min(1).optional(),
    friend_id: z.string().min(1).optional(),
    body: z.string().trim().min(1, "Write a message first").max(2000),
  })
  .refine(targetRefinement, {
    message: "Provide exactly one of group_id, room_id, or friend_id",
  });

export const communityMaterialSchema = z
  .object({
    group_id: z.string().min(1).optional(),
    room_id: z.string().min(1).optional(),
    title: z.string().trim().min(2, "Give the material a title").max(120),
    description: z.string().trim().max(500).optional().default(""),
    url: z
      .union([z.string().trim().url("Use a valid link"), z.literal("")])
      .optional()
      .default(""),
  })
  .refine(targetRefinement, {
    message: "Provide exactly one of group_id or room_id",
  });

export type SendFriendRequestInput = z.infer<typeof sendFriendRequestSchema>;
export type RespondFriendRequestInput = z.infer<
  typeof respondFriendRequestSchema
>;
export type CreateCommunityGroupInput = z.infer<
  typeof createCommunityGroupSchema
>;
export type CreateCommunityRoomInput = z.infer<typeof createCommunityRoomSchema>;
export type UpdateCommunityRoomInput = z.infer<
  typeof updateCommunityRoomSchema
>;
export type CommunityMessageInput = z.infer<typeof communityMessageSchema>;
export type CommunityMaterialInput = z.infer<typeof communityMaterialSchema>;

/** Friendship state as seen by the current user. */
export function friendshipStateFor(
  userId: string,
  otherId: string,
  friendships: Array<{
    id: string;
    requester_id: string;
    addressee_id: string;
    status: "pending" | "accepted";
  }>
): {
  state: "self" | "none" | "friends" | "incoming" | "outgoing";
  requestId: string | null;
} {
  if (userId === otherId) return { state: "self", requestId: null };
  const match = friendships.find(
    (friendship) =>
      (friendship.requester_id === userId &&
        friendship.addressee_id === otherId) ||
      (friendship.requester_id === otherId &&
        friendship.addressee_id === userId)
  );
  if (!match) return { state: "none", requestId: null };
  if (match.status === "accepted") {
    return { state: "friends", requestId: null };
  }
  return match.requester_id === userId
    ? { state: "outgoing", requestId: match.id }
    : { state: "incoming", requestId: match.id };
}

export function hasConversationTarget(value: {
  group_id?: string;
  room_id?: string;
  friend_id?: string;
}): boolean {
  return targetRefinement(value);
}
