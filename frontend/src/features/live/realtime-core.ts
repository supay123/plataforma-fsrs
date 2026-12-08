import type { SupabaseClient } from "@supabase/supabase-js";
import type { AnswerCounts, AnswerOption, LiveQuestion } from "./api";

/** Solo lo que usamos del cliente, para poder probar esta capa con uno falso. */
export type RealtimeClient = Pick<SupabaseClient, "channel" | "removeChannel">;

export type ConnectionStatus = "connecting" | "connected" | "disconnected";
export type PresenceRole = "host" | "player";

export interface PlayerResult {
  is_correct: boolean; points_earned: number; total_points: number; position: number;
  /** La pregunta se cerró porque se acabó su tiempo (no la cerró antes el anfitrión). */
  time_expired: boolean;
}

/** Eventos del canal de la sala (`live-room:<sala>`). */
export type RoomEvent =
  | { type: "question_opened"; payload: { position: number; question_count: number; timer_seconds: number | null; started_at: string; server_now: string; question: LiveQuestion } }
  | { type: "question_closed"; payload: { position: number; results: Record<string, PlayerResult> } }
  | { type: "room_finished"; payload: Record<string, never> }
  | { type: "final_revealed"; payload: { results: Record<string, { points: number; position: number }> } }
  | { type: "room_closed"; payload: Record<string, never> }
  | { type: "player_removed"; payload: { player_id: string } }
  | { type: "presence_join"; key: string; role: PresenceRole }
  | { type: "presence_leave"; key: string; role: PresenceRole };

/** Eventos del canal del anfitrión (`live-room-host:<sala>`). */
export type HostEvent =
  | { type: "player_joined"; payload: { player_id: string; display_name: string; is_guest: boolean } }
  | { type: "player_left"; payload: { player_id: string } }
  | { type: "answer_counts"; payload: AnswerCounts & { counts: Record<AnswerOption, number> } };

export const ROOM_EVENT_TYPES = ["question_opened", "question_closed", "room_finished", "final_revealed", "room_closed", "player_removed"] as const;
export const HOST_EVENT_TYPES = ["player_joined", "player_left", "answer_counts"] as const;

export const roomChannelName = (roomId: string) => `live-room:${roomId}`;

interface PresenceEntry { role?: PresenceRole }
interface ChannelOptions<TEvent> {
  topic: string;
  eventTypes: readonly string[];
  /** Con presencia, la clave identifica a quien se conecta (su id de usuario). */
  presence?: { key: string; role: PresenceRole };
  onEvent: (event: TEvent) => void;
  onStatusChange: (status: ConnectionStatus) => void;
}

/**
 * Abre un canal privado y devuelve cómo cerrarlo. Cada canal avisa por separado
 * si se cae (`disconnected`); quien lo usa debe volver a pedir el estado a la API
 * al reconectar, porque los avisos perdidos no se reenvían.
 */
export function openChannel<TEvent>(client: RealtimeClient, options: ChannelOptions<TEvent>): () => void {
  const channel = client.channel(options.topic, {
    config: { private: true, ...(options.presence ? { presence: { key: options.presence.key } } : {}) },
  });
  for (const type of options.eventTypes) {
    channel.on("broadcast", { event: type }, (message) => options.onEvent({ type, payload: message.payload } as TEvent));
  }
  if (options.presence) {
    const emit = (type: "presence_join" | "presence_leave", key: string, entries: unknown) => {
      const role = (Array.isArray(entries) ? (entries[0] as PresenceEntry | undefined)?.role : undefined) ?? "player";
      options.onEvent({ type, key, role } as TEvent);
    };
    channel.on("presence", { event: "join" }, ({ key, newPresences }) => emit("presence_join", key, newPresences));
    channel.on("presence", { event: "leave" }, ({ key, leftPresences }) => emit("presence_leave", key, leftPresences));
  }
  options.onStatusChange("connecting");
  void channel.subscribe((status) => {
    if (status === "SUBSCRIBED") {
      options.onStatusChange("connected");
      if (options.presence) void channel.track({ role: options.presence.role });
    } else if (status === "CHANNEL_ERROR" || status === "TIMED_OUT" || status === "CLOSED") {
      options.onStatusChange("disconnected");
    }
  });
  return () => { void client.removeChannel(channel); };
}

/** Une el estado de varios canales: conectado solo si todos lo están. */
export function combineStatuses(count: number, onChange: (status: ConnectionStatus) => void) {
  const statuses: ConnectionStatus[] = Array.from({ length: count }, () => "connecting");
  let last: ConnectionStatus | null = null;
  return (index: number) => (status: ConnectionStatus) => {
    statuses[index] = status;
    const combined: ConnectionStatus = statuses.includes("disconnected") ? "disconnected" : statuses.every((item) => item === "connected") ? "connected" : "connecting";
    if (combined !== last) { last = combined; onChange(combined); }
  };
}
