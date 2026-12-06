import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useReducer, useRef, useState } from "react";
import { supabase } from "../../lib/supabase/client";
import { getRoomState, type PlayerRoomState } from "./api";
import type { ConnectionStatus } from "./realtime-core";
import { roomStateQueryKey } from "./room-queries";
import { initialStudentRoom, studentRoomReducer } from "./student-room-model";
import { subscribeAsStudent } from "./student-realtime";

// Red de seguridad: los avisos perdidos no se reenvían, así que el estado se pide de nuevo de vez en cuando.
const SAFETY_REFRESH_MILLISECONDS = 20_000;

/**
 * Estado en vivo de la sala del estudiante: lo que dice el servidor más los avisos de Realtime.
 * Al reconectarse vuelve a pedir el estado, porque los avisos de mientras tanto no se reenvían.
 * Solo abre el canal de la sala (ver `student-realtime.ts`).
 */
export function useStudentRoom(roomId: string, userId: string) {
  const queryClient = useQueryClient();
  const state = useQuery({
    queryKey: roomStateQueryKey(roomId),
    queryFn: async () => (await getRoomState(roomId)) as PlayerRoomState,
    refetchInterval: SAFETY_REFRESH_MILLISECONDS,
    retry: false,
  });
  const [model, dispatch] = useReducer(studentRoomReducer, initialStudentRoom);
  const [connection, setConnection] = useState<ConnectionStatus>("connecting");
  const wasDisconnected = useRef(false);

  useEffect(() => {
    if (state.data) dispatch({ type: "server_state", state: state.data, receivedAt: state.dataUpdatedAt });
  }, [state.data, state.dataUpdatedAt]);

  useEffect(() => subscribeAsStudent(supabase, {
    roomId,
    userId,
    onEvent: (event) => dispatch({ type: "event", event, playerId: userId, now: Date.now() }),
    onStatusChange: (next) => {
      setConnection(next);
      if (next === "connected" && wasDisconnected.current) void queryClient.invalidateQueries({ queryKey: roomStateQueryKey(roomId) });
      wasDisconnected.current = next === "disconnected";
    },
  }), [roomId, userId, queryClient]);

  return { model, dispatch, connection, error: state.error };
}
