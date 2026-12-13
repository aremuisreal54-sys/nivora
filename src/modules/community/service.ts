import { createSupabaseServerClient } from "@/lib/supabase/server";
import { ServiceError } from "@/lib/api/response";
import {
  DATABASE_SETUP_MESSAGE,
  isDatabaseUnavailable,
  type SupabaseLikeError,
} from "@/lib/supabase/errors";
import { demoProfile } from "@/lib/demo-data";
import { getUserProfile } from "@/modules/profile/service";
import {
  demoCommunity,
  newDemoId,
  type DemoGroup,
  type DemoRoom,
} from "./demo";
import { friendshipStateFor } from "./schema";
import type {
  CommunityConversation,
  CommunityGroup,
  CommunityMaterial,
  CommunityMember,
  CommunityMessage,
  CommunityOverview,
  CommunityRole,
  CommunityRoom,
  FriendState,
  GroupMemberRole,
  RoomStatus,
} from "./types";

const SELF_ID = "demo-user";
const ROOM_ORDER: Record<RoomStatus, number> = {
  live: 0,
  scheduled: 1,
  ended: 2,
};

function ownName(fallback = "You"): string {
  return demoProfile.full_name?.trim() || fallback;
}

function demoPeer(userId: string) {
  return demoCommunity.peers.find((peer) => peer.user_id === userId) ?? null;
}

function demoName(userId: string): string {
  if (userId === SELF_ID) return ownName();
  return demoPeer(userId)?.full_name ?? "NIVORA member";
}

function demoRoleOf(userId: string): CommunityRole {
  if (userId === SELF_ID) return demoProfile.role;
  return demoPeer(userId)?.role ?? "student";
}

function demoHeadline(userId: string): string | null {
  if (userId === SELF_ID) {
    return demoProfile.role === "teacher"
      ? "Teacher · sharing classes and materials"
      : "Student · building a study network";
  }
  return demoPeer(userId)?.headline ?? null;
}

function demoFriendshipState(otherId: string): {
  state: FriendState;
  requestId: string | null;
} {
  return friendshipStateFor(SELF_ID, otherId, demoCommunity.friendships);
}

function demoIsAcceptedFriend(userId: string, otherId: string): boolean {
  if (userId === otherId) return false;
  return demoCommunity.friendships.some(
    (friendship) =>
      friendship.status === "accepted" &&
      ((friendship.requester_id === userId &&
        friendship.addressee_id === otherId) ||
        (friendship.requester_id === otherId &&
          friendship.addressee_id === userId))
  );
}

function toDemoMember(userId: string): CommunityMember | null {
  const isSelf = userId === SELF_ID;
  const peer = demoPeer(userId);
  if (!isSelf && !peer) return null;
  const friendship = demoFriendshipState(userId);

  return {
    user_id: userId,
    full_name: isSelf ? ownName() : peer!.full_name,
    avatar_url: isSelf ? demoProfile.avatar_url : peer!.avatar_url,
    role: demoRoleOf(userId),
    headline: demoHeadline(userId),
    is_self: isSelf,
    friend_state: friendship.state,
    friend_request_id: friendship.requestId,
  };
}

function demoGroupRecord(group: DemoGroup): CommunityGroup {
  const members = demoCommunity.groupMembers.filter(
    (member) => member.group_id === group.id
  );
  const mine = members.find((member) => member.user_id === SELF_ID);
  return {
    id: group.id,
    name: group.name,
    description: group.description,
    owner_id: group.owner_id,
    owner_name: demoName(group.owner_id),
    member_count: members.length,
    is_member: Boolean(mine),
    member_role: (mine?.role as GroupMemberRole | undefined) ?? null,
    created_at: group.created_at,
  };
}

function demoRoomRecord(room: DemoRoom): CommunityRoom {
  const participants = demoCommunity.roomParticipants.filter(
    (participant) => participant.room_id === room.id
  );
  return {
    id: room.id,
    host_id: room.host_id,
    host_name: demoName(room.host_id),
    title: room.title,
    description: room.description,
    course_code: room.course_code,
    status: room.status,
    starts_at: room.starts_at,
    participant_count: participants.length,
    is_participant: participants.some(
      (participant) => participant.user_id === SELF_ID
    ),
    is_host: room.host_id === SELF_ID,
    created_at: room.created_at,
  };
}

function demoMessageRecord(message: {
  id: string;
  sender_id: string;
  group_id: string | null;
  room_id: string | null;
  direct_user_id: string | null;
  body: string;
  created_at: string;
}): CommunityMessage {
  return {
    ...message,
    sender_name: demoName(message.sender_id),
    is_self: message.sender_id === SELF_ID,
  };
}

function demoMaterialRecord(material: {
  id: string;
  owner_id: string;
  group_id: string | null;
  room_id: string | null;
  title: string;
  description: string;
  url: string | null;
  created_at: string;
}): CommunityMaterial {
  return {
    ...material,
    owner_name: demoName(material.owner_id),
  };
}

function demoConversationMembers(
  userIds: string[]
): CommunityConversation["members"] {
  return userIds
    .map((userId) => {
      const member = toDemoMember(userId);
      if (!member) return null;
      return {
        user_id: member.user_id,
        full_name: member.full_name,
        avatar_url: member.avatar_url,
        role: member.role,
        is_self: member.is_self,
      };
    })
    .filter((member): member is CommunityConversation["members"][number] =>
      Boolean(member)
    );
}

