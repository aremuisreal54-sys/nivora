"use client";

import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  ArrowRight,
  BookOpen,
  CalendarClock,
  Check,
  GraduationCap,
  Link2,
  MessageCircle,
  Phone,
  Plus,
  Presentation,
  Radio,
  Search,
  Send,
  Share2,
  ShieldCheck,
  Sparkles,
  Square,
  UserCheck,
  UserPlus,
  Users,
  Video,
  X,
} from "lucide-react";
import { Badge, Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { useProfile } from "@/components/profile-provider";
import { cn } from "@/lib/utils";
import {
  callChannelKey,
  canPresentCall,
  type CallKind,
  type CallMode,
} from "@/modules/community/call";
import type {
  CommunityConversation,
  CommunityGroup,
  CommunityMember,
  CommunityOverview,
  CommunityRole,
  CommunityRoom,
} from "@/modules/community/types";
import {
  CommunityCallOverlay,
  type CommunityCallTarget,
} from "@/components/community/community-call";

type CommunityTab = "people" | "groups" | "rooms";
type ConversationTarget = { kind: "group" | "room" | "direct"; id: string };
type ModalKind = "group" | "room" | "material" | null;

interface GroupDraft {
  name: string;
  description: string;
  memberIds: string[];
}

interface RoomDraft {
  title: string;
  description: string;
  courseCode: string;
  startsAt: string;
}

interface MaterialDraft {
  title: string;
  description: string;
  url: string;
}

const EMPTY_GROUP: GroupDraft = { name: "", description: "", memberIds: [] };
const EMPTY_ROOM: RoomDraft = {
  title: "",
  description: "",
  courseCode: "",
  startsAt: "",
};
const EMPTY_MATERIAL: MaterialDraft = { title: "", description: "", url: "" };

async function requestJson<T>(url: string, init?: RequestInit): Promise<T> {
  const response = await fetch(url, {
    cache: "no-store",
    ...init,
    headers: {
      ...(init?.body ? { "Content-Type": "application/json" } : {}),
      ...init?.headers,
    },
  });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok || !payload.ok) {
    throw new Error(payload?.error?.message ?? "Something went wrong.");
  }
  return payload.data as T;
}

function initials(name: string): string {
  const parts = name
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2);
  return parts.map((part) => part[0]?.toUpperCase() ?? "").join("") || "N";
}

const AVATAR_GRADIENTS = [
  "from-indigo-500 to-violet-500",
  "from-fuchsia-500 to-rose-500",
  "from-violet-500 to-indigo-500",
  "from-emerald-500 to-indigo-500",
  "from-amber-500 to-fuchsia-500",
  "from-rose-500 to-violet-500",
];

function avatarGradient(seed: string): string {
  let hash = 0;
  for (let index = 0; index < seed.length; index += 1) {
    hash = (hash * 31 + seed.charCodeAt(index)) % 997;
  }
  return AVATAR_GRADIENTS[hash % AVATAR_GRADIENTS.length];
}

function Avatar({
  name,
  id,
  size = "md",
}: {
  name: string;
  id: string;
  size?: "sm" | "md" | "lg";
}) {
  return (
    <span
      aria-hidden
      className={cn(
        "inline-flex shrink-0 items-center justify-center rounded-full bg-gradient-to-br font-semibold text-white shadow-md shadow-black/20 ring-1 ring-white/15",
        avatarGradient(id),
        size === "sm" && "h-7 w-7 text-xs",
        size === "md" && "h-9 w-9 text-xs",
        size === "lg" && "h-12 w-12 text-sm"
      )}
    >
      {initials(name)}
    </span>
  );
}

function relativeTime(iso: string): string {
  const value = new Date(iso).getTime();
  if (Number.isNaN(value)) return "";
  const diff = value - Date.now();
  const minutes = Math.round(diff / 60_000);
  if (Math.abs(minutes) < 1) return "just now";
  if (Math.abs(minutes) < 60) {
    return new Intl.RelativeTimeFormat(undefined, { numeric: "auto" }).format(
      minutes,
      "minute"
    );
  }
  const hours = Math.round(minutes / 60);
  if (Math.abs(hours) < 24) {
    return new Intl.RelativeTimeFormat(undefined, { numeric: "auto" }).format(
      hours,
      "hour"
    );
  }
  const days = Math.round(hours / 24);
  if (Math.abs(days) < 7) {
    return new Intl.RelativeTimeFormat(undefined, { numeric: "auto" }).format(
      days,
      "day"
    );
  }
  return new Date(iso).toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
  });
}

function clockTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleTimeString(undefined, {
    hour: "numeric",
    minute: "2-digit",
  });
}

function roomStatusBadge(status: CommunityRoom["status"]) {
  if (status === "live") {
    return (
      <Badge className="border-rose-500/40 bg-rose-500/10 text-rose-300">
        <Radio className="mr-1 h-3 w-3 animate-pulse" /> Live
      </Badge>
    );
  }
  if (status === "scheduled") {
    return (
      <Badge className="border-indigo-500/40 bg-indigo-500/10 text-indigo-300">
        <CalendarClock className="mr-1 h-3 w-3" /> Scheduled
      </Badge>
    );
  }
  return (
    <Badge className="border-zinc-700 bg-zinc-900 text-zinc-400">
      <Square className="mr-1 h-3 w-3" /> Ended
    </Badge>
  );
}

