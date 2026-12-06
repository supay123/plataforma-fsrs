import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useReducer, useRef, useState } from "react";
import { supabase } from "../../lib/supabase/client";
import { getRoomState, type AnswerCounts, type HostRoomState } from "./api";
import { subscribeAsHost } from "./host-realtime";
import { emptyLobby, lobbyReducer } from "./lobby-model";
import { pickAnswerCounts } from "./quiz-model";
import type { ConnectionStatus } from "./realtime-core";
import { roomStateQueryKey } from "./room-queries";

// Red de seguridad: los avisos perdidos no se reenvían, así que el estado se pide de nuevo de vez en cuando.
const SAFETY_REFRESH_MILLISECONDS = 20_000;

/**
 * Estado en vivo de la sala del anfitrión: lo que dice el servidor más los avisos de Realtime.
 * Al reconectarse vuelve a pedir el estado, porque los avisos de mientras tanto no se reenvían.
 */
export function useHostRoom(roomId: string, hostId: string) {
  const queryClient = useQueryClient();
  const state = useQuery({
    queryKey: roomStateQueryKey(roomId),
    queryFn: async () => (await getRoomState(roomId)) as HostRoomState,
    refetchInterval: SAFETY_REFRESH_MILLISECONDS,
  });
  const [lobby, dispatch] = useReducer(lobbyReducer, emptyLobby);
  const [status, setStatus] = useState<ConnectionStatus>("connecting");
  const [liveCounts, setLiveCounts] = useState<AnswerCounts | null>(null);
  const wasDisconnected = useRef(false);

  useEffect(() => {
    if (state.data) dispatch({ type: "reset", players: state.data.players });
  }, [state.data]);

  useEffect(() => subscribeAsHost(supabase, {
    roomId,
    userId: hostId,
    onRoomEvent: (event) => dispatch({ type: "room_event", event, now: Date.now() }),
    onHostEvent: (event) => {
      dispatch({ type: "host_event", event, now: Date.now() });
      if (event.type === "answer_counts") setLiveCounts(event.payload);
    },
    onStatusChange: (next) => {
      setStatus(next);
      if (next === "connected" && wasDisconnected.current) void queryClient.invalidateQueries({ queryKey: roomStateQueryKey(roomId) });
      wasDisconnected.current = next === "disconnected";
    },
  }), [roomId, hostId, queryClient]);

  const counts = pickAnswerCounts(state.data?.answer_counts ?? null, liveCounts, state.data?.room.current_position ?? 0);
  return { state, lobby, status, counts };
}