function demoOverview(): CommunityOverview {
  const members = demoCommunity.peers
    .map((peer) => toDemoMember(peer.user_id))
    .filter((member): member is CommunityMember => Boolean(member));

  const accepted = demoCommunity.friendships.filter(
    (friendship) =>
      friendship.status === "accepted" &&
      (friendship.requester_id === SELF_ID ||
        friendship.addressee_id === SELF_ID)
  );
  const friends = accepted
    .map((friendship) =>
      toDemoMember(
        friendship.requester_id === SELF_ID
          ? friendship.addressee_id
          : friendship.requester_id
      )
    )
    .filter((member): member is CommunityMember => Boolean(member));

  const incoming = demoCommunity.friendships
    .filter(
      (friendship) =>
        friendship.status === "pending" &&
        friendship.addressee_id === SELF_ID
    )
    .map((friendship) => ({
      id: friendship.id,
      member: toDemoMember(friendship.requester_id)!,
      created_at: friendship.created_at,
    }))
    .filter((request) => Boolean(request.member));

  const outgoing = demoCommunity.friendships
    .filter(
      (friendship) =>
        friendship.status === "pending" &&
        friendship.requester_id === SELF_ID
    )
    .map((friendship) => ({
      id: friendship.id,
      member: toDemoMember(friendship.addressee_id)!,
      created_at: friendship.created_at,
    }))
    .filter((request) => Boolean(request.member));

  const groups = demoCommunity.groups
    .map(demoGroupRecord)
    .sort((a, b) => b.created_at.localeCompare(a.created_at));

  const rooms = demoCommunity.rooms
    .map(demoRoomRecord)
    .sort((a, b) => {
      const status = ROOM_ORDER[a.status] - ROOM_ORDER[b.status];
      return status !== 0 ? status : b.starts_at.localeCompare(a.starts_at);
    });

  return {
    role: demoProfile.role,
    demo: true,
    members,
    friends,
    incoming_requests: incoming,
    outgoing_requests: outgoing,
    groups,
    rooms,
    stats: {
      friends: friends.length,
      groups: groups.filter((group) => group.is_member).length,
      live_rooms: rooms.filter((room) => room.status === "live").length,
      members: members.length + 1,
    },
  };
}

function communityTableError(error: string | SupabaseLikeError): Error {
  const code = typeof error === "string" ? null : error.code ?? null;
  const message = typeof error === "string" ? error : error.message ?? "";

  if (code === "42703" || /42703/.test(message)) {
    return new ServiceError("SETUP_REQUIRED", DATABASE_SETUP_MESSAGE, 503);
  }
  if (code === "42P01" || /42P01/.test(message)) {
    return new ServiceError("SETUP_REQUIRED", DATABASE_SETUP_MESSAGE, 503);
  }
  // Surface unprovisioned grants/tables as a setup state (503) rather than a 500.
  if (isDatabaseUnavailable({ code, message })) {
    return new ServiceError("SETUP_REQUIRED", DATABASE_SETUP_MESSAGE, 503);
  }
  return new Error(message || "Community request failed.");
}

/* -------------------------------------------------------------------------- */
/* Supabase helpers                                                           */
/* -------------------------------------------------------------------------- */

interface ProfileRow {
  id: string;
  full_name: string | null;
  avatar_url: string | null;
  role: CommunityRole | null;
}

interface FriendshipRow {
  id: string;
  requester_id: string;
  addressee_id: string;
  status: "pending" | "accepted";
  created_at: string;
}

interface GroupRow {
  id: string;
  name: string;
  description: string | null;
  owner_id: string;
  created_at: string;
}

interface GroupMemberRow {
  group_id: string;
  user_id: string;
  role: GroupMemberRole;
}

interface RoomRow {
  id: string;
  host_id: string;
  title: string;
  description: string | null;
  course_code: string | null;
  status: RoomStatus;
  starts_at: string;
  created_at: string;
}

interface RoomParticipantRow {
  room_id: string;
  user_id: string;
}

interface MessageRow {
  id: string;
  sender_id: string;
  group_id: string | null;
  room_id: string | null;
  direct_user_id: string | null;
  body: string;
  created_at: string;
}

interface MaterialRow {
  id: string;
  owner_id: string;
  group_id: string | null;
  room_id: string | null;
  title: string;
  description: string | null;
  url: string | null;
  created_at: string;
}

function profileName(
  id: string,
  userId: string,
  selfName: string,
  profiles: Map<string, ProfileRow>
): string {
  if (id === userId) return selfName;
  return profiles.get(id)?.full_name?.trim() || "NIVORA member";
}

function profileRole(
  id: string,
  userId: string,
  selfRole: CommunityRole,
  profiles: Map<string, ProfileRow>
): CommunityRole {
  if (id === userId) return selfRole;
  return (profiles.get(id)?.role as CommunityRole) ?? "student";
}

function profileHeadline(role: CommunityRole): string {
  return role === "teacher"
    ? "Teacher · sharing classes and materials"
    : "Student · building a study network";
}

function toSupabaseMember(
  profile: ProfileRow | undefined,
  userId: string,
  selfName: string,
  selfRole: CommunityRole,
  friendship: FriendshipRow | undefined
): CommunityMember | null {
  if (!profile) return null;
  const role = (profile.role as CommunityRole) ?? "student";
  const { state, requestId } = friendshipStateFor(
    userId,
    profile.id,
    friendship ? [friendship] : []
  );
  return {
    user_id: profile.id,
    full_name: profile.full_name?.trim() || "NIVORA member",
    avatar_url: profile.avatar_url,
    role,
    headline: profileHeadline(role),
    is_self: profile.id === userId,
    friend_state: state,
    friend_request_id: requestId,
  };
}

async function requireProfileRole(userId: string): Promise<CommunityRole> {
  const profile = await getUserProfile(userId);
  return profile.role;
}

/* -------------------------------------------------------------------------- */
/* Public service                                                             */
/* -------------------------------------------------------------------------- */