function Modal({
  title,
  description,
  children,
  onClose,
}: {
  title: string;
  description: string;
  children: React.ReactNode;
  onClose: () => void;
}) {
  useEffect(() => {
    const handler = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [onClose]);

  return (
    <div
      className="nv-modal-backdrop fixed inset-0 z-50 flex items-start justify-center overflow-y-auto p-4 pt-16"
      role="presentation"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div
        className="nv-modal-panel w-full max-w-xl rounded-2xl p-5"
        role="dialog"
        aria-modal="true"
        aria-label={title}
      >
        <div aria-hidden className="nv-modal-aura" />
        <div className="mb-5 flex items-start justify-between gap-4">
          <div>
            <h2 className="text-lg font-semibold tracking-tight text-zinc-100">
              {title}
            </h2>
            <p className="mt-1 text-xs text-zinc-400">{description}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="nv-press rounded-lg border border-zinc-800 bg-zinc-900 p-1.5 text-zinc-400 transition-colors hover:text-zinc-100"
            aria-label="Close dialog"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

function FieldLabel({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}) {
  return (
    <label className="block space-y-1 text-xs font-medium text-zinc-400">
      {label}
      {children}
    </label>
  );
}

const inputClasses =
  "w-full rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-2 text-sm text-zinc-100 placeholder:text-zinc-500 focus:border-indigo-500 focus:outline-none";

export function CommunityView() {
  const { profile } = useProfile();
  const [overview, setOverview] = useState<CommunityOverview | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  const [tab, setTab] = useState<CommunityTab>("people");
  const [query, setQuery] = useState("");
  const [target, setTarget] = useState<ConversationTarget | null>(null);
  const [conversation, setConversation] =
    useState<CommunityConversation | null>(null);
  const [conversationLoading, setConversationLoading] = useState(false);
  const [messageDraft, setMessageDraft] = useState("");

  const [modal, setModal] = useState<ModalKind>(null);
  const [call, setCall] = useState<CommunityCallTarget | null>(null);
  const [groupDraft, setGroupDraft] = useState<GroupDraft>(EMPTY_GROUP);
  const [roomDraft, setRoomDraft] = useState<RoomDraft>(EMPTY_ROOM);
  const [materialDraft, setMaterialDraft] =
    useState<MaterialDraft>(EMPTY_MATERIAL);

  const messageEndRef = useRef<HTMLDivElement | null>(null);

  const loadOverview = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    try {
      const data = await requestJson<{ community: CommunityOverview }>(
        "/api/v1/community"
      );
      setOverview(data.community);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load Community.");
    } finally {
      setLoading(false);
    }
  }, []);

  const loadConversation = useCallback(
    async (nextTarget: ConversationTarget, silent = false) => {
      if (!silent) setConversationLoading(true);
      try {
        const search =
          nextTarget.kind === "group"
            ? `groupId=${encodeURIComponent(nextTarget.id)}`
            : nextTarget.kind === "room"
              ? `roomId=${encodeURIComponent(nextTarget.id)}`
              : `friendId=${encodeURIComponent(nextTarget.id)}`;
        const data = await requestJson<{ conversation: CommunityConversation }>(
          `/api/v1/community/conversations?${search}`
        );
        setConversation(data.conversation);
      } catch (err) {
        setConversation(null);
        setError(
          err instanceof Error ? err.message : "Could not load conversation."
        );
      } finally {
        setConversationLoading(false);
      }
    },
    []
  );

  useEffect(() => {
    void loadOverview();
  }, [loadOverview]);

  useEffect(() => {
    if (!target) {
      setConversation(null);
      return;
    }
    void loadConversation(target);
  }, [target, loadConversation]);

  useEffect(() => {
    messageEndRef.current?.scrollIntoView({ block: "end" });
  }, [conversation?.messages.length]);

  useEffect(() => {
    if (!notice) return;
    const timer = window.setTimeout(() => setNotice(null), 4200);
    return () => window.clearTimeout(timer);
  }, [notice]);

  const isTeacher = overview?.role === "teacher";
  const selfId =
    profile?.id ??
    conversation?.members.find((member) => member.is_self)?.user_id ??
    "demo-user";
  const selfName = profile?.full_name?.trim() || "You";
  const selfRole: CommunityRole =
    profile?.role ?? overview?.role ?? "student";
  const members = useMemo(() => overview?.members ?? [], [overview]);

  const filteredMembers = useMemo(() => {
    const term = query.trim().toLowerCase();
    if (!term) return members;
    return members.filter((member) => {
      return (
        member.full_name.toLowerCase().includes(term) ||
        (member.headline ?? "").toLowerCase().includes(term)
      );
    });
  }, [members, query]);

  const friendIds = useMemo(
    () => new Set((overview?.friends ?? []).map((friend) => friend.user_id)),
    [overview]
  );

  async function withBusy(key: string, action: () => Promise<void>) {
    setBusy(key);
    setError(null);
    try {
      await action();
    } catch (err) {
      setError(err instanceof Error ? err.message : "That action failed.");
    } finally {
      setBusy(null);
    }
  }

  function openTarget(nextTarget: ConversationTarget) {
    setTarget(nextTarget);
    setTab(
      nextTarget.kind === "group"
        ? "groups"
        : nextTarget.kind === "room"
          ? "rooms"
          : "people"
    );
  }

  function openDirectChat(member: Pick<CommunityMember, "user_id">) {
    openTarget({ kind: "direct", id: member.user_id });
  }

  async function canStartCall(kind: CallKind, id: string): Promise<boolean> {
    try {
      const data = await requestJson<{
        authorization: { allowed: boolean; reason: string | null };
      }>(
        `/api/v1/community/calls?kind=${encodeURIComponent(
          kind
        )}&id=${encodeURIComponent(id)}`
      );
      if (!data.authorization.allowed) {
        setError(
          data.authorization.reason ?? "You cannot start this call."
        );
        return false;
      }
      return true;
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Could not verify call access."
      );
      return false;
    }
  }

  async function startRoomCall(room: CommunityRoom, mode: CallMode) {
    if (!(await canStartCall("room", room.id))) return;
    setCall({
      kind: "room",
      id: room.id,
      channelKey: callChannelKey("room", room.id),
      title: room.title,
      subtitle: [room.course_code, `Hosted by ${room.host_name}`]
        .filter(Boolean)
        .join(" · "),
      selfId,
      selfName,
      selfRole,
      canPresent: canPresentCall("room", selfRole, { isHost: room.is_host }),
      initialMode: mode,
      demo: Boolean(overview?.demo),
    });
  }

  async function startGroupCall(group: CommunityGroup, mode: CallMode) {
    if (!(await canStartCall("group", group.id))) return;
    setCall({
      kind: "group",
      id: group.id,
      channelKey: callChannelKey("group", group.id),
      title: group.name,
      subtitle: `${group.member_count} member${
        group.member_count === 1 ? "" : "s"
      } · led by ${group.owner_name}`,
      selfId,
      selfName,
      selfRole,
      canPresent: canPresentCall("group", selfRole, {
        isOwner: group.owner_id === selfId,
      }),
      initialMode: mode,
      demo: Boolean(overview?.demo),
    });
  }

  async function startDirectCall(
    member: Pick<CommunityMember, "user_id" | "full_name">,
    mode: CallMode
  ) {
    if (member.user_id === selfId) return;
    if (!friendIds.has(member.user_id)) {
      setError("Direct calls are only available with accepted friends.");
      return;
    }
    if (!(await canStartCall("direct", member.user_id))) return;
    setCall({
      kind: "direct",
      id: member.user_id,
      channelKey: callChannelKey("direct", member.user_id, selfId, member.user_id),
      title: member.full_name,
      subtitle: "Direct one-to-one call",
      selfId,
      selfName,
      selfRole,
      canPresent: false,
      initialMode: mode,
      demo: Boolean(overview?.demo),
    });
  }

  async function sendFriendRequest(member: CommunityMember) {
    await withBusy(`friend-${member.user_id}`, async () => {
      await requestJson("/api/v1/community/friends", {
        method: "POST",
        body: JSON.stringify({ user_id: member.user_id }),
      });
      setNotice(`Friend request sent to ${member.full_name}.`);
      await loadOverview(true);
    });
  }

  async function respondToRequest(
    member: CommunityMember,
    action: "accept" | "decline"
  ) {
    if (!member.friend_request_id) return;
    await withBusy(`respond-${member.user_id}`, async () => {
      await requestJson(
        `/api/v1/community/friends/${encodeURIComponent(
          member.friend_request_id!
        )}`,
        { method: "PATCH", body: JSON.stringify({ action }) }
      );
      setNotice(
        action === "accept"
          ? `${member.full_name} is now a coursemate friend.`
          : "Friend request declined."
      );
      await loadOverview(true);
    });
  }

  async function joinGroup(group: CommunityGroup) {
    await withBusy(`group-${group.id}`, async () => {
      await requestJson(`/api/v1/community/groups/${group.id}`, {
        method: "PATCH",
        body: JSON.stringify({ action: "join" }),
      });
      setNotice(`Joined ${group.name}.`);
      await loadOverview(true);
      openTarget({ kind: "group", id: group.id });
    });
  }

  async function createGroup(event: React.FormEvent) {
    event.preventDefault();
    if (!groupDraft.name.trim()) {
      setError("Give your group a name first.");
      return;
    }
    await withBusy("create-group", async () => {
      const data = await requestJson<{ groupId: string }>(
        "/api/v1/community/groups",
        {
          method: "POST",
          body: JSON.stringify({
            name: groupDraft.name.trim(),
            description: groupDraft.description.trim(),
            member_ids: groupDraft.memberIds,
          }),
        }
      );
      setModal(null);
      setGroupDraft(EMPTY_GROUP);
      setNotice("Study group created.");
      await loadOverview(true);
      openTarget({ kind: "group", id: data.groupId });
    });
  }

  async function createRoom(event: React.FormEvent) {
    event.preventDefault();
    if (!roomDraft.title.trim()) {
      setError("Give the class room a title first.");
      return;
    }
    await withBusy("create-room", async () => {
      const data = await requestJson<{ roomId: string }>(
        "/api/v1/community/rooms",
        {
          method: "POST",
          body: JSON.stringify({
            title: roomDraft.title.trim(),
            description: roomDraft.description.trim(),
            course_code: roomDraft.courseCode.trim(),
            ...(roomDraft.startsAt
              ? { starts_at: new Date(roomDraft.startsAt).toISOString() }
              : {}),
          }),
        }
      );
      setModal(null);
      setRoomDraft(EMPTY_ROOM);
      setNotice("Class room created.");
      await loadOverview(true);
      openTarget({ kind: "room", id: data.roomId });
    });
  }

  async function updateRoom(
    room: CommunityRoom,
    action: "join" | "leave" | "start" | "end"
  ) {
    await withBusy(`room-${room.id}-${action}`, async () => {
      await requestJson(`/api/v1/community/rooms/${room.id}`, {
        method: "PATCH",
        body: JSON.stringify({ action }),
      });
      if (action === "join") {
        setNotice(`Joined ${room.title}.`);
        openTarget({ kind: "room", id: room.id });
      } else if (action === "leave") {
        setNotice(`Left ${room.title}.`);
      } else if (action === "start") {
        setNotice(`${room.title} is live now.`);
      } else {
        setNotice(`${room.title} has ended.`);
      }
      await loadOverview(true);
      if (
        target?.kind === "room" &&
        target.id === room.id &&
        action !== "leave"
      ) {
        await loadConversation(target, true);
      }
    });
  }

  async function sendMessage(event: React.FormEvent) {
    event.preventDefault();
    if (!target || !messageDraft.trim()) return;
    const body = messageDraft.trim();
    setMessageDraft("");
    await withBusy("send-message", async () => {
      await requestJson("/api/v1/community/messages", {
        method: "POST",
        body: JSON.stringify({
          body,
          ...(target.kind === "group"
            ? { group_id: target.id }
            : target.kind === "room"
              ? { room_id: target.id }
              : { friend_id: target.id }),
        }),
      });
      await loadConversation(target, true);
    });
  }

  async function shareMaterial(event: React.FormEvent) {
    event.preventDefault();
    if (!target || !materialDraft.title.trim()) {
      setError("Give the material a title first.");
      return;
    }
    if (target.kind === "direct") {
      setError("Materials are shared in study groups or class rooms.");
      return;
    }
    await withBusy("share-material", async () => {
      await requestJson("/api/v1/community/materials", {
        method: "POST",
        body: JSON.stringify({
          title: materialDraft.title.trim(),
          description: materialDraft.description.trim(),
          url: materialDraft.url.trim(),
          ...(target.kind === "group"
            ? { group_id: target.id }
            : { room_id: target.id }),
        }),
      });
      setModal(null);
      setMaterialDraft(EMPTY_MATERIAL);
      setNotice("Material shared with the group.");
      await loadConversation(target, true);
    });
  }

  function toggleGroupMember(id: string) {
    setGroupDraft((draft) => ({
      ...draft,
      memberIds: draft.memberIds.includes(id)
        ? draft.memberIds.filter((value) => value !== id)
        : [...draft.memberIds, id],
    }));
  }

  const conversationGroup = conversation?.group ?? null;
  const conversationRoom = conversation?.room ?? null;
  const conversationPeer = conversation?.peer ?? null;
  const canPostConversation = Boolean(
    conversationPeer ||
      (conversationGroup?.is_member ?? false) ||
      (conversationRoom?.is_participant ?? false)
  );
  const conversationEnded = conversationRoom?.status === "ended";

  return (
    <div className="nv-page-enter mx-auto min-w-0 max-w-7xl space-y-5 overflow-x-clip sm:space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-2xl font-semibold tracking-tight">Community</h1>
            {overview && (
              <Badge
                className={cn(
                  "capitalize",
                  isTeacher
                    ? "border-amber-500/40 bg-amber-500/10 text-amber-300"
                    : "border-indigo-500/40 bg-indigo-500/10 text-indigo-300"
                )}
              >
                {isTeacher ? (
                  <Presentation className="mr-1 h-3 w-3" />
                ) : (
                  <GraduationCap className="mr-1 h-3 w-3" />
                )}
                {overview.role}
              </Badge>
            )}
            {overview?.demo && (
              <Badge className="border-zinc-700 bg-zinc-900 text-zinc-400">
                Demo mode
              </Badge>
            )}
          </div>
          <p className="mt-1 max-w-2xl text-sm text-zinc-400">
            {isTeacher
              ? "Host live classes, share materials, and keep every cohort in the loop."
              : "Add coursemates, join study groups, and jump into live class rooms."}
          </p>
        </div>
        <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto">
          <Button
            size="sm"
            variant="secondary"
            className="flex-1 sm:flex-none"
            onClick={() => setModal("group")}
          >
            <Users className="h-4 w-4" /> New group
          </Button>
          {isTeacher && (
            <Button
              size="sm"
              className="flex-1 sm:flex-none"
              onClick={() => setModal("room")}
            >
              <Video className="h-4 w-4" /> New class room
            </Button>
          )}
        </div>
      </div>

      {(error || notice) && (
        <div
          className={cn(
            "nv-pop flex items-start justify-between gap-3 rounded-xl border px-4 py-3 text-sm",
            error
              ? "border-rose-500/40 bg-rose-500/10 text-rose-200"
              : "border-emerald-500/40 bg-emerald-500/10 text-emerald-200"
          )}
          role="status"
        >
          <span>{error ?? notice}</span>
          <button
            type="button"
            onClick={() => {
              setError(null);
              setNotice(null);
            }}
            className="nv-press rounded p-0.5 text-current/70 hover:text-current"
            aria-label="Dismiss message"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      <div className="nv-stagger-children grid grid-cols-2 gap-2 sm:gap-3 lg:grid-cols-4">
        {[
          {
            label: "Coursemate friends",
            value: overview?.stats.friends ?? 0,
            icon: UserCheck,
            accent: "from-indigo-500/25 to-violet-500/5 text-indigo-300",
          },
          {
            label: "Study groups",
            value: overview?.stats.groups ?? 0,
            icon: Users,
            accent: "from-fuchsia-500/25 to-rose-500/5 text-fuchsia-300",
          },
          {
            label: "Live rooms",
            value: overview?.stats.live_rooms ?? 0,
            icon: Radio,
            accent: "from-rose-500/25 to-orange-500/5 text-rose-300",
          },
          {
            label: "Community members",
            value: overview?.stats.members ?? 0,
            icon: Sparkles,
            accent: "from-cyan-500/25 to-blue-500/5 text-cyan-300",
          },
        ].map((stat) => {
          const Icon = stat.icon;
          return (
            <Card
              key={stat.label}
              className={cn(
                "relative overflow-hidden border-zinc-800/80 bg-gradient-to-br p-3",
                stat.accent
              )}
            >
              <Icon className="h-4 w-4" />
              <p className="mt-1.5 text-xl font-semibold tracking-tight text-zinc-100">
                {loading ? "—" : stat.value}
              </p>
              <p className="text-xs text-zinc-400">{stat.label}</p>
            </Card>
          );
        })}
      </div>

      <div className="grid min-w-0 gap-5 lg:grid-cols-[minmax(0,0.95fr)_minmax(0,1.2fr)] lg:gap-6">
        <div className={cn("min-w-0 space-y-4", target && "hidden lg:block")}>
          <div className="grid grid-cols-3 items-center gap-1 rounded-xl border border-zinc-800/80 bg-zinc-950/70 p-1.5">
            {(
              [
                { id: "people", label: "People", icon: UserPlus },
                { id: "groups", label: "Groups", icon: Users },
                { id: "rooms", label: "Rooms", icon: Video },
              ] as const
            ).map((item) => {
              const Icon = item.icon;
              const active = tab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setTab(item.id)}
                  aria-pressed={active}
                  className={cn(
                    "nv-press flex min-w-0 items-center justify-center gap-1.5 rounded-lg px-1.5 py-2 text-sm font-medium transition-all duration-200",
                    active
                      ? "bg-gradient-to-r from-indigo-600/80 via-violet-600/70 to-fuchsia-600/60 text-white shadow-lg shadow-indigo-950/30"
                      : "text-zinc-400 hover:bg-zinc-900 hover:text-zinc-100"
                  )}
                >
                  <Icon className="h-4 w-4 shrink-0" />
                  <span className="truncate">{item.label}</span>
                </button>
              );
            })}
          </div>

          {tab === "people" && (
            <Card className="space-y-4">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <h2 className="text-sm font-semibold text-zinc-100">
                    Find your people
                  </h2>
                  <p className="text-xs text-zinc-500">
                    {isTeacher
                      ? "Connect with students and fellow teachers."
                      : "Add coursemates to build a study network."}
                  </p>
                </div>
                <Badge>{filteredMembers.length} members</Badge>
              </div>

              <div className="relative">
                <Search className="absolute left-3 top-2.5 h-4 w-4 text-zinc-500" />
                <input
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                  placeholder="Search by name or programme…"
                  className={cn(inputClasses, "pl-9")}
                />
              </div>

              {overview && overview.incoming_requests.length > 0 && (
                <div className="space-y-2 rounded-xl border border-indigo-500/30 bg-indigo-500/5 p-3">
                  <p className="text-xs font-semibold uppercase tracking-[0.14em] text-indigo-300">
                    Friend requests
                  </p>
                  {overview.incoming_requests.map((request) => (
                    <div
                      key={request.id}
                      className="flex flex-wrap items-center gap-3 rounded-lg border border-zinc-800/70 bg-zinc-950/60 p-2.5"
                    >
                      <Avatar
                        name={request.member.full_name}
                        id={request.member.user_id}
                      />
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-medium text-zinc-100">
                          {request.member.full_name}
                        </p>
                        <p className="truncate text-xs text-zinc-500">
                          {request.member.headline || "Community member"}
                        </p>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <Button
                          size="sm"
                          onClick={() =>
                            respondToRequest(request.member, "accept")
                          }
                          disabled={busy === `respond-${request.member.user_id}`}
                        >
                          <Check className="h-3.5 w-3.5" /> Accept
                        </Button>
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={() =>
                            respondToRequest(request.member, "decline")
                          }
                          disabled={busy === `respond-${request.member.user_id}`}
                        >
                          Decline
                        </Button>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {overview && overview.friends.length > 0 && (
                <div className="space-y-2">
                  <p className="text-xs font-semibold uppercase tracking-[0.14em] text-zinc-500">
                    Coursemate friends
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {overview.friends.map((friend) => (
                      <button
                        key={friend.user_id}
                        type="button"
                        onClick={() => openDirectChat(friend)}
                        className="nv-press inline-flex items-center gap-2 rounded-full border border-zinc-800 bg-zinc-900/70 py-1 pl-1 pr-3 text-xs text-zinc-300 transition-colors hover:border-indigo-500/40 hover:text-white"
                        title={`Message ${friend.full_name}`}
                      >
                        <Avatar
                          name={friend.full_name}
                          id={friend.user_id}
                          size="sm"
                        />
                        {friend.full_name}
                        <MessageCircle className="h-3 w-3 text-indigo-300" />
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {loading ? (
                <div className="space-y-2">
                  {[0, 1, 2].map((row) => (
                    <div
                      key={row}
                      className="h-14 animate-pulse rounded-xl border border-zinc-800/70 bg-zinc-900/50"
                    />
                  ))}
                </div>
              ) : filteredMembers.length === 0 ? (
                <p className="rounded-lg border border-dashed border-zinc-800 p-4 text-sm text-zinc-500">
                  No members match that search yet.
                </p>
              ) : (
                <div className="space-y-2">
                  {filteredMembers.map((member) => {
                    const isFriend = friendIds.has(member.user_id);
                    const state = member.friend_state;
                    return (
                      <div
                        key={member.user_id}
                        className="nv-hover-lift flex items-center gap-3 rounded-xl border border-zinc-800/70 bg-zinc-950/60 p-2.5 hover:border-indigo-500/30"
                      >
                        <Avatar
                          name={member.full_name}
                          id={member.user_id}
                          size="lg"
                        />
                        <div className="min-w-0 flex-1">
                          <p className="flex items-center gap-1.5 truncate text-sm font-medium text-zinc-100">
                            {member.full_name}
                            {member.role === "teacher" && (
                              <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-amber-400" />
                            )}
                          </p>
                          <p className="truncate text-xs text-zinc-500">
                            {member.headline ||
                              (member.role === "teacher"
                                ? "Teacher"
                                : "Student")}
                          </p>
                        </div>
                        {isFriend ? (
                          <div className="flex items-center gap-1.5">
                            <Button
                              size="sm"
                              variant="secondary"
                              onClick={() => openDirectChat(member)}
                              aria-label={`Message ${member.full_name}`}
                              title="Message"
                            >
                              <MessageCircle className="h-3.5 w-3.5" />
                            </Button>
                            <Button
                              size="sm"
                              variant="secondary"
                              onClick={() => startDirectCall(member, "audio")}
                              aria-label={`Start an audio call with ${member.full_name}`}
                              title="1:1 audio call"
                            >
                              <Phone className="h-3.5 w-3.5" />
                            </Button>
                            <Button
                              size="sm"
                              onClick={() => startDirectCall(member, "video")}
                              aria-label={`Start a video call with ${member.full_name}`}
                              title="1:1 video call"
                            >
                              <Video className="h-3.5 w-3.5" />
                            </Button>
                            <Badge className="hidden border-emerald-500/40 bg-emerald-500/10 text-emerald-300 sm:flex">
                              <Check className="mr-1 h-3 w-3" /> Friend
                            </Badge>
                          </div>
                        ) : state === "outgoing" ? (
                          <Badge className="border-indigo-500/40 bg-indigo-500/10 text-indigo-300">
                            Request sent
                          </Badge>
                        ) : state === "incoming" ? (
                          <Button
                            size="sm"
                            onClick={() => respondToRequest(member, "accept")}
                            disabled={busy === `respond-${member.user_id}`}
                          >
                            Accept
                          </Button>
                        ) : (
                          <Button
                            size="sm"
                            variant="secondary"
                            onClick={() => sendFriendRequest(member)}
                            disabled={busy === `friend-${member.user_id}`}
                          >
                            <UserPlus className="h-3.5 w-3.5" />
                            {isTeacher ? "Connect" : "Add"}
                          </Button>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </Card>
          )}

          {tab === "groups" && (
            <Card className="space-y-3">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <h2 className="text-sm font-semibold text-zinc-100">
                    Study groups
                  </h2>
                  <p className="text-xs text-zinc-500">
                    Create a group or join one that matches your courses.
                  </p>
                </div>
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={() => setModal("group")}
                >
                  <Plus className="h-3.5 w-3.5" /> Create
                </Button>
              </div>

              {loading ? (
                <div className="h-24 animate-pulse rounded-xl bg-zinc-900/60" />
              ) : (overview?.groups.length ?? 0) === 0 ? (
                <p className="rounded-lg border border-dashed border-zinc-800 p-4 text-sm text-zinc-500">
                  No groups yet. Create the first one for your course.
                </p>
              ) : (
                <div className="space-y-2">
                  {overview?.groups.map((group) => (
                    <div
                      key={group.id}
                      className={cn(
                        "nv-hover-lift rounded-xl border p-3 transition-colors",
                        target?.kind === "group" && target.id === group.id
                          ? "border-indigo-500/50 bg-indigo-500/5"
                          : "border-zinc-800/70 bg-zinc-950/60 hover:border-indigo-500/30"
                      )}
                    >
                      <div className="flex items-start gap-3">
                        <span className="mt-0.5 rounded-lg border border-fuchsia-500/30 bg-fuchsia-500/10 p-2 text-fuchsia-300">
                          <Users className="h-4 w-4" />
                        </span>
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-sm font-medium text-zinc-100">
                            {group.name}
                          </p>
                          <p className="line-clamp-2 text-xs text-zinc-500">
                            {group.description || "No description yet."}
                          </p>
                          <p className="mt-1 text-xs text-zinc-500">
                            {group.member_count} member
                            {group.member_count === 1 ? "" : "s"} · led by{" "}
                            {group.owner_name}
                          </p>
                        </div>
                        <div className="flex flex-col items-end gap-1.5">
                          {group.is_member && (
                            <Badge className="border-emerald-500/40 bg-emerald-500/10 text-emerald-300">
                              Member
                            </Badge>
                          )}
                          {group.is_member ? (
                            <Button
                              size="sm"
                              variant="secondary"
                              onClick={() =>
                                openTarget({ kind: "group", id: group.id })
                              }
                            >
                              Open chat <ArrowRight className="h-3.5 w-3.5" />
                            </Button>
                          ) : (
                            <Button
                              size="sm"
                              onClick={() => joinGroup(group)}
                              disabled={busy === `group-${group.id}`}
                            >
                              Join
                            </Button>
                          )}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </Card>
          )}

          {tab === "rooms" && (
            <Card className="space-y-3">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <h2 className="text-sm font-semibold text-zinc-100">
                    Live class rooms
                  </h2>
                  <p className="text-xs text-zinc-500">
                    {isTeacher
                      ? "Start a room when you are ready to teach."
                      : "Join a room to follow along and ask questions."}
                  </p>
                </div>
                {isTeacher && (
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() => setModal("room")}
                  >
                    <Plus className="h-3.5 w-3.5" /> Host
                  </Button>
                )}
              </div>

              {loading ? (
                <div className="h-24 animate-pulse rounded-xl bg-zinc-900/60" />
              ) : (overview?.rooms.length ?? 0) === 0 ? (
                <p className="rounded-lg border border-dashed border-zinc-800 p-4 text-sm text-zinc-500">
                  No class rooms yet.
                </p>
              ) : (
                <div className="space-y-2">
                  {overview?.rooms.map((room) => {
                    const activeRoom =
                      target?.kind === "room" && target.id === room.id;
                    return (
                      <div
                        key={room.id}
                        className={cn(
                          "nv-hover-lift rounded-xl border p-3 transition-colors",
                          activeRoom
                            ? "border-indigo-500/50 bg-indigo-500/5"
                            : "border-zinc-800/70 bg-zinc-950/60 hover:border-indigo-500/30"
                        )}
                      >
                        <div className="flex items-start gap-3">
                          <span
                            className={cn(
                              "mt-0.5 rounded-lg border p-2",
                              room.status === "live"
                                ? "border-rose-500/30 bg-rose-500/10 text-rose-300"
                                : "border-indigo-500/30 bg-indigo-500/10 text-indigo-300"
                            )}
                          >
                            <Video className="h-4 w-4" />
                          </span>
                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <p className="truncate text-sm font-medium text-zinc-100">
                                {room.title}
                              </p>
                              {roomStatusBadge(room.status)}
                            </div>
                            <p className="line-clamp-2 text-xs text-zinc-500">
                              {room.description || "No description yet."}
                            </p>
                            <p className="mt-1 text-xs text-zinc-500">
                              {room.course_code ? `${room.course_code} · ` : ""}
                              hosted by {room.host_name} ·{" "}
                              {room.participant_count} joined
                            </p>
                          </div>
                        </div>
                        <div className="mt-2 flex flex-wrap items-center justify-end gap-1.5">
                          {room.is_host && room.status === "scheduled" && (
                            <Button
                              size="sm"
                              onClick={() => updateRoom(room, "start")}
                              disabled={busy === `room-${room.id}-start`}
                            >
                              <Radio className="h-3.5 w-3.5" /> Go live
                            </Button>
                          )}
                          {room.is_host && room.status === "live" && (
                            <Button
                              size="sm"
                              variant="danger"
                              onClick={() => updateRoom(room, "end")}
                              disabled={busy === `room-${room.id}-end`}
                            >
                              <Square className="h-3.5 w-3.5" /> End room
                            </Button>
                          )}
                          {room.status !== "ended" && !room.is_participant && (
                            <Button
                              size="sm"
                              variant="secondary"
                              onClick={() => updateRoom(room, "join")}
                              disabled={busy === `room-${room.id}-join`}
                            >
                              Join room
                            </Button>
                          )}
                          {room.is_participant && (
                            <Button
                              size="sm"
                              variant="secondary"
                              onClick={() =>
                                openTarget({ kind: "room", id: room.id })
                              }
                            >
                              Open <ArrowRight className="h-3.5 w-3.5" />
                            </Button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </Card>
          )}
        </div>

        <Card className={cn(
          "flex min-h-[calc(100dvh-13rem)] min-w-0 flex-col overflow-hidden p-0 lg:min-h-[34rem]",
          !target && "hidden lg:flex"
        )}>
          {!target ? (
            <div className="flex flex-1 flex-col items-center justify-center gap-3 p-8 text-center">
              <span className="nv-float rounded-2xl border border-indigo-500/30 bg-gradient-to-br from-indigo-500/20 to-fuchsia-500/10 p-4 text-indigo-300">
                <MessageCircle className="h-7 w-7" />
              </span>
              <div>
                <p className="text-sm font-semibold text-zinc-100">
                  Pick a conversation
                </p>
                <p className="mt-1 max-w-xs text-xs text-zinc-500">
                  Open a study group or class room to chat, share materials, and
                  stay in sync with your coursemates.
                </p>
              </div>
              <div className="flex flex-wrap justify-center gap-2">
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={() => setTab("groups")}
                >
                  <Users className="h-4 w-4" /> Groups
                </Button>
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={() => setTab("rooms")}
                >
                  <Video className="h-4 w-4" /> Class rooms
                </Button>
              </div>
            </div>
          ) : conversationLoading && !conversation ? (
            <div className="flex flex-1 items-center justify-center p-8 text-sm text-zinc-500">
              Loading conversation…
            </div>
          ) : conversation ? (
            <>
              <div className="border-b border-zinc-800/80 bg-gradient-to-r from-indigo-500/10 via-violet-500/5 to-transparent p-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="truncate text-sm font-semibold text-zinc-100">
                        {conversationGroup?.name ??
                          conversationRoom?.title ??
                          conversationPeer?.full_name}
                      </h2>
                      {conversationRoom && roomStatusBadge(conversationRoom.status)}
                    </div>
                    <p className="mt-1 text-xs text-zinc-500">
                      {conversationPeer
                        ? `${
                            conversationPeer.role === "teacher"
                              ? "Teacher"
                              : "Coursemate"
                          } ? direct message`
                        : conversationGroup
                          ? `${conversationGroup.member_count} member${
                              conversationGroup.member_count === 1 ? "" : "s"
                            } ? led by ${conversationGroup.owner_name}`
                          : `${
                              conversationRoom?.course_code
                                ? `${conversationRoom.course_code} ? `
                                : ""
                            }hosted by ${conversationRoom?.host_name}`}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setTarget(null)}
                    className="nv-press rounded-lg border border-zinc-800 bg-zinc-900 p-1.5 text-zinc-400 hover:text-zinc-100"
                    aria-label="Close conversation"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>

                <div className="mt-3 flex flex-wrap items-center gap-1.5">
                  {conversation.members.slice(0, 6).map((member) => (
                    <span
                      key={member.user_id}
                      title={member.full_name}
                      className="inline-flex items-center gap-1.5 rounded-full border border-zinc-800/80 bg-zinc-950/60 py-0.5 pl-0.5 pr-2 text-xs text-zinc-400"
                    >
                      <Avatar
                        name={member.full_name}
                        id={member.user_id}
                        size="sm"
                      />
                      {member.is_self ? "You" : member.full_name.split(" ")[0]}
                    </span>
                  ))}
                  {conversation.members.length > 6 && (
                    <Badge>+{conversation.members.length - 6}</Badge>
                  )}
                </div>

                {(conversationRoom || conversationGroup || conversationPeer) &&
                  conversationRoom?.status !== "ended" && (
                    <div className="mt-3 flex flex-wrap items-center gap-2 rounded-xl border border-indigo-500/25 bg-gradient-to-r from-indigo-500/10 via-fuchsia-500/5 to-transparent p-2">
                      <span className="flex items-center gap-1.5 text-xs font-medium text-zinc-300">
                        <Users className="h-3.5 w-3.5 text-indigo-300" />
                        {conversationPeer
                          ? "Direct call"
                          : conversationRoom
                            ? "Class call"
                            : "Group call"}
                      </span>
                      <span className="hidden text-xs text-zinc-500 sm:inline">
                        Audio or video ? camera can be toggled any time
                      </span>
                      <div className="ml-auto flex items-center gap-1.5">
                        <Button
                          size="sm"
                          variant="secondary"
                          onClick={() => {
                            if (conversationPeer) {
                              startDirectCall(conversationPeer, "audio");
                            } else if (conversationRoom) {
                              startRoomCall(conversationRoom, "audio");
                            } else if (conversationGroup) {
                              startGroupCall(conversationGroup, "audio");
                            }
                          }}
                          disabled={!canPostConversation}
                          title={
                            canPostConversation
                              ? "Start an audio call"
                              : "Join this conversation first"
                          }
                        >
                          <Phone className="h-3.5 w-3.5" />
                          Audio
                        </Button>
                        <Button
                          size="sm"
                          onClick={() => {
                            if (conversationPeer) {
                              startDirectCall(conversationPeer, "video");
                            } else if (conversationRoom) {
                              startRoomCall(conversationRoom, "video");
                            } else if (conversationGroup) {
                              startGroupCall(conversationGroup, "video");
                            }
                          }}
                          disabled={!canPostConversation}
                          title={
                            canPostConversation
                              ? "Start a video call"
                              : "Join this conversation first"
                          }
                        >
                          <Video className="h-3.5 w-3.5" />
                          Video
                        </Button>
                      </div>
                    </div>
                  )}

                {!canPostConversation && (
                  <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-indigo-500/30 bg-indigo-500/10 p-2.5">
                    <p className="text-xs text-indigo-200">
                      {conversationGroup
                        ? "Join this group to read and send messages."
                        : "Join this room to chat with the class."}
                    </p>
                    <Button
                      size="sm"
                      onClick={() => {
                        if (conversationGroup) {
                          void joinGroup(conversationGroup);
                        } else if (conversationRoom) {
                          void updateRoom(conversationRoom, "join");
                        }
                      }}
                    >
                      Join now
                    </Button>
                  </div>
                )}
              </div>

              <div className="grid min-h-0 flex-1 grid-rows-[auto_1fr_auto]">
                {!conversationPeer && (
                  <div className="border-b border-zinc-800/70 p-3">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-xs font-semibold uppercase tracking-[0.14em] text-zinc-500">
                        Shared materials
                      </p>
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => setModal("material")}
                        disabled={!canPostConversation || conversationEnded}
                      >
                        <Share2 className="h-3.5 w-3.5" /> Share
                      </Button>
                    </div>
                    {conversation.materials.length === 0 ? (
                      <p className="mt-1 text-xs text-zinc-600">
                        No materials shared yet.
                      </p>
                    ) : (
                      <div className="mt-2 flex flex-wrap gap-1.5">
                        {conversation.materials.slice(0, 4).map((material) => {
                          const content = (
                            <>
                              <BookOpen className="h-3 w-3" />
                              <span className="max-w-[12rem] truncate">
                                {material.title}
                              </span>
                            </>
                          );
                          return material.url ? (
                            <a
                              key={material.id}
                              href={material.url}
                              target="_blank"
                              rel="noreferrer"
                              className="inline-flex items-center gap-1.5 rounded-full border border-zinc-800 bg-zinc-900/80 px-2.5 py-1 text-xs text-zinc-300 transition-colors hover:border-indigo-500/40 hover:text-white"
                            >
                              {content}
                            </a>
                          ) : (
                            <span
                              key={material.id}
                              className="inline-flex items-center gap-1.5 rounded-full border border-zinc-800 bg-zinc-900/80 px-2.5 py-1 text-xs text-zinc-300"
                            >
                              {content}
                            </span>
                          );
                        })}
                      </div>
                    )}
                  </div>
  
                  )}

                <div className="min-h-[16rem] space-y-3 overflow-y-auto p-4">
                  {conversation.messages.length === 0 ? (
                    <div className="flex h-full flex-col items-center justify-center gap-2 text-center">
                      <MessageCircle className="h-6 w-6 text-zinc-600" />
                      <p className="text-xs text-zinc-500">
                        {canPostConversation
                          ? "No messages yet. Say hello."
                          : "Join to see the conversation."}
                      </p>
                    </div>
                  ) : (
                    conversation.messages.map((message) => (
                      <div
                        key={message.id}
                        className={cn(
                          "nv-message-enter flex items-end gap-2",
                          message.is_self && "flex-row-reverse"
                        )}
                      >
                        {!message.is_self && (
                          <Avatar
                            name={message.sender_name}
                            id={message.sender_id}
                            size="sm"
                          />
                        )}
                        <div
                          className={cn(
                            "max-w-[80%] rounded-2xl px-3 py-2 text-sm shadow-sm",
                            message.is_self
                              ? "rounded-br-md bg-gradient-to-br from-indigo-600 to-violet-600 text-white"
                              : "rounded-bl-md border border-zinc-800 bg-zinc-900/80 text-zinc-200"
                          )}
                        >
                          {!message.is_self && (
                            <p className="mb-0.5 text-xs font-semibold text-zinc-400">
                              {message.sender_name}
                            </p>
                          )}
                          <p className="whitespace-pre-wrap break-words">
                            {message.body}
                          </p>
                          <p
                            className={cn(
                              "mt-1 text-xs",
                              message.is_self
                                ? "text-indigo-100/70"
                                : "text-zinc-500"
                            )}
                          >
                            {clockTime(message.created_at)} ·{" "}
                            {relativeTime(message.created_at)}
                          </p>
                        </div>
                      </div>
                    ))
                  )}
                  <div ref={messageEndRef} />
                </div>

                <form
                  onSubmit={sendMessage}
                  className="flex items-center gap-2 border-t border-zinc-800/80 p-3"
                >
                  <input
                    value={messageDraft}
                    onChange={(event) => setMessageDraft(event.target.value)}
                    placeholder={
                      !canPostConversation
                        ? "Join this conversation to chat"
                        : conversationEnded
                          ? "This room has ended"
                          : "Write a message…"
                    }
                    disabled={!canPostConversation || conversationEnded}
                    className={cn(inputClasses, "flex-1")}
                  />
                  <Button
                    type="submit"
                    disabled={
                      !canPostConversation ||
                      conversationEnded ||
                      !messageDraft.trim() ||
                      busy === "send-message"
                    }
                    aria-label="Send message"
                  >
                    <Send className="h-4 w-4" />
                  </Button>
                </form>
              </div>
            </>
          ) : (
            <div className="flex flex-1 items-center justify-center p-8 text-sm text-zinc-500">
              Conversation unavailable.
            </div>
          )}
        </Card>
      </div>

      {modal === "group" && (
        <Modal
          title="Create a study group"
          description="Bring coursemates together around a course, project, or exam."
          onClose={() => setModal(null)}
        >
          <form onSubmit={createGroup} className="space-y-4">
            <FieldLabel label="Group name">
              <input
                autoFocus
                value={groupDraft.name}
                onChange={(event) =>
                  setGroupDraft((draft) => ({
                    ...draft,
                    name: event.target.value,
                  }))
                }
                placeholder="e.g. CS 301 Exam Sprint"
                className={inputClasses}
              />
            </FieldLabel>
            <FieldLabel label="Description">
              <textarea
                value={groupDraft.description}
                onChange={(event) =>
                  setGroupDraft((draft) => ({
                    ...draft,
                    description: event.target.value,
                  }))
                }
                rows={3}
                placeholder="What is this group working on?"
                className={inputClasses}
              />
            </FieldLabel>
            <div className="space-y-2">
              <p className="text-xs font-medium text-zinc-400">
                Invite members{" "}
                <span className="text-zinc-600">
                  ({groupDraft.memberIds.length} selected)
                </span>
              </p>
              <div className="max-h-52 space-y-1.5 overflow-y-auto rounded-lg border border-zinc-800 p-2">
                {members.length === 0 ? (
                  <p className="p-2 text-xs text-zinc-500">
                    No other members available yet.
                  </p>
                ) : (
                  members.map((member) => (
                    <label
                      key={member.user_id}
                      className="flex cursor-pointer items-center gap-2 rounded-lg px-2 py-1.5 text-sm text-zinc-300 transition-colors hover:bg-zinc-900"
                    >
                      <input
                        type="checkbox"
                        checked={groupDraft.memberIds.includes(member.user_id)}
                        onChange={() => toggleGroupMember(member.user_id)}
                        className="h-4 w-4 rounded border-zinc-700 bg-zinc-900 accent-indigo-500"
                      />
                      <Avatar
                        name={member.full_name}
                        id={member.user_id}
                        size="sm"
                      />
                      <span className="min-w-0 flex-1 truncate">
                        {member.full_name}
                      </span>
                      {friendIds.has(member.user_id) && (
                        <span className="text-xs text-emerald-400">
                          Friend
                        </span>
                      )}
                    </label>
                  ))
                )}
              </div>
            </div>
            <div className="flex justify-end gap-2">
              <Button
                type="button"
                variant="ghost"
                onClick={() => setModal(null)}
              >
                Cancel
              </Button>
              <Button type="submit" disabled={busy === "create-group"}>
                <Users className="h-4 w-4" />
                {busy === "create-group" ? "Creating…" : "Create group"}
              </Button>
            </div>
          </form>
        </Modal>
      )}

      {modal === "room" && (
        <Modal
          title="Host a live class room"
          description="Teachers can open a room now or schedule it for later."
          onClose={() => setModal(null)}
        >
          <form onSubmit={createRoom} className="space-y-4">
            <FieldLabel label="Room title">
              <input
                autoFocus
                value={roomDraft.title}
                onChange={(event) =>
                  setRoomDraft((draft) => ({
                    ...draft,
                    title: event.target.value,
                  }))
                }
                placeholder="e.g. CS 301 · Graph Algorithms Review"
                className={inputClasses}
              />
            </FieldLabel>
            <div className="grid gap-3 sm:grid-cols-2">
              <FieldLabel label="Course code">
                <input
                  value={roomDraft.courseCode}
                  onChange={(event) =>
                    setRoomDraft((draft) => ({
                      ...draft,
                      courseCode: event.target.value,
                    }))
                  }
                  placeholder="CS 301"
                  className={inputClasses}
                />
              </FieldLabel>
              <FieldLabel label="Starts at">
                <input
                  type="datetime-local"
                  value={roomDraft.startsAt}
                  onChange={(event) =>
                    setRoomDraft((draft) => ({
                      ...draft,
                      startsAt: event.target.value,
                    }))
                  }
                  className={inputClasses}
                />
              </FieldLabel>
            </div>
            <FieldLabel label="Description">
              <textarea
                value={roomDraft.description}
                onChange={(event) =>
                  setRoomDraft((draft) => ({
                    ...draft,
                    description: event.target.value,
                  }))
                }
                rows={3}
                placeholder="What will you cover?"
                className={inputClasses}
              />
            </FieldLabel>
            <p className="rounded-lg border border-amber-500/30 bg-amber-500/10 p-2.5 text-xs text-amber-200">
              Leave the start time blank to go live immediately. Students can
              join, chat, and collect materials from the room.
            </p>
            <div className="flex justify-end gap-2">
              <Button
                type="button"
                variant="ghost"
                onClick={() => setModal(null)}
              >
                Cancel
              </Button>
              <Button type="submit" disabled={busy === "create-room"}>
                <Video className="h-4 w-4" />
                {busy === "create-room" ? "Opening…" : "Create room"}
              </Button>
            </div>
          </form>
        </Modal>
      )}

      {modal === "material" && target && (
        <Modal
          title="Share a material"
          description="Add a link to a PDF, slide deck, recording, or study guide."
          onClose={() => setModal(null)}
        >
          <form onSubmit={shareMaterial} className="space-y-4">
            <FieldLabel label="Title">
              <input
                autoFocus
                value={materialDraft.title}
                onChange={(event) =>
                  setMaterialDraft((draft) => ({
                    ...draft,
                    title: event.target.value,
                  }))
                }
                placeholder="e.g. Lecture 9 slides"
                className={inputClasses}
              />
            </FieldLabel>
            <FieldLabel label="Link (optional)">
              <div className="relative">
                <Link2 className="absolute left-3 top-2.5 h-4 w-4 text-zinc-500" />
                <input
                  value={materialDraft.url}
                  onChange={(event) =>
                    setMaterialDraft((draft) => ({
                      ...draft,
                      url: event.target.value,
                    }))
                  }
                  placeholder="https://…"
                  className={cn(inputClasses, "pl-9")}
                />
              </div>
            </FieldLabel>
            <FieldLabel label="Description">
              <textarea
                value={materialDraft.description}
                onChange={(event) =>
                  setMaterialDraft((draft) => ({
                    ...draft,
                    description: event.target.value,
                  }))
                }
                rows={2}
                placeholder="What is inside?"
                className={inputClasses}
              />
            </FieldLabel>
            <div className="flex justify-end gap-2">
              <Button
                type="button"
                variant="ghost"
                onClick={() => setModal(null)}
              >
                Cancel
              </Button>
              <Button type="submit" disabled={busy === "share-material"}>
                <Share2 className="h-4 w-4" />
                {busy === "share-material" ? "Sharing…" : "Share material"}
              </Button>
            </div>
          </form>
        </Modal>
      )}

      {call && (
        <CommunityCallOverlay
          target={call}
          onClose={() => setCall(null)}
        />
      )}
    </div>
  );
}
