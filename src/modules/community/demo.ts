import type {
  CommunityRole,
  FriendshipStatus,
  GroupMemberRole,
  RoomStatus,
} from "./types";

export interface DemoCommunityPeer {
  user_id: string;
  full_name: string;
  avatar_url: string | null;
  role: CommunityRole;
  headline: string;
}

export interface DemoFriendship {
  id: string;
  requester_id: string;
  addressee_id: string;
  status: FriendshipStatus;
  created_at: string;
}

export interface DemoGroup {
  id: string;
  name: string;
  description: string;
  owner_id: string;
  created_at: string;
}

export interface DemoGroupMember {
  group_id: string;
  user_id: string;
  role: GroupMemberRole;
  joined_at: string;
}

export interface DemoRoom {
  id: string;
  host_id: string;
  title: string;
  description: string;
  course_code: string;
  status: RoomStatus;
  starts_at: string;
  ended_at: string | null;
  created_at: string;
}

export interface DemoRoomParticipant {
  room_id: string;
  user_id: string;
  joined_at: string;
}

export interface DemoMaterial {
  id: string;
  owner_id: string;
  group_id: string | null;
  room_id: string | null;
  title: string;
  description: string;
  url: string | null;
  created_at: string;
}

export interface DemoMessage {
  id: string;
  sender_id: string;
  group_id: string | null;
  room_id: string | null;
  direct_user_id: string | null;
  body: string;
  created_at: string;
}

export interface DemoCommunityStore {
  peers: DemoCommunityPeer[];
  friendships: DemoFriendship[];
  groups: DemoGroup[];
  groupMembers: DemoGroupMember[];
  rooms: DemoRoom[];
  roomParticipants: DemoRoomParticipant[];
  materials: DemoMaterial[];
  messages: DemoMessage[];
}

function minutesAgo(minutes: number): string {
  return new Date(Date.now() - minutes * 60_000).toISOString();
}

function minutesFromNow(minutes: number): string {
  return new Date(Date.now() + minutes * 60_000).toISOString();
}

const demoPeersSeed: DemoCommunityPeer[] = [
  {
    user_id: "peer-priya",
    full_name: "Priya Sharma",
    avatar_url: null,
    role: "student",
    headline: "BSc Computer Science · Year 2",
  },
  {
    user_id: "peer-daniel",
    full_name: "Daniel Okafor",
    avatar_url: null,
    role: "student",
    headline: "BEng Software Engineering · Year 3",
  },
  {
    user_id: "peer-marcus",
    full_name: "Marcus Lee",
    avatar_url: null,
    role: "student",
    headline: "BSc Data Science · Year 2",
  },
  {
    user_id: "peer-amara",
    full_name: "Amara Bello",
    avatar_url: null,
    role: "student",
    headline: "BA Media & Communication · Year 1",
  },
  {
    user_id: "peer-sofia",
    full_name: "Sofia Nguyen",
    avatar_url: null,
    role: "student",
    headline: "BSc Information Systems · Year 2",
  },
  {
    user_id: "peer-elena",
    full_name: "Dr. Elena Rossi",
    avatar_url: null,
    role: "teacher",
    headline: "Lecturer · Algorithms & Data Structures",
  },
  {
    user_id: "peer-james",
    full_name: "Prof. James Whitfield",
    avatar_url: null,
    role: "teacher",
    headline: "Professor · Software Engineering",
  },
];

const demoFriendshipsSeed: DemoFriendship[] = [
  {
    id: "friend-priya",
    requester_id: "demo-user",
    addressee_id: "peer-priya",
    status: "accepted",
    created_at: minutesAgo(60 * 24 * 21),
  },
  {
    id: "friend-daniel",
    requester_id: "demo-user",
    addressee_id: "peer-daniel",
    status: "pending",
    created_at: minutesAgo(180),
  },
  {
    id: "friend-marcus",
    requester_id: "peer-marcus",
    addressee_id: "demo-user",
    status: "pending",
    created_at: minutesAgo(35),
  },
  {
    id: "friend-elena",
    requester_id: "peer-elena",
    addressee_id: "demo-user",
    status: "accepted",
    created_at: minutesAgo(60 * 24 * 40),
  },
];

const demoGroupsSeed: DemoGroup[] = [
  {
    id: "group-cs301",
    name: "CS 301 Study Circle",
    description:
      "Weekly problem sets, graph algorithms, and exam prep for CS 301.",
    owner_id: "peer-priya",
    created_at: minutesAgo(60 * 24 * 18),
  },
  {
    id: "group-capstone",
    name: "Capstone Project Team",
    description:
      "Our final-year build: planning, sprint notes, and demo-day prep.",
    owner_id: "demo-user",
    created_at: minutesAgo(60 * 24 * 9),
  },
  {
    id: "group-media",
    name: "Campus Media Collective",
    description:
      "Student editors and producers sharing briefs and shoot schedules.",
    owner_id: "peer-amara",
    created_at: minutesAgo(60 * 24 * 4),
  },
];