export async function getCommunityOverview(
  userId: string
): Promise<CommunityOverview> {
  const supabase = await createSupabaseServerClient();
  if (!supabase) return demoOverview();

  const profile = await getUserProfile(userId);
  const selfRole = profile.role;
  const selfName = profile.full_name?.trim() || "You";

  const [
    profilesResult,
    friendshipsResult,
    groupsResult,
    groupMembersResult,
    roomsResult,
    participantsResult,
  ] = await Promise.all([
    supabase
      .from("profiles")
      .select("id, full_name, avatar_url, role")
      .neq("id", userId),
    supabase
      .from("community_friendships")
      .select("id, requester_id, addressee_id, status, created_at")
      .or(`requester_id.eq.${userId},addressee_id.eq.${userId}`),
    supabase.from("community_groups").select("*"),
    supabase.from("community_group_members").select("group_id, user_id, role"),
    supabase.from("community_rooms").select("*"),
    supabase
      .from("community_room_participants")
      .select("room_id, user_id"),
  ]);

  for (const result of [
    profilesResult,
    friendshipsResult,
    groupsResult,
    groupMembersResult,
    roomsResult,
    participantsResult,
  ]) {
    if (result.error) throw communityTableError(result.error);
  }

  const profiles = (profilesResult.data ?? []) as ProfileRow[];
  const profileMap = new Map(profiles.map((row) => [row.id, row]));
  const friendships = (friendshipsResult.data ?? []) as FriendshipRow[];
  const groups = (groupsResult.data ?? []) as GroupRow[];
  const groupMembers = (groupMembersResult.data ?? []) as GroupMemberRow[];
  const rooms = (roomsResult.data ?? []) as RoomRow[];
  const participants = (participantsResult.data ??
    []) as RoomParticipantRow[];

  function friendshipFor(otherId: string): FriendshipRow | undefined {
    return friendships.find(
      (friendship) =>
        (friendship.requester_id === userId &&
          friendship.addressee_id === otherId) ||
        (friendship.requester_id === otherId &&
          friendship.addressee_id === userId)
    );
  }

  const members = profiles
    .map((row) =>
      toSupabaseMember(
        row,
        userId,
        selfName,
        selfRole,
        friendshipFor(row.id)
      )
    )
    .filter((member): member is CommunityMember => Boolean(member));

  const friends = friendships
    .filter((friendship) => friendship.status === "accepted")
    .map((friendship) => {
      const otherId =
        friendship.requester_id === userId
          ? friendship.addressee_id
          : friendship.requester_id;
      return toSupabaseMember(
        profileMap.get(otherId),
        userId,
        selfName,
        selfRole,
        friendship
      );
    })
    .filter((member): member is CommunityMember => Boolean(member));

  const incoming = friendships
    .filter(
      (friendship) =>
        friendship.status === "pending" &&
        friendship.addressee_id === userId
    )
    .map((friendship) => ({
      id: friendship.id,
      member: toSupabaseMember(
        profileMap.get(friendship.requester_id),
        userId,
        selfName,
        selfRole,
        friendship
      )!,
      created_at: friendship.created_at,
    }))
    .filter((request) => Boolean(request.member));

  const outgoing = friendships
    .filter(
      (friendship) =>
        friendship.status === "pending" && friendship.requester_id === userId
    )
    .map((friendship) => ({
      id: friendship.id,
      member: toSupabaseMember(
        profileMap.get(friendship.addressee_id),
        userId,
        selfName,
        selfRole,
        friendship
      )!,
      created_at: friendship.created_at,
    }))
    .filter((request) => Boolean(request.member));

  const groupModels: CommunityGroup[] = groups
    .map((group) => {
      const groupMemberRows = groupMembers.filter(
        (member) => member.group_id === group.id
      );
      const mine = groupMemberRows.find((member) => member.user_id === userId);
      return {
        id: group.id,
        name: group.name,
        description: group.description ?? "",
        owner_id: group.owner_id,
        owner_name: profileName(group.owner_id, userId, selfName, profileMap),
        member_count: groupMemberRows.length,
        is_member: Boolean(mine),
        member_role: mine?.role ?? null,
        created_at: group.created_at,
      };
    })
    .sort((a, b) => b.created_at.localeCompare(a.created_at));

  const roomModels: CommunityRoom[] = rooms
    .map((room) => {
      const roomParticipantRows = participants.filter(
        (participant) => participant.room_id === room.id
      );
      return {
        id: room.id,
        host_id: room.host_id,
        host_name: profileName(room.host_id, userId, selfName, profileMap),
        title: room.title,
        description: room.description ?? "",
        course_code: room.course_code ?? "",
        status: room.status,
        starts_at: room.starts_at,
        participant_count: roomParticipantRows.length,
        is_participant: roomParticipantRows.some(
          (participant) => participant.user_id === userId
        ),
        is_host: room.host_id === userId,
        created_at: room.created_at,
      };
    })
    .sort((a, b) => {
      const status = ROOM_ORDER[a.status] - ROOM_ORDER[b.status];
      return status !== 0 ? status : b.starts_at.localeCompare(a.starts_at);
    });

  return {
    role: selfRole,
    demo: false,
    members,
    friends,
    incoming_requests: incoming,
    outgoing_requests: outgoing,
    groups: groupModels,
    rooms: roomModels,
    stats: {
      friends: friends.length,
      groups: groupModels.filter((group) => group.is_member).length,
      live_rooms: roomModels.filter((room) => room.status === "live").length,
      members: members.length + 1,
    },
  };
}

