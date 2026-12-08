"use client";

import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  AlertTriangle,
  ChevronLeft,
  ChevronRight,
  Image as ImageIcon,
  Loader2,
  Mic,
  MicOff,
  PhoneOff,
  Plus,
  Presentation,
  Radio,
  Sparkles,
  Trash2,
  Upload,
  Users,
  Video,
  VideoOff,
  X,
} from "lucide-react";
import type { RealtimeChannel } from "@supabase/supabase-js";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import { isSupabaseConfigured } from "@/lib/env";
import {
  clampSlideIndex,
  createStarterDeck,
  normalizeDeck,
  type CallDeck,
  type CallKind,
  type CallMode,
  type CallSlide,
} from "@/modules/community/call";
import type { CommunityRole } from "@/modules/community/types";

export interface CommunityCallTarget {
  kind: CallKind;
  id: string;
  channelKey: string;
  title: string;
  subtitle?: string;
  selfId: string;
  selfName: string;
  selfRole: CommunityRole;
  canPresent: boolean;
  initialMode: CallMode;
  demo: boolean;
}

type CallStatus = "connecting" | "live" | "error";

interface PeerView {
  id: string;
  name: string;
  role: CommunityRole;
  isSelf: boolean;
  stream: MediaStream | null;
  mic: boolean;
  cam: boolean;
  presenting: boolean;
  connected: boolean;
}

interface LocalMediaState {
  mic: boolean;
  cam: boolean;
  hasAudio: boolean;
  hasVideo: boolean;
}

interface SignalBase {
  from: string;
  to?: string;
}

type Signal = SignalBase &
  (
    | {
        type: "hello" | "state";
        name: string;
        role: CommunityRole;
        mic: boolean;
        cam: boolean;
        present: boolean;
      }
    | { type: "bye" }
    | { type: "description"; description: RTCSessionDescriptionInit }
    | { type: "candidate"; candidate: RTCIceCandidateInit }
    | { type: "deck"; deck: CallDeck | null }
    | { type: "deck-request" }
  );

interface PeerEntry {
  pc: RTCPeerConnection;
  stream: MediaStream;
  name: string;
  role: CommunityRole;
  mic: boolean;
  cam: boolean;
  presenting: boolean;
  polite: boolean;
  makingOffer: boolean;
  ignoreOffer: boolean;
  isSettingRemoteAnswerPending: boolean;
  remoteReady: boolean;
  allowNegotiation: boolean;
  connected: boolean;
}

interface Transport {
  mode: "realtime" | "local";
  send: (message: Signal) => void;
  setHandler: (handler: (message: Signal) => void) => void;
  close: () => void;
}

interface CallControls {
  toggleMic: () => void;
  toggleCamera: () => void;
  retry: () => void;
  joinListenOnly: () => void;
  leave: () => void;
  requestDeck: () => void;
  startDeck: () => void;
  updateDeck: (deck: CallDeck) => void;
  goToSlide: (index: number) => void;
}

const DECK_STORAGE_PREFIX = "nivora:call-deck:";
const DEMO_ROOM_ID = "room-algorithms";

const ICE_SERVERS: RTCIceServer[] = [
  { urls: "stun:stun.l.google.com:19302" },
  { urls: "stun:stun1.l.google.com:19302" },
];

function extraIceServers(): RTCIceServer[] {
  const url = process.env.NEXT_PUBLIC_TURN_URL;
  const username = process.env.NEXT_PUBLIC_TURN_USERNAME;
  const credential = process.env.NEXT_PUBLIC_TURN_CREDENTIAL;
  if (!url || !username || !credential) return [];
  return [{ urls: url, username, credential }];
}

function makeClientId(): string {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) {
    return crypto.randomUUID();
  }
  return `client-${Math.random().toString(36).slice(2, 10)}`;
}

function initials(name: string): string {
  return (
    name
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((part) => part[0]?.toUpperCase() ?? "")
      .join("") || "N"
  );
}

const MEDIA_TIMEOUT_MS = 15_000;

/**
 * Browsers can leave a media request pending forever when a permission prompt
 * is dismissed or swallowed by an embedded view. Race it against a timeout so
 * the call can still go live in listen-only mode.
 */
function withMediaTimeout<T>(promise: Promise<T>): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => {
      reject(new DOMException("Media request timed out", "TimeoutError"));
    }, MEDIA_TIMEOUT_MS);
    promise.then(
      (value) => {
        clearTimeout(timer);
        resolve(value);
      },
      (error) => {
        clearTimeout(timer);
        reject(error);
      }
    );
  });
}

function mediaErrorMessage(error: unknown): string {
  const name =
    typeof error === "object" && error instanceof DOMException ? error.name : "";
  if (name === "TimeoutError") {
    return "Your browser did not answer the camera or microphone request. Allow access for this site, then use the mic or camera button.";
  }
  if (name === "NotAllowedError" || name === "SecurityError") {
    return "Camera and microphone access was blocked. Allow permissions in your browser, then use the mic or camera button.";
  }
  if (name === "NotFoundError" || name === "OverconstrainedError") {
    return "No camera or microphone was found. You can still join to listen and watch.";
  }
  if (name === "NotReadableError") {
    return "Your camera or microphone is already in use by another app.";
  }
  if (name === "NotSupportedError") {
    return "This browser does not support in-app audio or video calls.";
  }
  return "Could not start your camera or microphone. Check your device and browser permissions.";
}

function storageKey(target: CommunityCallTarget): string {
  return `${DECK_STORAGE_PREFIX}${target.channelKey}`;
}

function demoDeck(): CallDeck {
  return {
    title: "Graph Algorithms · Lecture 9",
    slides: [
      {
        id: "demo-slide-1",
        title: "Dijkstra's algorithm",
        body: "Greedy shortest paths for non-negative weighted graphs. Start at the source, settle the closest unsettled vertex, then relax its neighbours.",
      },
      {
        id: "demo-slide-2",
        title: "Priority queue mechanics",
        body: "A min-heap gives O((V + E) log V). The decrease-key step is what keeps the frontier tight — watch what happens when a shorter path is found.",
      },
      {
        id: "demo-slide-3",
        title: "Worked example",
        body: "Trace the frontier from A → C → B → D. Note how settled distances never change after a vertex leaves the heap.",
      },
    ],
    activeIndex: 0,
    presenterId: "peer-elena",
    presenterName: "Dr. Elena Rossi",
    updatedAt: "2026-01-01T00:00:00.000Z",
  };
}

