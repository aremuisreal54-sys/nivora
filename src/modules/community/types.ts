export type CommunityRole = "student" | "teacher";
export type FriendshipStatus = "pending" | "accepted";
export type FriendState = "self" | "none" | "friends" | "incoming" | "outgoing";
export type RoomStatus = "scheduled" | "live" | "ended";
export type GroupMemberRole = "owner" | "member";

export interface CommunityMember {
  user_id: string;
  full_name: string;
  avatar_url: string | null;
  role: CommunityRole;
  headline: string | null;
  is_self: boolean;
  friend_state: FriendState;
  friend_request_id: string | null;
}

export interface CommunityFriendRequest {
  id: string;
  member: CommunityMember;
  created_at: string;
}

export interface CommunityGroup {
  id: string;
  name: string;
  description: string;
  owner_id: string;
  owner_name: string;
  member_count: number;
  is_member: boolean;
  member_role: GroupMemberRole | null;
  created_at: string;
}

export interface CommunityRoom {
  id: string;
  host_id: string;
  host_name: string;
  title: string;
  description: string;
  course_code: string;
  status: RoomStatus;
  starts_at: string;
  participant_count: number;
  is_participant: boolean;
  is_host: boolean;
  created_at: string;
}

export interface CommunityMaterial {
  id: string;
  owner_id: string;
  owner_name: string;
  group_id: string | null;
  room_id: string | null;
  title: string;
  description: string;
  url: string | null;
  created_at: string;
}

export interface CommunityMessage {
  id: string;
  sender_id: string;
  sender_name: string;
  group_id: string | null;
  room_id: string | null;
  direct_user_id: string | null;
  body: string;
  created_at: string;
  is_self: boolean;
}

export interface CommunityConversationMember {
  user_id: string;
  full_name: string;
  avatar_url: string | null;
  role: CommunityRole;
  is_self: boolean;
}

export interface CommunityConversation {
  group: CommunityGroup | null;
  room: CommunityRoom | null;
  peer: CommunityConversationMember | null;
  members: CommunityConversationMember[];
  messages: CommunityMessage[];
  materials: CommunityMaterial[];
}

export interface CommunityOverview {
  role: CommunityRole;
  demo: boolean;
  members: CommunityMember[];
  friends: CommunityMember[];
  incoming_requests: CommunityFriendRequest[];
  outgoing_requests: CommunityFriendRequest[];
  groups: CommunityGroup[];
  rooms: CommunityRoom[];
  stats: {
    friends: number;
    groups: number;
    live_rooms: number;
    members: number;
  };
}