export async function getCommunityConversation(
  userId: string,
  target: { groupId?: string; roomId?: string; friendId?: string }
): Promise<CommunityConversation | null> {
  const supabase = await createSupabaseServerClient();
  if (!supabase) return demoConversation(target);

  const profile = await getUserProfile(userId);
  const selfName = profile.full_name?.trim() || "You";
  const selfRole = profile.role;

  if (target.friendId) {
    if (!(await isAcceptedFriend(supabase, userId, target.friendId))) {
      return null;
    }

    const [messagesResult, profileMap] = await Promise.all([
      supabase
        .from("community_messages")
        .select("*")
        .in("sender_id", [userId, target.friendId])
        .in("direct_user_id", [userId, target.friendId])
        .order("created_at", { ascending: true })
        .limit(200),
      loadProfiles(supabase, [userId, target.friendId]),
    ]);
    if (messagesResult.error) throw communityTableError(messagesResult.error);

    const messageRows = ((messagesResult.data ?? []) as MessageRow[]).filter(
      (row) =>
        row.direct_user_id &&
        ((row.sender_id === userId &&
          row.direct_user_id === target.friendId) ||
          (row.sender_id === target.friendId &&
            row.direct_user_id === userId))
    );
    const peer = {
      user_id: target.friendId,
      full_name: profileName(
        target.friendId,
        userId,
        selfName,
        profileMap
      ),
      avatar_url: profileMap.get(target.friendId)?.avatar_url ?? null,
      role: profileRole(target.friendId, userId, selfRole, profileMap),
      is_self: false,
    };
    const selfMember = {
      user_id: userId,
      full_name: selfName,
      avatar_url: profileMap.get(userId)?.avatar_url ?? null,
      role: selfRole,
      is_self: true,
    };

    return {
      group: null,
      room: null,
      peer,
      members: [selfMember, peer],
      messages: messageRows.map((row) => ({
        ...row,
        sender_name: profileName(row.sender_id, userId, selfName, profileMap),
        is_self: row.sender_id === userId,
      })),
      materials: [],
    };
  }

  if (target.groupId) {
    const { data: group, error } = await supabase
      .from("community_groups")
      .select("*")
      .eq("id", target.groupId)
      .maybeSingle();
    if (error) throw communityTableError(error);
    if (!group) return null;

    const [membersResult, messagesResult, materialsResult] = await Promise.all([
      supabase
        .from("community_group_members")
        .select("group_id, user_id, role")
        .eq("group_id", target.groupId),
      supabase
        .from("community_messages")
        .select("*")
        .eq("group_id", target.groupId)
        .order("created_at", { ascending: true })
        .limit(200),
      supabase
        .from("community_materials")
        .select("*")
        .eq("group_id", target.groupId)
        .order("created_at", { ascending: false }),
    ]);

    for (const result of [membersResult, messagesResult, materialsResult]) {
      if (result.error) throw communityTableError(result.error);
    }

    const memberRows = (membersResult.data ?? []) as GroupMemberRow[];
    const messageRows = (messagesResult.data ?? []) as MessageRow[];
    const materialRows = (materialsResult.data ?? []) as MaterialRow[];
    const memberIds = Array.from(
      new Set([
        ...memberRows.map((row) => row.user_id),
        ...messageRows.map((row) => row.sender_id),
        ...materialRows.map((row) => row.owner_id),
      ])
    );
    const profileMap = await loadProfiles(supabase, memberIds);
    const mine = memberRows.find((row) => row.user_id === userId);
    const groupMemberRows = memberRows;

    return {
      group: {
        id: group.id,
        name: group.name,
        description: group.description ?? "",
        owner_id: group.owner_id,
        owner_name: profileName(group.owner_id, userId, selfName, profileMap),
        member_count: groupMemberRows.length,
        is_member: Boolean(mine),
        member_role: mine?.role ?? null,
        created_at: group.created_at,
      },
      room: null,
      peer: null,
      members: memberRows.map((row) => ({
        user_id: row.user_id,
        full_name: profileName(row.user_id, userId, selfName, profileMap),
        avatar_url: profileMap.get(row.user_id)?.avatar_url ?? null,
        role: profileRole(row.user_id, userId, selfRole, profileMap),
        is_self: row.user_id === userId,
      })),
      messages: mine
        ? messageRows.map((row) => ({
            ...row,
            sender_name: profileName(
              row.sender_id,
              userId,
              selfName,
              profileMap
            ),
            is_self: row.sender_id === userId,
          }))
        : [],
      materials: mine
        ? materialRows.map((row) => ({
            id: row.id,
            owner_id: row.owner_id,
            owner_name: profileName(row.owner_id, userId, selfName, profileMap),
            group_id: row.group_id,
            room_id: row.room_id,
            title: row.title,
            description: row.description ?? "",
            url: row.url,
            created_at: row.created_at,
          }))
        : [],
    };
  }

  if (!target.roomId) return null;

  const { data: room, error } = await supabase
    .from("community_rooms")
    .select("*")
    .eq("id", target.roomId)
    .maybeSingle();
  if (error) throw communityTableError(error);
  if (!room) return null;

  const [participantsResult, messagesResult, materialsResult] =
    await Promise.all([
      supabase
        .from("community_room_participants")
        .select("room_id, user_id")
        .eq("room_id", target.roomId),
      supabase
        .from("community_messages")
        .select("*")
        .eq("room_id", target.roomId)
        .order("created_at", { ascending: true })
        .limit(200),
      supabase
        .from("community_materials")
        .select("*")
        .eq("room_id", target.roomId)
        .order("created_at", { ascending: false }),
    ]);

  for (const result of [participantsResult, messagesResult, materialsResult]) {
    if (result.error) throw communityTableError(result.error);
  }

  const participantRows = (participantsResult.data ??
    []) as RoomParticipantRow[];
  const messageRows = (messagesResult.data ?? []) as MessageRow[];
  const materialRows = (materialsResult.data ?? []) as MaterialRow[];
  const memberIds = Array.from(
    new Set([
      ...participantRows.map((row) => row.user_id),
      ...messageRows.map((row) => row.sender_id),
      ...materialRows.map((row) => row.owner_id),
    ])
  );
  const profileMap = await loadProfiles(supabase, memberIds);
  const isParticipant = participantRows.some((row) => row.user_id === userId);

  return {
    group: null,
    room: {
      id: room.id,
      host_id: room.host_id,
      host_name: profileName(room.host_id, userId, selfName, profileMap),
      title: room.title,
      description: room.description ?? "",
      course_code: room.course_code ?? "",
      status: room.status,
      starts_at: room.starts_at,
      participant_count: participantRows.length,
      is_participant: isParticipant,
      is_host: room.host_id === userId,
      created_at: room.created_at,
    },
    peer: null,
    members: participantRows.map((row) => ({
      user_id: row.user_id,
      full_name: profileName(row.user_id, userId, selfName, profileMap),
      avatar_url: profileMap.get(row.user_id)?.avatar_url ?? null,
      role: profileRole(row.user_id, userId, selfRole, profileMap),
      is_self: row.user_id === userId,
    })),
    messages: isParticipant
      ? messageRows.map((row) => ({
          ...row,
          sender_name: profileName(row.sender_id, userId, selfName, profileMap),
          is_self: row.sender_id === userId,
        }))
      : [],
    materials: materialRows.map((row) => ({
      id: row.id,
      owner_id: row.owner_id,
      owner_name: profileName(row.owner_id, userId, selfName, profileMap),
      group_id: row.group_id,
      room_id: row.room_id,
      title: row.title,
      description: row.description ?? "",
      url: row.url,
      created_at: row.created_at,
    })),
  };
}