const demoGroupMembersSeed: DemoGroupMember[] = [
  { group_id: "group-cs301", user_id: "peer-priya", role: "owner", joined_at: minutesAgo(60 * 24 * 18) },
  { group_id: "group-cs301", user_id: "demo-user", role: "member", joined_at: minutesAgo(60 * 24 * 16) },
  { group_id: "group-cs301", user_id: "peer-marcus", role: "member", joined_at: minutesAgo(60 * 24 * 15) },
  { group_id: "group-cs301", user_id: "peer-elena", role: "member", joined_at: minutesAgo(60 * 24 * 14) },
  { group_id: "group-capstone", user_id: "demo-user", role: "owner", joined_at: minutesAgo(60 * 24 * 9) },
  { group_id: "group-capstone", user_id: "peer-daniel", role: "member", joined_at: minutesAgo(60 * 24 * 8) },
  { group_id: "group-capstone", user_id: "peer-james", role: "member", joined_at: minutesAgo(60 * 24 * 8) },
  { group_id: "group-media", user_id: "peer-amara", role: "owner", joined_at: minutesAgo(60 * 24 * 4) },
  { group_id: "group-media", user_id: "peer-sofia", role: "member", joined_at: minutesAgo(60 * 24 * 3) },
];

const demoRoomsSeed: DemoRoom[] = [
  {
    id: "room-algorithms",
    host_id: "peer-elena",
    title: "CS 301 · Live Lecture: Graph Algorithms",
    description:
      "Shortest paths, Dijkstra, and a live walkthrough of this week's problem set.",
    course_code: "CS 301",
    status: "live",
    starts_at: minutesAgo(12),
    ended_at: null,
    created_at: minutesAgo(90),
  },
  {
    id: "room-review",
    host_id: "peer-james",
    title: "Data Structures Exam Review",
    description:
      "Open Q&A before Friday's exam. Bring questions on trees, heaps, and complexity.",
    course_code: "CS 210",
    status: "scheduled",
    starts_at: minutesFromNow(60 * 20),
    ended_at: null,
    created_at: minutesAgo(60 * 5),
  },
  {
    id: "room-qa",
    host_id: "peer-james",
    title: "Software Engineering Q&A",
    description: "Recorded session on architecture reviews and testing strategy.",
    course_code: "SE 401",
    status: "ended",
    starts_at: minutesAgo(60 * 50),
    ended_at: minutesAgo(60 * 48),
    created_at: minutesAgo(60 * 52),
  },
];

const demoRoomParticipantsSeed: DemoRoomParticipant[] = [
  { room_id: "room-algorithms", user_id: "peer-elena", joined_at: minutesAgo(12) },
  { room_id: "room-algorithms", user_id: "demo-user", joined_at: minutesAgo(10) },
  { room_id: "room-algorithms", user_id: "peer-priya", joined_at: minutesAgo(9) },
  { room_id: "room-algorithms", user_id: "peer-marcus", joined_at: minutesAgo(7) },
  { room_id: "room-review", user_id: "peer-james", joined_at: minutesAgo(60 * 5) },
  { room_id: "room-review", user_id: "peer-daniel", joined_at: minutesAgo(60 * 4) },
  { room_id: "room-review", user_id: "peer-sofia", joined_at: minutesAgo(60 * 3) },
  { room_id: "room-qa", user_id: "peer-james", joined_at: minutesAgo(60 * 52) },
  { room_id: "room-qa", user_id: "demo-user", joined_at: minutesAgo(60 * 51) },
];

const demoMaterialsSeed: DemoMaterial[] = [
  {
    id: "material-slides",
    owner_id: "peer-elena",
    group_id: null,
    room_id: "room-algorithms",
    title: "Lecture 9 — Graph Traversal Slides",
    description: "BFS, DFS, and topological sort with worked examples.",
    url: "https://example.edu/cs301/lecture-9-slides.pdf",
    created_at: minutesAgo(11),
  },
  {
    id: "material-tutorial",
    owner_id: "peer-elena",
    group_id: null,
    room_id: "room-algorithms",
    title: "Tutorial Sheet 4",
    description: "Dijkstra and minimum spanning tree practice questions.",
    url: "https://example.edu/cs301/tutorial-4.pdf",
    created_at: minutesAgo(8),
  },
  {
    id: "material-dijkstra",
    owner_id: "peer-priya",
    group_id: "group-cs301",
    room_id: null,
    title: "Dijkstra worked examples",
    description: "My annotated run-through of the three hardest questions.",
    url: "https://example.edu/notes/dijkstra-worked-examples",
    created_at: minutesAgo(60 * 6),
  },
  {
    id: "material-sprint",
    owner_id: "demo-user",
    group_id: "group-capstone",
    room_id: null,
    title: "Sprint 3 brief",
    description: "Scope, owners, and the demo checklist for this sprint.",
    url: "https://example.edu/capstone/sprint-3",
    created_at: minutesAgo(60 * 20),
  },
  {
    id: "material-checklist",
    owner_id: "peer-james",
    group_id: null,
    room_id: "room-review",
    title: "Exam revision checklist",
    description: "Topic-by-topic checklist with confidence ratings.",
    url: "https://example.edu/cs210/revision-checklist",
    created_at: minutesAgo(60 * 4),
  },
];

