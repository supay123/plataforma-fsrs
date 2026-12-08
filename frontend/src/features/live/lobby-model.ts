import type { HostEvent, RoomEvent } from "./realtime-core";

export interface LobbyPlayer { displayName: string; isGuest: boolean; online: boolean }
export interface FeedEntry { id: number; playerId: string; kind: "joined" | "left"; text: string }
export interface LobbyState {
  /** Estudiantes dentro de la sala (según el servidor), con si tienen la conexión en vivo abierta. */
  players: Record<string, LobbyPlayer>;
  /** Quienes ya avisaron su presencia pero aún no figuran en `players` (el aviso de presencia puede llegar antes). */
  pendingOnline: string[];
  feed: FeedEntry[];
  nextFeedId: number;
  /** Cuándo (ms) se avisó por última vez de cada estudiante y tipo, para no repetir el mismo mensaje. */
  lastNoticeAt: Record<string, number>;
}

export type LobbyAction =
  | { type: "reset"; players: Array<{ player_id: string; display_name: string; is_guest: boolean; left: boolean }> }
  | { type: "host_event"; event: HostEvent; now: number }
  | { type: "room_event"; event: RoomEvent; now: number };

export const FEED_LIMIT = 8;
// El mismo estudiante dispara dos avisos al entrar (el de la API y el de presencia): se muestra uno.
export const NOTICE_DEDUPE_MS = 4000;

export const emptyLobby: LobbyState = { players: {}, pendingOnline: [], feed: [], nextFeedId: 1, lastNoticeAt: {} };

function addNotice(state: LobbyState, playerId: string, kind: FeedEntry["kind"], displayName: string, now: number): LobbyState {
  const key = `${playerId}:${kind}`;
  const last = state.lastNoticeAt[key];
  if (last !== undefined && now - last < NOTICE_DEDUPE_MS) return state;
  const text = kind === "joined" ? `${displayName} se acaba de conectar` : `${displayName} se acaba de ir`;
  return {
    ...state,
    feed: [{ id: state.nextFeedId, playerId, kind, text }, ...state.feed].slice(0, FEED_LIMIT),
    nextFeedId: state.nextFeedId + 1,
    lastNoticeAt: { ...state.lastNoticeAt, [key]: now },
  };
}

export function lobbyReducer(state: LobbyState, action: LobbyAction): LobbyState {
  if (action.type === "reset") {
    // Al volver a pedir el estado se conserva quién está conectado: eso solo lo sabe la presencia.
    const players: LobbyState["players"] = {};
    for (const player of action.players) {
      if (player.left) continue;
      players[player.player_id] = { displayName: player.display_name, isGuest: player.is_guest, online: state.players[player.player_id]?.online ?? state.pendingOnline.includes(player.player_id) };
    }
    return { ...state, players, pendingOnline: state.pendingOnline.filter((id) => !(id in players)) };
  }

  if (action.type === "host_event") {
    const { event, now } = action;
    if (event.type === "player_joined") {
      const { player_id: playerId, display_name: displayName, is_guest: isGuest } = event.payload;
      const online = state.players[playerId]?.online ?? state.pendingOnline.includes(playerId);
      const next = { ...state, players: { ...state.players, [playerId]: { displayName, isGuest, online } }, pendingOnline: state.pendingOnline.filter((id) => id !== playerId) };
      return addNotice(next, playerId, "joined", displayName, now);
    }
    if (event.type === "player_left") {
      const player = state.players[event.payload.player_id];
      if (!player) return state;
      const rest = Object.fromEntries(Object.entries(state.players).filter(([id]) => id !== event.payload.player_id));
      return addNotice({ ...state, players: rest }, event.payload.player_id, "left", player.displayName, now);
    }
    return state;
  }

  const { event, now } = action;
  if (event.type !== "presence_join" && event.type !== "presence_leave") return state;
  if (event.role !== "player") return state;
  const player = state.players[event.key];
  if (event.type === "presence_join") {
    if (!player) return state.pendingOnline.includes(event.key) ? state : { ...state, pendingOnline: [...state.pendingOnline, event.key] };
    if (player.online) return state;
    return addNotice({ ...state, players: { ...state.players, [event.key]: { ...player, online: true } } }, event.key, "joined", player.displayName, now);
  }
  if (!player) return { ...state, pendingOnline: state.pendingOnline.filter((id) => id !== event.key) };
  if (!player.online) return state;
  return addNotice({ ...state, players: { ...state.players, [event.key]: { ...player, online: false } } }, event.key, "left", player.displayName, now);
}

export const connectedCount = (state: LobbyState) => Object.values(state.players).filter((player) => player.online).length;
export const insideCount = (state: LobbyState) => Object.keys(state.players).length;

export type LobbyLimit = "ok" | "lag_warning" | "too_many";
/** Con más estudiantes que el aviso, advertencia; con más que el máximo, no se puede empezar. */
export function lobbyLimit(inside: number, room: { lag_warning_students: number; max_students: number }): LobbyLimit {
  if (inside > room.max_students) return "too_many";
  if (inside > room.lag_warning_students) return "lag_warning";
  return "ok";
}