function demoConversation(target: {
  groupId?: string;
  roomId?: string;
  friendId?: string;
}): CommunityConversation | null {
  if (target.friendId) {
    if (!demoIsAcceptedFriend(SELF_ID, target.friendId)) return null;
    const members = demoConversationMembers([SELF_ID, target.friendId]);
    const peer = members.find((member) => !member.is_self) ?? null;
    return {
      group: null,
      room: null,
      peer,
      members,
      messages: demoCommunity.messages
        .filter(
          (message) =>
            message.direct_user_id &&
            ((message.sender_id === SELF_ID &&
              message.direct_user_id === target.friendId) ||
              (message.sender_id === target.friendId &&
                message.direct_user_id === SELF_ID))
        )
        .sort((a, b) => a.created_at.localeCompare(b.created_at))
        .map(demoMessageRecord),
      materials: [],
    };
  }

  if (target.groupId) {
    const group = demoCommunity.groups.find(
      (item) => item.id === target.groupId
    );
    if (!group) return null;
    const members = demoCommunity.groupMembers.filter(
      (member) => member.group_id === group.id
    );
    const isMember = members.some((member) => member.user_id === SELF_ID);
    return {
      group: demoGroupRecord(group),
      room: null,
      peer: null,
      members: demoConversationMembers(
        members.map((member) => member.user_id)
      ),
      messages: isMember
        ? demoCommunity.messages
            .filter((message) => message.group_id === group.id)
            .sort((a, b) => a.created_at.localeCompare(b.created_at))
            .map(demoMessageRecord)
        : [],
      materials: demoCommunity.materials
        .filter((material) => material.group_id === group.id)
        .sort((a, b) => b.created_at.localeCompare(a.created_at))
        .map(demoMaterialRecord),
    };
  }

  if (!target.roomId) return null;
  const room = demoCommunity.rooms.find((item) => item.id === target.roomId);
  if (!room) return null;
  const participants = demoCommunity.roomParticipants.filter(
    (participant) => participant.room_id === room.id
  );
  const isParticipant = participants.some(
    (participant) => participant.user_id === SELF_ID
  );
  return {
    group: null,
    room: demoRoomRecord(room),
    peer: null,
    members: demoConversationMembers(
      participants.map((participant) => participant.user_id)
    ),
    messages: isParticipant
      ? demoCommunity.messages
          .filter((message) => message.room_id === room.id)
          .sort((a, b) => a.created_at.localeCompare(b.created_at))
          .map(demoMessageRecord)
      : [],
    materials: demoCommunity.materials
      .filter((material) => material.room_id === room.id)
      .sort((a, b) => b.created_at.localeCompare(a.created_at))
      .map(demoMaterialRecord),
  };
}

async function loadProfiles(
  supabase: NonNullable<Awaited<ReturnType<typeof createSupabaseServerClient>>>,
  ids: string[]
): Promise<Map<string, ProfileRow>> {
  if (ids.length === 0) return new Map();
  const { data, error } = await supabase
    .from("profiles")
    .select("id, full_name, avatar_url, role")
    .in("id", ids);
  if (error) throw communityTableError(error);
  return new Map(
    ((data ?? []) as ProfileRow[]).map((row) => [row.id, row])
  );
}

async function isAcceptedFriend(
  supabase: NonNullable<
    Awaited<ReturnType<typeof createSupabaseServerClient>>
  >,
  userId: string,
  otherId: string
): Promise<boolean> {
  if (userId === otherId) return false;
  const [forward, backward] = await Promise.all([
    supabase
      .from("community_friendships")
      .select("id, status")
      .eq("requester_id", userId)
      .eq("addressee_id", otherId)
      .eq("status", "accepted")
      .maybeSingle(),
    supabase
      .from("community_friendships")
      .select("id, status")
      .eq("requester_id", otherId)
      .eq("addressee_id", userId)
      .eq("status", "accepted")
      .maybeSingle(),
  ]);
  if (forward.error) throw communityTableError(forward.error);
  if (backward.error) throw communityTableError(backward.error);
  return Boolean(forward.data || backward.data);
}

async function requireAcceptedFriend(
  supabase: NonNullable<
    Awaited<ReturnType<typeof createSupabaseServerClient>>
  >,
  userId: string,
  friendId: string
): Promise<void> {
  if (!(await isAcceptedFriend(supabase, userId, friendId))) {
    throw new ServiceError(
      "FORBIDDEN",
      "Direct messages are only available between accepted friends.",
      403
    );
  }
}

export interface CallAuthorization {
  allowed: boolean;
  reason: string | null;
  can_present: boolean;
}

/**
 * Server-side gate for Community calls. The client still does the WebRTC
 * negotiation, but a call overlay cannot be opened unless the caller is an
 * accepted friend (direct) or a member/participant/host (group/room).
 */
export async function authorizeCommunityCall(
  userId: string,
  target: { kind: "group" | "room" | "direct"; id: string }
): Promise<CallAuthorization> {
  const supabase = await createSupabaseServerClient();
  const profile = await getUserProfile(userId);
  const isTeacher = profile.role === "teacher";

  if (!supabase) {
    if (target.kind === "direct") {
      const allowed = demoIsAcceptedFriend(userId, target.id);
      return {
        allowed,
        reason: allowed
          ? null
          : "Direct calls are only available between accepted friends.",
        can_present: false,
      };
    }
    if (target.kind === "group") {
      const group = demoCommunity.groups.find((item) => item.id === target.id);
      if (!group) return { allowed: false, reason: "Group not found.", can_present: false };
      const isMember = demoCommunity.groupMembers.some(
        (member) => member.group_id === group.id && member.user_id === userId
      );
      const allowed = isMember || group.owner_id === userId;
      return {
        allowed,
        reason: allowed ? null : "Join this group before starting a call.",
        can_present:
          allowed &&
          (isTeacher ||
            group.owner_id === userId ||
            Boolean(
              demoCommunity.groupMembers.find(
                (member) =>
                  member.group_id === group.id &&
                  member.user_id === userId &&
                  member.role === "owner"
              )
            )),
      };
    }
    const room = demoCommunity.rooms.find((item) => item.id === target.id);
    if (!room) return { allowed: false, reason: "Class room not found.", can_present: false };
    if (room.status === "ended") {
      return { allowed: false, reason: "This room has ended.", can_present: false };
    }
    const isParticipant = demoCommunity.roomParticipants.some(
      (participant) =>
        participant.room_id === room.id && participant.user_id === userId
    );
    const allowed = isParticipant || room.host_id === userId;
    return {
      allowed,
      reason: allowed ? null : "Join this room before starting a call.",
      can_present: allowed && (isTeacher || room.host_id === userId),
    };
  }

  if (target.kind === "direct") {
    const allowed = await isAcceptedFriend(supabase, userId, target.id);
    return {
      allowed,
      reason: allowed
        ? null
        : "Direct calls are only available between accepted friends.",
      can_present: false,
    };
  }

  if (target.kind === "group") {
    const [groupResult, memberResult] = await Promise.all([
      supabase
        .from("community_groups")
        .select("owner_id")
        .eq("id", target.id)
        .maybeSingle(),
      supabase
        .from("community_group_members")
        .select("role")
        .eq("group_id", target.id)
        .eq("user_id", userId)
        .maybeSingle(),
    ]);
    if (groupResult.error) throw communityTableError(groupResult.error);
    if (memberResult.error) throw communityTableError(memberResult.error);
    if (!groupResult.data) {
      return { allowed: false, reason: "Group not found.", can_present: false };
    }
    const isOwner =
      groupResult.data.owner_id === userId || memberResult.data?.role === "owner";
    const allowed = Boolean(memberResult.data) || isOwner;
    return {
      allowed,
      reason: allowed ? null : "Join this group before starting a call.",
      can_present: allowed && (isTeacher || isOwner),
    };
  }

  const [roomResult, participantResult] = await Promise.all([
    supabase
      .from("community_rooms")
      .select("host_id, status")
      .eq("id", target.id)
      .maybeSingle(),
    supabase
      .from("community_room_participants")
      .select("user_id")
      .eq("room_id", target.id)
      .eq("user_id", userId)
      .maybeSingle(),
  ]);
  if (roomResult.error) throw communityTableError(roomResult.error);
  if (participantResult.error) throw communityTableError(participantResult.error);
  if (!roomResult.data) {
    return { allowed: false, reason: "Class room not found.", can_present: false };
  }
  if (roomResult.data.status === "ended") {
    return { allowed: false, reason: "This room has ended.", can_present: false };
  }
  const isHost = roomResult.data.host_id === userId;
  const allowed = isHost || Boolean(participantResult.data);
  return {
    allowed,
    reason: allowed ? null : "Join this room before starting a call.",
    can_present: allowed && (isTeacher || isHost),
  };
}