function loadStoredDeck(target: CommunityCallTarget): CallDeck | null {
  try {
    const raw = window.localStorage.getItem(storageKey(target));
    if (raw) {
      const parsed = normalizeDeck(JSON.parse(raw));
      if (parsed) return parsed;
    }
  } catch {
    // Storage may be unavailable in private mode; a demo deck still renders.
  }
  if (target.kind === "room" && target.id === DEMO_ROOM_ID) {
    return demoDeck();
  }
  return null;
}

function VideoSurface({
  stream,
  muted,
  visible,
  className,
}: {
  stream: MediaStream | null;
  muted: boolean;
  visible: boolean;
  className?: string;
}) {
  const videoRef = useRef<HTMLVideoElement | null>(null);

  useEffect(() => {
    const element = videoRef.current;
    if (!element) return;
    if (element.srcObject !== stream) {
      element.srcObject = stream;
    }
    if (stream) {
      void element.play().catch(() => {
        // Autoplay can be blocked until the next interaction; the controls
        // click that opened the call usually satisfies this.
      });
    }
  }, [stream]);

  return (
    <video
      ref={videoRef}
      autoPlay
      playsInline
      muted={muted}
      className={cn(
        "h-full w-full object-cover transition-opacity duration-300",
        visible ? "opacity-100" : "pointer-events-none absolute inset-0 opacity-0",
        className
      )}
    />
  );
}

function Tile({
  peer,
  self,
}: {
  peer: PeerView;
  self: boolean;
}) {
  const hasVideo = Boolean(
    peer.stream && peer.stream.getVideoTracks().length > 0
  );
  const showVideo = peer.cam && hasVideo;

  return (
    <div className="nv-call-tile relative aspect-video min-h-0 overflow-hidden rounded-2xl border border-white/10 bg-black/35 shadow-[0_18px_50px_-24px_rgba(0,0,0,0.9)]">
      <VideoSurface
        stream={peer.stream}
        muted={self}
        visible={showVideo}
      />
      {!showVideo && (
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-gradient-to-br from-indigo-950/50 via-zinc-950/70 to-fuchsia-950/40">
          <span className="nv-float flex h-14 w-14 items-center justify-center rounded-full border border-white/15 bg-white/10 text-sm font-semibold tracking-wide text-white">
            {initials(peer.name)}
          </span>
          <p className="text-xs text-zinc-300">
            {peer.cam ? "Connecting camera…" : "Camera off"}
          </p>
        </div>
      )}

      <div className="absolute inset-x-0 bottom-0 flex items-center justify-between gap-2 bg-gradient-to-t from-black/80 to-transparent px-2.5 pb-2 pt-6 text-[11px] text-white">
        <span className="flex min-w-0 items-center gap-1.5">
          <span className="truncate font-medium">
            {peer.name}
            {self ? " (you)" : ""}
          </span>
          {peer.role === "teacher" && (
            <span className="rounded-full bg-amber-400/20 px-1.5 py-0.5 text-[9px] font-semibold uppercase tracking-wide text-amber-200">
              Teacher
            </span>
          )}
        </span>
        <span className="flex items-center gap-1.5">
          {peer.presenting && (
            <span className="flex items-center gap-1 rounded-full bg-fuchsia-500/25 px-1.5 py-0.5 text-[9px] font-semibold uppercase tracking-wide text-fuchsia-100">
              <Presentation className="h-2.5 w-2.5" /> Live
            </span>
          )}
          {peer.mic ? (
            <Mic className="h-3.5 w-3.5 text-emerald-300" />
          ) : (
            <MicOff className="h-3.5 w-3.5 text-rose-300" />
          )}
        </span>
      </div>
    </div>
  );
}