const demoMessagesSeed: DemoMessage[] = [
  {
    id: "msg-cs301-1",
    sender_id: "peer-priya",
    group_id: "group-cs301",
    room_id: null,
    direct_user_id: null,
    body: "Hi everyone — shall we meet Thursday at 4pm for the graph problem set?",
    created_at: minutesAgo(180),
  },
  {
    id: "msg-cs301-2",
    sender_id: "peer-marcus",
    group_id: "group-cs301",
    room_id: null,
    direct_user_id: null,
    body: "Works for me. I'll bring the Dijkstra notes.",
    created_at: minutesAgo(172),
  },
  {
    id: "msg-cs301-3",
    sender_id: "peer-elena",
    group_id: "group-cs301",
    room_id: null,
    direct_user_id: null,
    body: "I'll join for the first 20 minutes if you want to check your approach.",
    created_at: minutesAgo(160),
  },
  {
    id: "msg-cs301-4",
    sender_id: "demo-user",
    group_id: "group-cs301",
    room_id: null,
    direct_user_id: null,
    body: "Thursday 4pm is good. I'll book the library room.",
    created_at: minutesAgo(150),
  },
  {
    id: "msg-capstone-1",
    sender_id: "peer-james",
    group_id: "group-capstone",
    room_id: null,
    direct_user_id: null,
    body: "Sprint 3 brief is up. Please add your demo tasks before Friday.",
    created_at: minutesAgo(1200),
  },
  {
    id: "msg-capstone-2",
    sender_id: "peer-daniel",
    group_id: "group-capstone",
    room_id: null,
    direct_user_id: null,
    body: "API integration is done. Starting on the onboarding polish now.",
    created_at: minutesAgo(1180),
  },
  {
    id: "msg-room-1",
    sender_id: "peer-elena",
    group_id: null,
    room_id: "room-algorithms",
    direct_user_id: null,
    body: "Welcome! Slides are in Materials. We'll start with Dijkstra in a minute.",
    created_at: minutesAgo(11),
  },
  {
    id: "msg-room-2",
    sender_id: "peer-priya",
    group_id: null,
    room_id: "room-algorithms",
    direct_user_id: null,
    body: "Can we revisit the priority queue part?",
    created_at: minutesAgo(8),
  },
  {
    id: "msg-room-3",
    sender_id: "demo-user",
    group_id: null,
    room_id: "room-algorithms",
    direct_user_id: null,
    body: "Yes please — the decrease-key step is the confusing bit.",
    created_at: minutesAgo(7),
  },
  {
    id: "msg-review-1",
    sender_id: "peer-james",
    group_id: null,
    room_id: "room-review",
    direct_user_id: null,
    body: "Room opens 20 minutes early on Friday. Add your questions to Materials.",
    created_at: minutesAgo(60 * 4),
  },
];

function createCommunityStore(): DemoCommunityStore {
  return {
    peers: demoPeersSeed.map((peer) => ({ ...peer })),
    friendships: demoFriendshipsSeed.map((friendship) => ({ ...friendship })),
    groups: demoGroupsSeed.map((group) => ({ ...group })),
    groupMembers: demoGroupMembersSeed.map((member) => ({ ...member })),
    rooms: demoRoomsSeed.map((room) => ({ ...room })),
    roomParticipants: demoRoomParticipantsSeed.map((participant) => ({
      ...participant,
    })),
    materials: demoMaterialsSeed.map((material) => ({ ...material })),
    messages: demoMessagesSeed.map((message) => ({ ...message })),
  };
}

const globalForCommunity = globalThis as unknown as {
  __nivoraCommunityStore?: DemoCommunityStore;
};

export const demoCommunity: DemoCommunityStore =
  globalForCommunity.__nivoraCommunityStore ?? createCommunityStore();

globalForCommunity.__nivoraCommunityStore = demoCommunity;

export function newDemoId(prefix: string): string {
  return `${prefix}-${Math.random().toString(36).slice(2, 10)}`;
}