export async function sendCommunityFriendRequest(
  userId: string,
  targetId: string
): Promise<void> {
  if (userId === targetId) {
    throw new ServiceError("BAD_REQUEST", "You cannot add yourself.");
  }

  const supabase = await createSupabaseServerClient();
  if (!supabase) {
    const existing = demoCommunity.friendships.find(
      (friendship) =>
        (friendship.requester_id === userId &&
          friendship.addressee_id === targetId) ||
        (friendship.requester_id === targetId &&
          friendship.addressee_id === userId)
    );
    if (existing) {
      throw new ServiceError(
        "CONFLICT_DETECTED",
        existing.status === "accepted"
          ? "You are already friends."
          : "A friend request already exists.",
        409
      );
    }
    demoCommunity.friendships.push({
      id: newDemoId("friend"),
      requester_id: userId,
      addressee_id: targetId,
      status: "pending",
      created_at: new Date().toISOString(),
    });
    return;
  }

  const [forward, backward] = await Promise.all([
    supabase
      .from("community_friendships")
      .select("id, status")
      .eq("requester_id", userId)
      .eq("addressee_id", targetId)
      .maybeSingle(),
    supabase
      .from("community_friendships")
      .select("id, status")
      .eq("requester_id", targetId)
      .eq("addressee_id", userId)
      .maybeSingle(),
  ]);
  if (forward.error) throw communityTableError(forward.error);
  if (backward.error) throw communityTableError(backward.error);
  if (forward.data || backward.data) {
    throw new ServiceError(
      "CONFLICT_DETECTED",
      "A friendship or request already exists.",
      409
    );
  }

  const { error } = await supabase.from("community_friendships").insert({
    requester_id: userId,
    addressee_id: targetId,
    status: "pending",
  });
  if (error) throw communityTableError(error);
}

export async function respondToCommunityFriendRequest(
  userId: string,
  requestId: string,
  action: "accept" | "decline"
): Promise<void> {
  const supabase = await createSupabaseServerClient();
  if (!supabase) {
    const index = demoCommunity.friendships.findIndex(
      (friendship) =>
        friendship.id === requestId &&
        friendship.addressee_id === userId &&
        friendship.status === "pending"
    );
    if (index < 0) {
      throw new ServiceError("NOT_FOUND", "Friend request not found.", 404);
    }
    if (action === "accept") {
      demoCommunity.friendships[index].status = "accepted";
    } else {
      demoCommunity.friendships.splice(index, 1);
    }
    return;
  }

  const { data, error } = await supabase
    .from("community_friendships")
    .select("id, addressee_id, status")
    .eq("id", requestId)
    .maybeSingle();
  if (error) throw communityTableError(error);
  if (!data || data.addressee_id !== userId || data.status !== "pending") {
    throw new ServiceError("NOT_FOUND", "Friend request not found.", 404);
  }

  if (action === "accept") {
    const { error: updateError } = await supabase
      .from("community_friendships")
      .update({ status: "accepted" })
      .eq("id", requestId);
    if (updateError) throw communityTableError(updateError);
  } else {
    const { error: deleteError } = await supabase
      .from("community_friendships")
      .delete()
      .eq("id", requestId);
    if (deleteError) throw communityTableError(deleteError);
  }
}

export async function createCommunityGroup(
  userId: string,
  input: {
    name: string;
    description?: string;
    member_ids?: string[];
  }
): Promise<string> {
  const supabase = await createSupabaseServerClient();
  if (!supabase) {
    const id = newDemoId("group");
    const createdAt = new Date().toISOString();
    demoCommunity.groups.push({
      id,
      name: input.name,
      description: input.description ?? "",
      owner_id: userId,
      created_at: createdAt,
    });
    demoCommunity.groupMembers.push({
      group_id: id,
      user_id: userId,
      role: "owner",
      joined_at: createdAt,
    });
    for (const memberId of input.member_ids ?? []) {
      if (memberId === userId) continue;
      if (
        demoCommunity.groupMembers.some(
          (member) => member.group_id === id && member.user_id === memberId
        )
      ) {
        continue;
      }
      demoCommunity.groupMembers.push({
        group_id: id,
        user_id: memberId,
        role: "member",
        joined_at: createdAt,
      });
    }
    return id;
  }

  const { data, error } = await supabase
    .from("community_groups")
    .insert({
      name: input.name,
      description: input.description ?? "",
      owner_id: userId,
    })
    .select("id")
    .single();
  if (error) throw communityTableError(error);

  const memberIds = Array.from(
    new Set([userId, ...(input.member_ids ?? [])])
  ).filter(Boolean);
  const { error: memberError } = await supabase
    .from("community_group_members")
    .insert(
      memberIds.map((memberId) => ({
        group_id: data.id,
        user_id: memberId,
        role: memberId === userId ? "owner" : "member",
      }))
    );
  if (memberError) throw communityTableError(memberError);
  return data.id as string;
}