export function CommunityCallOverlay({
  target,
  onClose,
}: {
  target: CommunityCallTarget;
  onClose: () => void;
}) {
  const [clientId] = useState(() => makeClientId());
  const targetRef = useRef(target);
  targetRef.current = target;

  const [status, setStatus] = useState<CallStatus>("connecting");
  const [error, setError] = useState<string | null>(null);
  const [warning, setWarning] = useState<string | null>(null);
  const [transportMode, setTransportMode] = useState<"realtime" | "local" | null>(
    null
  );
  const [peers, setPeers] = useState<PeerView[]>([]);
  const [media, setMedia] = useState<LocalMediaState>({
    mic: false,
    cam: false,
    hasAudio: false,
    hasVideo: false,
  });
  const [deck, setDeck] = useState<CallDeck | null>(null);
  const [slidesOpen, setSlidesOpen] = useState(target.kind === "room");
  const [editing, setEditing] = useState(false);

  const controlsRef = useRef<CallControls | null>(null);

  const closeRef = useRef(onClose);
  closeRef.current = onClose;

  useEffect(() => {
    const viewTarget = () => targetRef.current;
    const initialTarget = viewTarget();
    let disposed = false;

    const peers = new Map<string, PeerEntry>();
    const pendingCandidates = new Map<string, RTCIceCandidateInit[]>();
    const pendingMeta = new Map<
      string,
      { name: string; role: CommunityRole; mic: boolean; cam: boolean; presenting: boolean }
    >();

    let localStream: MediaStream | null = null;
    let transport: Transport | null = null;
    let currentDeck: CallDeck | null = loadStoredDeck(initialTarget);
    const mediaRef = {
      mic: false,
      cam: false,
      hasAudio: false,
      hasVideo: false,
    };

    /** Only the person currently owning the deck counts as presenting. */
    function isSelfPresenting(): boolean {
      const view = viewTarget();
      return Boolean(
        view.canPresent &&
          currentDeck &&
          currentDeck.presenterId === view.selfId
      );
    }

    setDeck(currentDeck);
    setStatus("connecting");
    setError(null);
    setWarning(null);
    setPeers([]);
    setTransportMode(null);
    setEditing(false);

    function announce() {
      const view = viewTarget();
      transport?.send({
        type: "hello",
        from: clientId,
        name: view.selfName,
        role: view.selfRole,
        mic: mediaRef.mic,
        cam: mediaRef.cam,
        present: isSelfPresenting(),
      });
      if (isSelfPresenting() && currentDeck) {
        transport?.send({ type: "deck", from: clientId, deck: currentDeck });
      }
    }

    function broadcastState() {
      const view = viewTarget();
      transport?.send({
        type: "state",
        from: clientId,
        name: view.selfName,
        role: view.selfRole,
        mic: mediaRef.mic,
        cam: mediaRef.cam,
        present: isSelfPresenting(),
      });
    }

    function syncPeers() {
      if (disposed) return;
      const view = viewTarget();
      const next: PeerView[] = [
        {
          id: clientId,
          name: view.selfName,
          role: view.selfRole,
          isSelf: true,
          stream: localStream,
          mic: mediaRef.mic,
          cam: mediaRef.cam,
          presenting: isSelfPresenting(),
          connected: true,
        },
      ];
      peers.forEach((entry, id) => {
        next.push({
          id,
          name: entry.name,
          role: entry.role,
          isSelf: false,
          stream: entry.stream,
          mic: entry.mic,
          cam: entry.cam,
          presenting: entry.presenting,
          connected: entry.connected,
        });
      });
      setPeers(next);
      setMedia({
        mic: mediaRef.mic,
        cam: mediaRef.cam,
        hasAudio: mediaRef.hasAudio,
        hasVideo: mediaRef.hasVideo,
      });
    }

    function persistDeck(next: CallDeck | null) {
      try {
        if (next) {
          window.localStorage.setItem(storageKey(viewTarget()), JSON.stringify(next));
        } else {
          window.localStorage.removeItem(storageKey(viewTarget()));
        }
      } catch {
        setWarning(
          "This slide image is too large to save locally. It will still broadcast during the call."
        );
      }
    }

    function applyDeck(next: CallDeck | null, broadcast: boolean) {
      currentDeck = next;
      setDeck(next);
      persistDeck(next);
      if (next) setSlidesOpen(true);
      if (broadcast) {
        transport?.send({ type: "deck", from: clientId, deck: next });
      }
      syncPeers();
    }

    function makeLocalTransport(): Transport {
      const channel = new BroadcastChannel(`nivora-call-${viewTarget().channelKey}`);
      let handler: (message: Signal) => void = () => {};
      channel.onmessage = (event: MessageEvent<Signal>) => handler(event.data);
      return {
        mode: "local",
        send: (message) => channel.postMessage(message),
        setHandler: (next) => {
          handler = next;
        },
        close: () => channel.close(),
      };
    }

    function connectRealtimeTransport(): Promise<Transport> {
      const supabase = createSupabaseBrowserClient();
      if (!supabase) return Promise.resolve(makeLocalTransport());

      return new Promise<Transport>((resolve) => {
        let settled = false;
        let ready = false;
        let queue: Signal[] = [];
        let handler: (message: Signal) => void = () => {};
        let timer: ReturnType<typeof setTimeout> | null = null;

        const channel: RealtimeChannel = supabase.channel(
          `nivora-call-${viewTarget().channelKey}`,
          { config: { broadcast: { self: false } } }
        );

        const realtimeTransport: Transport = {
          mode: "realtime",
          send: (message) => {
            if (!ready) {
              queue.push(message);
              return;
            }
            void channel.send({ type: "broadcast", event: "signal", payload: message });
          },
          setHandler: (next) => {
            handler = next;
          },
          close: () => {
            settled = true;
            void channel.unsubscribe();
          },
        };

        const finish = (next: Transport) => {
          if (settled) return;
          settled = true;
          if (timer) clearTimeout(timer);
          resolve(next);
        };

        channel.on("broadcast", { event: "signal" }, ({ payload }) => {
          handler(payload as Signal);
        });

        timer = setTimeout(() => {
          if (settled) return;
          settled = true;
          void channel.unsubscribe();
          resolve(makeLocalTransport());
        }, 4000);

        channel.subscribe((state) => {
          if (state === "SUBSCRIBED") {
            ready = true;
            const queued = queue;
            queue = [];
            queued.forEach((message) => realtimeTransport.send(message));
            finish(realtimeTransport);
          } else if (state === "CHANNEL_ERROR" || state === "TIMED_OUT") {
            finish(makeLocalTransport());
          }
        });
      });
    }

    /** Never let a misconfigured Supabase project stop a call from starting. */
    async function connectTransport(): Promise<Transport> {
      if (!isSupabaseConfigured()) return makeLocalTransport();
      try {
        return await connectRealtimeTransport();
      } catch {
        return makeLocalTransport();
      }
    }

    function mediaError(error: unknown): string {
      return mediaErrorMessage(error);
    }

    async function acquireMedia(wantVideo: boolean): Promise<{
      stream: MediaStream | null;
      warning: string | null;
      error: string | null;
    }> {
      if (!navigator.mediaDevices?.getUserMedia) {
        return {
          stream: null,
          warning: null,
          error: "This browser cannot access your microphone or camera.",
        };
      }

      const videoConstraints: MediaTrackConstraints = {
        width: { ideal: 1280 },
        height: { ideal: 720 },
        facingMode: "user",
      };

      try {
        const stream = await withMediaTimeout(
          navigator.mediaDevices.getUserMedia({
            audio: true,
            video: wantVideo ? videoConstraints : false,
          })
        );
        return { stream, warning: null, error: null };
      } catch (firstError) {
        if (wantVideo) {
          try {
            const stream = await withMediaTimeout(
              navigator.mediaDevices.getUserMedia({
                audio: true,
                video: false,
              })
            );
            return {
              stream,
              warning: "Camera unavailable — joined with audio only.",
              error: null,
            };
          } catch {
            // Fall through to the original, more useful error.
          }
        }
        return {
          stream: null,
          warning: null,
          error: mediaError(firstError),
        };
      }
    }

    function syncTrackState() {
      const audio = localStream?.getAudioTracks()[0];
      const video = localStream?.getVideoTracks()[0];
      mediaRef.hasAudio = Boolean(audio);
      mediaRef.hasVideo = Boolean(video);
      mediaRef.mic = Boolean(audio?.enabled);
      mediaRef.cam = Boolean(video?.enabled);
      syncPeers();
    }

    function flushCandidates(entry: PeerEntry, peerId: string) {
      const queued = pendingCandidates.get(peerId) ?? [];
      pendingCandidates.delete(peerId);
      queued.forEach((candidate) => {
        void entry.pc.addIceCandidate(candidate).catch(() => {
          // A candidate can be invalid after a negotiation rollback.
        });
      });
    }

    function createPeer(
      peerId: string,
      initiator: boolean,
      meta?: { name: string; role: CommunityRole; mic: boolean; cam: boolean; presenting: boolean }
    ): PeerEntry | null {
      const existing = peers.get(peerId);
      if (existing) {
        if (meta) {
          existing.name = meta.name;
          existing.role = meta.role;
          existing.mic = meta.mic;
          existing.cam = meta.cam;
          existing.presenting = meta.presenting;
          syncPeers();
        }
        return existing;
      }

      const stored = meta ?? pendingMeta.get(peerId);
      const pc = new RTCPeerConnection({
        iceServers: [...ICE_SERVERS, ...extraIceServers()],
      });
      const entry: PeerEntry = {
        pc,
        stream: new MediaStream(),
        name: stored?.name ?? "NIVORA member",
        role: stored?.role ?? "student",
        mic: stored?.mic ?? true,
        cam: stored?.cam ?? false,
        presenting: stored?.presenting ?? false,
        polite: clientId > peerId,
        makingOffer: false,
        ignoreOffer: false,
        isSettingRemoteAnswerPending: false,
        remoteReady: false,
        allowNegotiation: initiator,
        connected: false,
      };
      peers.set(peerId, entry);
      pendingMeta.delete(peerId);

      pc.onnegotiationneeded = async () => {
        if (disposed || !entry.allowNegotiation) return;
        try {
          entry.makingOffer = true;
          await pc.setLocalDescription();
          if (pc.localDescription) {
            transport?.send({
              type: "description",
              from: clientId,
              to: peerId,
              description: pc.localDescription,
            });
          }
        } catch {
          // Negotiation can fail when a peer leaves mid-handshake.
        } finally {
          entry.makingOffer = false;
        }
      };

      pc.onicecandidate = (event) => {
        if (!event.candidate) return;
        transport?.send({
          type: "candidate",
          from: clientId,
          to: peerId,
          candidate: event.candidate.toJSON(),
        });
      };

      pc.ontrack = (event) => {
        if (!entry.stream.getTracks().some((track) => track.id === event.track.id)) {
          entry.stream.addTrack(event.track);
        }
        if (event.track.kind === "video") {
          entry.cam = true;
        }
        syncPeers();
      };

      pc.onconnectionstatechange = () => {
        entry.connected = pc.connectionState === "connected";
        if (pc.connectionState === "failed" || pc.connectionState === "closed") {
          entry.connected = false;
        }
        syncPeers();
      };

      const audioTrack = localStream?.getAudioTracks()[0];
      const videoTrack = localStream?.getVideoTracks()[0];
      if (audioTrack && localStream) {
        pc.addTrack(audioTrack, localStream);
      } else {
        pc.addTransceiver("audio", { direction: "recvonly" });
      }
      if (videoTrack && localStream) {
        pc.addTrack(videoTrack, localStream);
      } else {
        pc.addTransceiver("video", { direction: "recvonly" });
      }

      syncPeers();
      return entry;
    }

    async function handleDescription(
      entry: PeerEntry,
      peerId: string,
      description: RTCSessionDescriptionInit
    ) {
      const isOffer = description.type === "offer";
      const readyForOffer =
        !entry.makingOffer &&
        (entry.pc.signalingState === "stable" ||
          entry.isSettingRemoteAnswerPending);
      const offerCollision = isOffer && !readyForOffer;

      entry.ignoreOffer = !entry.polite && offerCollision;
      if (entry.ignoreOffer) return;

      entry.isSettingRemoteAnswerPending = description.type === "answer";
      try {
        await entry.pc.setRemoteDescription(description);
      } catch {
        entry.isSettingRemoteAnswerPending = false;
        return;
      }
      entry.isSettingRemoteAnswerPending = false;
      entry.remoteReady = true;
      entry.allowNegotiation = true;
      flushCandidates(entry, peerId);

      if (isOffer) {
        try {
          await entry.pc.setLocalDescription();
          if (entry.pc.localDescription) {
            transport?.send({
              type: "description",
              from: clientId,
              to: peerId,
              description: entry.pc.localDescription,
            });
          }
        } catch {
          // The remote peer may have gone away before we answered.
        }
      }
    }

    function removePeer(peerId: string) {
      const entry = peers.get(peerId);
      if (!entry) return;
      peers.delete(peerId);
      pendingCandidates.delete(peerId);
      pendingMeta.delete(peerId);
      entry.pc.onicecandidate = null;
      entry.pc.ontrack = null;
      entry.pc.onnegotiationneeded = null;
      entry.pc.close();
      entry.stream.getTracks().forEach((track) => track.stop());
      syncPeers();
    }

    async function handleSignal(message: Signal) {
      if (disposed || !message || message.from === clientId) return;
      if (message.to && message.to !== clientId) return;

      switch (message.type) {
        case "hello":
        case "state": {
          const meta = {
            name: message.name,
            role: message.role,
            mic: message.mic,
            cam: message.cam,
            presenting: message.present,
          };
          const existing = peers.get(message.from);
          if (existing) {
            existing.name = meta.name;
            existing.role = meta.role;
            existing.mic = meta.mic;
            existing.cam = meta.cam;
            existing.presenting = meta.presenting;
            syncPeers();
          } else {
            pendingMeta.set(message.from, meta);
            if (message.type === "hello") {
              transport?.send({
                type: "state",
                from: clientId,
                name: viewTarget().selfName,
                role: viewTarget().selfRole,
                mic: mediaRef.mic,
                cam: mediaRef.cam,
                present: isSelfPresenting(),
              });
            }
            if (clientId < message.from) {
              createPeer(message.from, true, meta);
            }
          }

          if (message.type === "hello") {
            if (isSelfPresenting() && currentDeck) {
              transport?.send({
                type: "deck",
                from: clientId,
                to: message.from,
                deck: currentDeck,
              });
            }
            if (!isSelfPresenting() && !currentDeck && message.present) {
              transport?.send({
                type: "deck-request",
                from: clientId,
                to: message.from,
              });
            }
          }
          break;
        }
        case "description": {
          const existing = peers.get(message.from);
          const entry =
            existing ?? createPeer(message.from, false, pendingMeta.get(message.from));
          if (!entry) return;
          await handleDescription(entry, message.from, message.description);
          break;
        }
        case "candidate": {
          const entry = peers.get(message.from);
          if (!entry || !entry.remoteReady) {
            const queued = pendingCandidates.get(message.from) ?? [];
            queued.push(message.candidate);
            pendingCandidates.set(message.from, queued);
            return;
          }
          if (!entry.ignoreOffer) {
            void entry.pc.addIceCandidate(message.candidate).catch(() => {
              // Ignore candidates that arrive after a rollback.
            });
          }
          break;
        }
        case "bye": {
          removePeer(message.from);
          break;
        }
        case "deck": {
          const next = message.deck ? normalizeDeck(message.deck) : null;
          if (next) {
            applyDeck(next, false);
            if (viewTarget().kind === "room") setSlidesOpen(true);
          }
          break;
        }
        case "deck-request": {
          if (isSelfPresenting() && currentDeck) {
            transport?.send({
              type: "deck",
              from: clientId,
              to: message.from,
              deck: currentDeck,
            });
          }
          break;
        }
      }
    }

    function addLocalTrack(track: MediaStreamTrack) {
      if (!localStream) localStream = new MediaStream();
      localStream.addTrack(track);
      peers.forEach((entry) => {
        entry.allowNegotiation = true;
        try {
          if (localStream) {
            entry.pc.addTrack(track, localStream);
          } else {
            entry.pc.addTrack(track);
          }
        } catch {
          // A closing peer can reject new tracks; the next call reconnects.
        }
      });
    }

    async function enableMicrophone() {
      try {
        if (!navigator.mediaDevices?.getUserMedia) throw new Error("unsupported");
        const stream = await withMediaTimeout(
          navigator.mediaDevices.getUserMedia({ audio: true })
        );
        if (disposed) {
          stream.getTracks().forEach((track) => track.stop());
          return;
        }
        const track = stream.getAudioTracks()[0];
        if (!track) throw new Error("no-audio");
        addLocalTrack(track);
        mediaRef.mic = true;
        mediaRef.hasAudio = true;
        setWarning(null);
        syncTrackState();
        broadcastState();
      } catch (error) {
        setWarning(mediaError(error));
      }
    }

    async function enableCamera() {
      try {
        if (!navigator.mediaDevices?.getUserMedia) throw new Error("unsupported");
        const stream = await withMediaTimeout(
          navigator.mediaDevices.getUserMedia({
            video: {
              width: { ideal: 1280 },
              height: { ideal: 720 },
              facingMode: "user",
            },
          })
        );
        if (disposed) {
          stream.getTracks().forEach((track) => track.stop());
          return;
        }
        const track = stream.getVideoTracks()[0];
        if (!track) throw new Error("no-video");
        addLocalTrack(track);
        mediaRef.cam = true;
        mediaRef.hasVideo = true;
        setWarning(null);
        syncTrackState();
        broadcastState();
      } catch (error) {
        setWarning(mediaError(error));
      }
    }

    function toggleMic() {
      const audio = localStream?.getAudioTracks()[0];
      if (!audio) {
        void enableMicrophone();
        return;
      }
      audio.enabled = !audio.enabled;
      mediaRef.mic = audio.enabled;
      syncTrackState();
      broadcastState();
    }

    function toggleCamera() {
      const video = localStream?.getVideoTracks()[0];
      if (!video) {
        void enableCamera();
        return;
      }
      video.enabled = !video.enabled;
      mediaRef.cam = video.enabled;
      syncTrackState();
      broadcastState();
    }

    async function connect() {
      setStatus("connecting");
      const nextTransport = await connectTransport();
      if (disposed) {
        nextTransport.close();
        return;
      }
      transport = nextTransport;
      transport.setHandler((message) => {
        void handleSignal(message);
      });
      setTransportMode(transport.mode);
      announce();
      syncPeers();
      setStatus("live");
    }

    /** Attach freshly captured tracks to every peer already in the call. */
    function publishLocalTracks() {
      if (!localStream) return;
      const stream = localStream;
      peers.forEach((entry) => {
        entry.allowNegotiation = true;
        stream.getTracks().forEach((track) => {
          try {
            entry.pc.addTrack(track, stream);
          } catch {
            // A closing peer can reject new tracks; the next call reconnects.
          }
        });
      });
    }

    async function start(wantVideo: boolean) {
      setError(null);
      setWarning(null);

      // Join first so nobody is blocked from the room by a media prompt.
      if (!transport) {
        await connect();
        if (disposed) return;
      }

      const result = await acquireMedia(wantVideo);
      if (disposed) {
        result.stream?.getTracks().forEach((track) => track.stop());
        return;
      }
      if (result.error) {
        setWarning(result.error);
        return;
      }

      localStream = result.stream;
      mediaRef.hasAudio = Boolean(localStream?.getAudioTracks().length);
      mediaRef.hasVideo = Boolean(localStream?.getVideoTracks().length);
      mediaRef.mic = Boolean(localStream?.getAudioTracks()[0]?.enabled);
      mediaRef.cam = Boolean(localStream?.getVideoTracks()[0]?.enabled);
      publishLocalTracks();
      if (result.warning) setWarning(result.warning);
      syncTrackState();
      broadcastState();
    }

    function joinListenOnly() {
      setError(null);
      setWarning("Joined without a microphone or camera.");
      if (!transport) void connect();
    }

    function retry() {
      void start(viewTarget().initialMode === "video");
    }

    function leave() {
      if (disposed) return;
      transport?.send({ type: "bye", from: clientId });
      transport?.close();
      transport = null;
      localStream?.getTracks().forEach((track) => track.stop());
      localStream = null;
      peers.forEach((entry) => entry.pc.close());
      peers.clear();
      closeRef.current();
    }

    function requestDeck() {
      transport?.send({ type: "deck-request", from: clientId });
    }

    function startDeck() {
      const view = viewTarget();
      const next = createStarterDeck(
        `${view.title} · live slides`,
        view.selfId,
        view.selfName
      );
      applyDeck(next, true);
      setEditing(true);
      setSlidesOpen(true);
    }

    function updateDeck(next: CallDeck) {
      const view = viewTarget();
      const presented: CallDeck = {
        ...next,
        presenterId: view.selfId,
        presenterName: view.selfName,
        activeIndex: clampSlideIndex(next.activeIndex, next.slides.length),
        updatedAt: new Date().toISOString(),
      };
      applyDeck(presented, true);
    }

    function goToSlide(index: number) {
      if (!currentDeck) return;
      if (viewTarget().canPresent) {
        updateDeck({ ...currentDeck, activeIndex: index });
      } else {
        setDeck({
          ...currentDeck,
          activeIndex: clampSlideIndex(index, currentDeck.slides.length),
        });
      }
    }

    controlsRef.current = {
      toggleMic,
      toggleCamera,
      retry,
      joinListenOnly,
      leave,
      requestDeck,
      startDeck,
      updateDeck,
      goToSlide,
    };

    const handlePageHide = () => {
      transport?.send({ type: "bye", from: clientId });
    };
    window.addEventListener("pagehide", handlePageHide);

    void start(initialTarget.initialMode === "video");

    return () => {
      disposed = true;
      window.removeEventListener("pagehide", handlePageHide);
      controlsRef.current = null;
      transport?.send({ type: "bye", from: clientId });
      transport?.close();
      peers.forEach((entry) => {
        entry.pc.onicecandidate = null;
        entry.pc.ontrack = null;
        entry.pc.onnegotiationneeded = null;
        entry.pc.close();
        entry.stream.getTracks().forEach((track) => track.stop());
      });
      peers.clear();
      localStream?.getTracks().forEach((track) => track.stop());
    };
  }, [clientId, target.channelKey]);

  // Lock background scrolling and let Escape leave the call, unless the person
  // is mid-edit in a field.
  useEffect(() => {
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      const element = event.target as HTMLElement | null;
      const tag = element?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || element?.isContentEditable) {
        return;
      }
      event.preventDefault();
      controlsRef.current?.leave();
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, []);

  const others = peers.filter((peer) => !peer.isSelf);
  const tileCount = Math.max(peers.length, 1);
  const activeSlide = deck
    ? deck.slides[clampSlideIndex(deck.activeIndex, deck.slides.length)]
    : null;

  const gridClass = useMemo(() => {
    if (tileCount <= 1) return "grid-cols-1";
    if (tileCount === 2) return "grid-cols-1 sm:grid-cols-2";
    if (tileCount <= 4) return "grid-cols-2";
    return "grid-cols-2 xl:grid-cols-3";
  }, [tileCount]);

  const canPresent = target.canPresent;

  const updateSlide = useCallback(
    (patch: Partial<CallSlide>) => {
      if (!deck) return;
      const index = clampSlideIndex(deck.activeIndex, deck.slides.length);
      const slides = deck.slides.map((slide, position) =>
        position === index ? { ...slide, ...patch } : slide
      );
      controlsRef.current?.updateDeck({ ...deck, slides });
    },
    [deck]
  );

  const addSlide = useCallback(() => {
    if (!deck) return;
    const id = `slide-${Date.now().toString(36)}`;
    controlsRef.current?.updateDeck({
      ...deck,
      slides: [
        ...deck.slides,
        { id, title: `Slide ${deck.slides.length + 1}`, body: "" },
      ],
      activeIndex: deck.slides.length,
    });
  }, [deck]);

  const removeSlide = useCallback(() => {
    if (!deck || deck.slides.length <= 1) return;
    const index = clampSlideIndex(deck.activeIndex, deck.slides.length);
    const slides = deck.slides.filter((_, position) => position !== index);
    controlsRef.current?.updateDeck({
      ...deck,
      slides,
      activeIndex: clampSlideIndex(index, slides.length),
    });
  }, [deck]);

  const handleImage = useCallback(
    (file: File | undefined) => {
      if (!file) return;
      if (file.size > 2_000_000) {
        setWarning("Choose an image under 2 MB so it can be saved and shared.");
        return;
      }
      const reader = new FileReader();
      reader.onload = () => {
        if (typeof reader.result === "string") {
          updateSlide({ imageUrl: reader.result });
        }
      };
      reader.readAsDataURL(file);
    },
    [updateSlide]
  );

  return (
    <div
      className="nv-call-shell fixed inset-0 z-[70] flex flex-col text-zinc-100"
      role="dialog"
      aria-modal="true"
      aria-label={`${target.title} call`}
    >
      <div aria-hidden className="nv-call-aurora">
        <span className="nv-call-blob nv-call-blob-a" />
        <span className="nv-call-blob nv-call-blob-b" />
        <span className="nv-call-blob nv-call-blob-c" />
      </div>

      <header className="relative z-10 flex items-start justify-between gap-3 border-b border-white/10 bg-black/20 px-3 py-3 backdrop-blur-xl sm:px-5">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="truncate text-sm font-semibold tracking-tight text-white sm:text-base">
              {target.title}
            </h2>
            {status === "live" ? (
              <span className="flex items-center gap-1 rounded-full border border-rose-400/40 bg-rose-500/15 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-[0.14em] text-rose-200">
                <Radio className="h-3 w-3 animate-pulse" /> Live
              </span>
            ) : status === "connecting" ? (
              <span className="flex items-center gap-1 rounded-full border border-white/15 bg-white/5 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-[0.14em] text-zinc-300">
                <Loader2 className="h-3 w-3 animate-spin" /> Connecting
              </span>
            ) : (
              <span className="rounded-full border border-amber-400/40 bg-amber-500/10 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-[0.14em] text-amber-200">
                Needs attention
              </span>
            )}
          </div>
          <p className="mt-1 truncate text-[11px] text-zinc-400">
            {target.subtitle ? `${target.subtitle} · ` : ""}
            {peers.length} in call ·{" "}
            {transportMode === "local"
              ? target.demo
                ? "demo signaling · open another tab to join"
                : "peer-to-peer on this device"
              : transportMode === "realtime"
                ? "real-time peer-to-peer"
                : "starting secure media"}
          </p>
        </div>
        <button
          type="button"
          onClick={() => controlsRef.current?.leave()}
          className="nv-press rounded-full border border-white/15 bg-white/5 p-2 text-zinc-300 transition-colors hover:bg-white/10 hover:text-white"
          aria-label="Close call"
        >
          <X className="h-4 w-4" />
        </button>
      </header>

      <div className="relative z-10 flex min-h-0 flex-1 flex-col gap-3 p-3 sm:p-4 lg:flex-row">
        <div className="flex min-h-0 flex-1 flex-col gap-2">
          {status === "error" ? (
            <div className="nv-call-card m-auto flex max-w-lg flex-col items-center gap-3 rounded-3xl border border-white/15 bg-zinc-950/70 p-6 text-center shadow-2xl">
              <span className="rounded-2xl border border-amber-400/30 bg-amber-500/10 p-3 text-amber-300">
                <AlertTriangle className="h-6 w-6" />
              </span>
              <div>
                <p className="text-sm font-semibold text-white">
                  We could not open your camera or microphone
                </p>
                <p className="mt-1 text-xs leading-relaxed text-zinc-400">
                  {error}
                </p>
              </div>
              <div className="flex flex-wrap justify-center gap-2">
                <Button onClick={() => controlsRef.current?.retry()}>
                  <Sparkles className="h-4 w-4" /> Try again
                </Button>
                <Button
                  variant="secondary"
                  onClick={() => controlsRef.current?.joinListenOnly()}
                >
                  Join listen-only
                </Button>
              </div>
            </div>
          ) : (
            <>
              <div
                className={cn(
                  "grid min-h-0 flex-1 content-center gap-2",
                  gridClass
                )}
              >
                {peers.length === 0 ? (
                  <div className="nv-call-tile flex aspect-video flex-col items-center justify-center gap-2 rounded-2xl border border-white/10 bg-black/30 text-center">
                    <Loader2 className="h-6 w-6 animate-spin text-indigo-300" />
                    <p className="text-xs text-zinc-300">
                      Opening a secure media session…
                    </p>
                  </div>
                ) : (
                  peers.map((peer) => (
                    <Tile key={peer.id} peer={peer} self={peer.isSelf} />
                  ))
                )}
              </div>
              {warning && (
                <div className="flex items-start gap-2 rounded-xl border border-amber-400/25 bg-amber-500/10 px-3 py-2 text-[11px] text-amber-100">
                  <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                  <span>{warning}</span>
                </div>
              )}
            </>
          )}
        </div>

        {slidesOpen && status !== "error" && (
          <aside className="nv-call-card flex min-h-[20rem] shrink-0 flex-col overflow-hidden rounded-2xl border border-white/10 bg-zinc-950/65 backdrop-blur-xl lg:w-[24rem] xl:w-[30rem]">
            <div className="flex items-center justify-between gap-2 border-b border-white/10 px-3 py-2.5">
              <div className="min-w-0">
                <p className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.16em] text-zinc-400">
                  <Presentation className="h-3.5 w-3.5 text-fuchsia-300" />
                  Live slides
                </p>
                <p className="truncate text-[11px] text-zinc-500">
                  {deck
                    ? `${deck.presenterId === target.selfId ? "You are presenting" : `${deck.presenterName} is presenting`} · ${deck.slides.length} slides`
                    : "No deck shared yet"}
                </p>
              </div>
              <div className="flex items-center gap-1">
                {canPresent && (
                  <Button
                    size="sm"
                    variant={editing ? "primary" : "secondary"}
                    onClick={() => {
                      if (!deck) {
                        controlsRef.current?.startDeck();
                      } else {
                        setEditing((value) => !value);
                      }
                    }}
                  >
                    <Presentation className="h-3.5 w-3.5" />
                    {editing ? "Done" : deck ? "Edit" : "Present"}
                  </Button>
                )}
                <button
                  type="button"
                  onClick={() => setSlidesOpen(false)}
                  className="nv-press rounded-lg border border-white/10 bg-white/5 p-1.5 text-zinc-400 hover:text-white"
                  aria-label="Hide slides"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>

            {deck && activeSlide ? (
              <>
                {editing && canPresent ? (
                  <div className="min-h-0 flex-1 space-y-2.5 overflow-y-auto p-3">
                    <label className="block space-y-1 text-[11px] text-zinc-400">
                      Deck title
                      <input
                        value={deck.title}
                        onChange={(event) =>
                          controlsRef.current?.updateDeck({
                            ...deck,
                            title: event.target.value,
                          })
                        }
                        className="w-full rounded-lg border border-white/10 bg-black/30 px-2.5 py-1.5 text-xs text-zinc-100 outline-none focus:border-fuchsia-400/60"
                      />
                    </label>
                    <div className="flex flex-wrap items-center gap-1.5">
                      {deck.slides.map((slide, index) => (
                        <button
                          key={slide.id}
                          type="button"
                          onClick={() => controlsRef.current?.goToSlide(index)}
                          className={cn(
                            "rounded-full border px-2 py-0.5 text-[10px] font-medium transition-colors",
                            index === deck.activeIndex
                              ? "border-fuchsia-400/50 bg-fuchsia-500/20 text-fuchsia-100"
                              : "border-white/10 bg-white/5 text-zinc-400 hover:text-white"
                          )}
                        >
                          {index + 1}
                        </button>
                      ))}
                      <button
                        type="button"
                        onClick={addSlide}
                        className="rounded-full border border-emerald-400/30 bg-emerald-500/10 px-2 py-0.5 text-[10px] font-medium text-emerald-200"
                      >
                        <Plus className="mr-0.5 inline h-2.5 w-2.5" /> Slide
                      </button>
                      <button
                        type="button"
                        onClick={removeSlide}
                        disabled={deck.slides.length <= 1}
                        className="rounded-full border border-rose-400/30 bg-rose-500/10 px-2 py-0.5 text-[10px] font-medium text-rose-200 disabled:opacity-40"
                      >
                        <Trash2 className="mr-0.5 inline h-2.5 w-2.5" /> Remove
                      </button>
                    </div>
                    <label className="block space-y-1 text-[11px] text-zinc-400">
                      Slide title
                      <input
                        value={activeSlide.title}
                        onChange={(event) => updateSlide({ title: event.target.value })}
                        className="w-full rounded-lg border border-white/10 bg-black/30 px-2.5 py-1.5 text-xs text-zinc-100 outline-none focus:border-fuchsia-400/60"
                      />
                    </label>
                    <label className="block space-y-1 text-[11px] text-zinc-400">
                      Slide notes
                      <textarea
                        value={activeSlide.body}
                        rows={4}
                        onChange={(event) => updateSlide({ body: event.target.value })}
                        className="w-full resize-y rounded-lg border border-white/10 bg-black/30 px-2.5 py-1.5 text-xs leading-relaxed text-zinc-100 outline-none focus:border-fuchsia-400/60"
                      />
                    </label>
                    <label className="block space-y-1 text-[11px] text-zinc-400">
                      Image URL or upload
                      <div className="flex gap-1.5">
                        <input
                          value={activeSlide.imageUrl?.startsWith("data:") ? "" : activeSlide.imageUrl ?? ""}
                          onChange={(event) =>
                            updateSlide({ imageUrl: event.target.value })
                          }
                          placeholder="https://…"
                          className="min-w-0 flex-1 rounded-lg border border-white/10 bg-black/30 px-2.5 py-1.5 text-xs text-zinc-100 outline-none focus:border-fuchsia-400/60"
                        />
                        <label className="nv-press inline-flex cursor-pointer items-center gap-1 rounded-lg border border-white/10 bg-white/5 px-2 text-[10px] text-zinc-300 hover:text-white">
                          <Upload className="h-3 w-3" />
                          Upload
                          <input
                            type="file"
                            accept="image/*"
                            className="sr-only"
                            onChange={(event) =>
                              handleImage(event.target.files?.[0])
                            }
                          />
                        </label>
                      </div>
                    </label>
                    {activeSlide.imageUrl && (
                      <button
                        type="button"
                        onClick={() => updateSlide({ imageUrl: "" })}
                        className="text-[10px] text-zinc-500 underline-offset-2 hover:text-rose-300 hover:underline"
                      >
                        Remove image
                      </button>
                    )}
                  </div>
                ) : (
                  <div className="flex min-h-0 flex-1 flex-col gap-2 p-3">
                    <div className="nv-slide-stage relative flex-1 overflow-hidden rounded-xl border border-white/10">
                      {activeSlide.imageUrl ? (
                        <div
                          className="absolute inset-0 bg-black bg-contain bg-center bg-no-repeat"
                          style={{ backgroundImage: `url(${activeSlide.imageUrl})` }}
                        />
                      ) : (
                        <div className="nv-slide-gradient absolute inset-0 flex flex-col justify-center gap-3 p-5 sm:p-7">
                          <p className="text-[10px] font-semibold uppercase tracking-[0.22em] text-white/60">
                            {deck.title}
                          </p>
                          <h3 className="text-xl font-semibold leading-tight tracking-tight text-white sm:text-2xl">
                            {activeSlide.title}
                          </h3>
                          {activeSlide.body && (
                            <p className="max-w-prose text-xs leading-relaxed text-white/80 sm:text-sm">
                              {activeSlide.body}
                            </p>
                          )}
                          <span className="mt-auto inline-flex w-fit items-center gap-1 rounded-full bg-black/25 px-2 py-0.5 text-[9px] uppercase tracking-wider text-white/70">
                            <ImageIcon className="h-2.5 w-2.5" /> Nivora live deck
                          </span>
                        </div>
                      )}
                      {activeSlide.imageUrl && (
                        <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/80 to-transparent px-3 pb-2 pt-8">
                          <p className="text-xs font-medium text-white">
                            {activeSlide.title}
                          </p>
                        </div>
                      )}
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <Button
                        size="sm"
                        variant="secondary"
                        onClick={() =>
                          controlsRef.current?.goToSlide(
                            clampSlideIndex(
                              deck.activeIndex - 1,
                              deck.slides.length
                            )
                          )
                        }
                        disabled={deck.activeIndex <= 0}
                        aria-label="Previous slide"
                      >
                        <ChevronLeft className="h-3.5 w-3.5" />
                      </Button>
                      <span className="text-[10px] tabular-nums text-zinc-500">
                        Slide {deck.activeIndex + 1} of {deck.slides.length}
                      </span>
                      <Button
                        size="sm"
                        variant="secondary"
                        onClick={() =>
                          controlsRef.current?.goToSlide(
                            clampSlideIndex(
                              deck.activeIndex + 1,
                              deck.slides.length
                            )
                          )
                        }
                        disabled={deck.activeIndex >= deck.slides.length - 1}
                        aria-label="Next slide"
                      >
                        <ChevronRight className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                  </div>
                )}
              </>
            ) : (
              <div className="flex flex-1 flex-col items-center justify-center gap-2 p-6 text-center">
                <span className="nv-float rounded-2xl border border-fuchsia-400/25 bg-fuchsia-500/10 p-3 text-fuchsia-300">
                  <Presentation className="h-6 w-6" />
                </span>
                <p className="text-sm font-medium text-zinc-200">
                  {canPresent ? "Share your first slide" : "Waiting for slides"}
                </p>
                <p className="max-w-xs text-[11px] leading-relaxed text-zinc-500">
                  {canPresent
                    ? "Build a deck with titles, notes, and images, then present it live while you teach."
                    : "The presenter's slides will appear here as soon as they go live."}
                </p>
                {canPresent && (
                  <Button size="sm" onClick={() => controlsRef.current?.startDeck()}>
                    <Plus className="h-3.5 w-3.5" /> Start deck
                  </Button>
                )}
              </div>
            )}
          </aside>
        )}
      </div>

      <footer className="relative z-10 flex flex-wrap items-center justify-center gap-2 border-t border-white/10 bg-black/25 px-3 py-3 backdrop-blur-xl">
        <Button
          variant={media.mic ? "secondary" : "danger"}
          onClick={() => controlsRef.current?.toggleMic()}
          disabled={status === "error"}
          aria-pressed={media.mic}
          aria-label={media.mic ? "Mute microphone" : "Unmute microphone"}
        >
          {media.mic ? (
            <Mic className="h-4 w-4" />
          ) : (
            <MicOff className="h-4 w-4" />
          )}
          <span className="hidden sm:inline">
            {media.mic ? "Mute" : media.hasAudio ? "Unmute" : "Join mic"}
          </span>
        </Button>
        <Button
          variant={media.cam ? "secondary" : "danger"}
          onClick={() => controlsRef.current?.toggleCamera()}
          disabled={status === "error"}
          aria-pressed={media.cam}
          aria-label={media.cam ? "Turn camera off" : "Turn camera on"}
        >
          {media.cam ? (
            <Video className="h-4 w-4" />
          ) : (
            <VideoOff className="h-4 w-4" />
          )}
          <span className="hidden sm:inline">
            {media.cam ? "Camera off" : media.hasVideo ? "Camera on" : "Share video"}
          </span>
        </Button>
        {(target.kind === "room" || target.kind === "group") && (
          <Button
            variant={slidesOpen ? "secondary" : "primary"}
            onClick={() => setSlidesOpen((value) => !value)}
            disabled={status === "error"}
          >
            <Presentation className="h-4 w-4" />
            <span className="hidden sm:inline">
              {slidesOpen ? "Hide slides" : "Slides"}
            </span>
          </Button>
        )}
        <Button
          variant="danger"
          onClick={() => controlsRef.current?.leave()}
          aria-label="Leave call"
        >
          <PhoneOff className="h-4 w-4" />
          <span className="hidden sm:inline">Leave</span>
        </Button>
        {others.length > 0 && (
          <span className="ml-1 hidden items-center gap-1 text-[11px] text-zinc-500 md:flex">
            <Users className="h-3.5 w-3.5" /> {others.length} other
            {others.length === 1 ? "" : "s"}
          </span>
        )}
      </footer>
    </div>
  );
}