export async function joinCommunityGroup(
  userId: string,
  groupId: string
): Promise<void> {
  const supabase = await createSupabaseServerClient();
  if (!supabase) {
    if (
      !demoCommunity.groupMembers.some(
        (member) => member.group_id === groupId && member.user_id === userId
      )
    ) {
      demoCommunity.groupMembers.push({
        group_id: groupId,
        user_id: userId,
        role: "member",
        joined_at: new Date().toISOString(),
      });
    }
    return;
  }

  const { error } = await supabase
    .from("community_group_members")
    .upsert(
      { group_id: groupId, user_id: userId, role: "member" },
      { onConflict: "group_id,user_id" }
    );
  if (error) throw communityTableError(error);
}

export async function createCommunityRoom(
  userId: string,
  input: {
    title: string;
    description?: string;
    course_code?: string;
    starts_at?: string;
  }
): Promise<string> {
  const role = await requireProfileRole(userId);
  if (role !== "teacher") {
    throw new ServiceError(
      "FORBIDDEN",
      "Only teachers can create class rooms. Switch your community role to Teacher first.",
      403
    );
  }

  const startsAt = input.starts_at ? new Date(input.starts_at) : new Date();
  if (Number.isNaN(startsAt.getTime())) {
    throw new ServiceError("BAD_REQUEST", "Choose a valid start time.");
  }
  const status: RoomStatus = startsAt.getTime() <= Date.now() ? "live" : "scheduled";

  const supabase = await createSupabaseServerClient();
  if (!supabase) {
    const id = newDemoId("room");
    const createdAt = new Date().toISOString();
    demoCommunity.rooms.push({
      id,
      host_id: userId,
      title: input.title,
      description: input.description ?? "",
      course_code: input.course_code ?? "",
      status,
      starts_at: startsAt.toISOString(),
      ended_at: null,
      created_at: createdAt,
    });
    demoCommunity.roomParticipants.push({
      room_id: id,
      user_id: userId,
      joined_at: createdAt,
    });
    return id;
  }

  const { data, error } = await supabase
    .from("community_rooms")
    .insert({
      host_id: userId,
      title: input.title,
      description: input.description ?? "",
      course_code: input.course_code ?? "",
      status,
      starts_at: startsAt.toISOString(),
    })
    .select("id")
    .single();
  if (error) throw communityTableError(error);

  const { error: participantError } = await supabase
    .from("community_room_participants")
    .insert({ room_id: data.id, user_id: userId });
  if (participantError) throw communityTableError(participantError);
  return data.id as string;
}

export async function updateCommunityRoom(
  userId: string,
  roomId: string,
  action: "join" | "leave" | "start" | "end"
): Promise<void> {
  const supabase = await createSupabaseServerClient();
  if (!supabase) {
    const room = demoCommunity.rooms.find((item) => item.id === roomId);
    if (!room) throw new ServiceError("NOT_FOUND", "Class room not found.", 404);
    if (action === "start" || action === "end") {
      if (room.host_id !== userId) {
        throw new ServiceError("FORBIDDEN", "Only the host can change this room.", 403);
      }
      room.status = action === "start" ? "live" : "ended";
      room.ended_at =
        action === "end" ? new Date().toISOString() : room.ended_at;
      return;
    }
    if (room.status === "ended") throw new ServiceError("BAD_REQUEST", "This room has ended.");
    if (action === "join") {
      if (
        !demoCommunity.roomParticipants.some(
          (participant) =>
            participant.room_id === roomId && participant.user_id === userId
        )
      ) {
        demoCommunity.roomParticipants.push({
          room_id: roomId,
          user_id: userId,
          joined_at: new Date().toISOString(),
        });
      }
      return;
    }
    if (room.host_id === userId) {
      throw new ServiceError("BAD_REQUEST", "The host cannot leave their own room.");
    }
    demoCommunity.roomParticipants = demoCommunity.roomParticipants.filter(
      (participant) =>
        !(
          participant.room_id === roomId && participant.user_id === userId
        )
    );
    return;
  }

  const { data: room, error } = await supabase
    .from("community_rooms")
    .select("id, host_id, status")
    .eq("id", roomId)
    .maybeSingle();
  if (error) throw communityTableError(error);
  if (!room) throw new ServiceError("NOT_FOUND", "Class room not found.", 404);

  if (action === "start" || action === "end") {
    if (room.host_id !== userId) {
      throw new ServiceError("FORBIDDEN", "Only the host can change this room.", 403);
    }
    const { error: updateError } = await supabase
      .from("community_rooms")
      .update({
        status: action === "start" ? "live" : "ended",
        ...(action === "end" ? { ended_at: new Date().toISOString() } : {}),
      })
      .eq("id", roomId);
    if (updateError) throw communityTableError(updateError);
    return;
  }

  if (room.status === "ended") throw new ServiceError("BAD_REQUEST", "This room has ended.");

  if (action === "join") {
    const { error: joinError } = await supabase
      .from("community_room_participants")
      .upsert(
        { room_id: roomId, user_id: userId },
        { onConflict: "room_id,user_id" }
      );
    if (joinError) throw communityTableError(joinError);
    return;
  }

  if (room.host_id === userId) {
    throw new ServiceError("BAD_REQUEST", "The host cannot leave their own room.");
  }
  const { error: leaveError } = await supabase
    .from("community_room_participants")
    .delete()
    .eq("room_id", roomId)
    .eq("user_id", userId);
  if (leaveError) throw communityTableError(leaveError);
}

export async function sendCommunityMessage(
  userId: string,
  input: {
    group_id?: string;
    room_id?: string;
    friend_id?: string;
    body: string;
  }
): Promise<CommunityMessage> {
  const supabase = await createSupabaseServerClient();
  if (!supabase) {
    if (input.group_id) {
      const isMember = demoCommunity.groupMembers.some(
        (member) =>
          member.group_id === input.group_id && member.user_id === userId
      );
      if (!isMember) throw new ServiceError("FORBIDDEN", "Join this group before sending messages.", 403);
    }
    if (input.room_id) {
      const isParticipant = demoCommunity.roomParticipants.some(
        (participant) =>
          participant.room_id === input.room_id &&
          participant.user_id === userId
      );
      if (!isParticipant) throw new ServiceError("FORBIDDEN", "Join this room before sending messages.", 403);
      const room = demoCommunity.rooms.find(
        (item) => item.id === input.room_id
      );
      if (room?.status === "ended") throw new ServiceError("BAD_REQUEST", "This room has ended.");
    }
    if (
      input.friend_id &&
      !demoIsAcceptedFriend(userId, input.friend_id)
    ) {
      throw new ServiceError(
        "FORBIDDEN",
        "Direct messages are only available between accepted friends.",
        403
      );
    }

    const message = {
      id: newDemoId("msg"),
      sender_id: userId,
      group_id: input.group_id ?? null,
      room_id: input.room_id ?? null,
      direct_user_id: input.friend_id ?? null,
      body: input.body,
      created_at: new Date().toISOString(),
    };
    demoCommunity.messages.push(message);
    return demoMessageRecord(message);
  }

  if (input.group_id) {
    const { data: member, error } = await supabase
      .from("community_group_members")
      .select("user_id")
      .eq("group_id", input.group_id)
      .eq("user_id", userId)
      .maybeSingle();
    if (error) throw communityTableError(error);
    if (!member) throw new ServiceError("FORBIDDEN", "Join this group before sending messages.", 403);
  }
  if (input.room_id) {
    const [participant, room] = await Promise.all([
      supabase
        .from("community_room_participants")
        .select("user_id")
        .eq("room_id", input.room_id)
        .eq("user_id", userId)
        .maybeSingle(),
      supabase
        .from("community_rooms")
        .select("status")
        .eq("id", input.room_id)
        .maybeSingle(),
    ]);
    if (participant.error) throw communityTableError(participant.error);
    if (room.error) throw communityTableError(room.error);
    if (!participant.data) {
      throw new ServiceError("FORBIDDEN", "Join this room before sending messages.", 403);
    }
    if (room.data?.status === "ended") {
      throw new ServiceError("BAD_REQUEST", "This room has ended.");
    }
  }
  if (input.friend_id) {
    await requireAcceptedFriend(supabase, userId, input.friend_id);
  }

  const { data, error } = await supabase
    .from("community_messages")
    .insert({
      sender_id: userId,
      group_id: input.group_id ?? null,
      room_id: input.room_id ?? null,
      direct_user_id: input.friend_id ?? null,
      body: input.body,
    })
    .select("*")
    .single();
  if (error) throw communityTableError(error);

  const profile = await getUserProfile(userId);
  return {
    ...(data as MessageRow),
    sender_name: profile.full_name?.trim() || "You",
    is_self: true,
  };
}

export async function createCommunityMaterial(
  userId: string,
  input: {
    group_id?: string;
    room_id?: string;
    title: string;
    description?: string;
    url?: string;
  }
): Promise<CommunityMaterial> {
  const supabase = await createSupabaseServerClient();
  if (!supabase) {
    if (input.group_id) {
      const isMember = demoCommunity.groupMembers.some(
        (member) =>
          member.group_id === input.group_id && member.user_id === userId
      );
      if (!isMember) throw new ServiceError("FORBIDDEN", "Join this group before sharing materials.", 403);
    }
    if (input.room_id) {
      const room = demoCommunity.rooms.find(
        (item) => item.id === input.room_id
      );
      if (!room) throw new ServiceError("NOT_FOUND", "Class room not found.", 404);
      if (room.status === "ended") throw new ServiceError("BAD_REQUEST", "This room has ended.");
    }

    const material = {
      id: newDemoId("material"),
      owner_id: userId,
      group_id: input.group_id ?? null,
      room_id: input.room_id ?? null,
      title: input.title,
      description: input.description ?? "",
      url: input.url?.trim() ? input.url.trim() : null,
      created_at: new Date().toISOString(),
    };
    demoCommunity.materials.push(material);
    return demoMaterialRecord(material);
  }

  if (input.group_id) {
    const { data: member, error } = await supabase
      .from("community_group_members")
      .select("user_id")
      .eq("group_id", input.group_id)
      .eq("user_id", userId)
      .maybeSingle();
    if (error) throw communityTableError(error);
    if (!member) throw new ServiceError("FORBIDDEN", "Join this group before sharing materials.", 403);
  }
  if (input.room_id) {
    const [roomResult, participantResult] = await Promise.all([
      supabase
        .from("community_rooms")
        .select("status, host_id")
        .eq("id", input.room_id)
        .maybeSingle(),
      supabase
        .from("community_room_participants")
        .select("user_id")
        .eq("room_id", input.room_id)
        .eq("user_id", userId)
        .maybeSingle(),
    ]);
    if (roomResult.error) throw communityTableError(roomResult.error);
    if (participantResult.error) throw communityTableError(participantResult.error);
    const room = roomResult.data as { status: RoomStatus; host_id: string } | null;
    if (!room) throw new ServiceError("NOT_FOUND", "Class room not found.", 404);
    if (room.status === "ended") throw new ServiceError("BAD_REQUEST", "This room has ended.");
    const isParticipant = Boolean(participantResult.data) || room.host_id === userId;
    if (!isParticipant) {
      throw new ServiceError("FORBIDDEN", "Join this room before sharing materials.", 403);
    }
  }

  const { data, error } = await supabase
    .from("community_materials")
    .insert({
      owner_id: userId,
      group_id: input.group_id ?? null,
      room_id: input.room_id ?? null,
      title: input.title,
      description: input.description ?? "",
      url: input.url?.trim() ? input.url.trim() : null,
    })
    .select("*")
    .single();
  if (error) throw communityTableError(error);

  const profile = await getUserProfile(userId);
  return {
    ...(data as MaterialRow),
    owner_name: profile.full_name?.trim() || "You",
    description: (data as MaterialRow).description ?? "",
  };
}
