import { useEffect, useRef } from "react";
import { supabase } from "../../lib/supabase/client";

/**
 * La sala vive mientras su pestaña esté abierta: al cerrarla (o recargarla) se cierra la sala.
 * `pagehide` no admite esperar a nada, así que se envía con `keepalive` y el token ya guardado.
 */
export function useCloseRoomOnTabClose(roomId: string | null) {
  const accessToken = useRef<string | null>(null);

  useEffect(() => {
    void supabase.auth.getSession().then(({ data }) => { accessToken.current = data.session?.access_token ?? null; });
    const { data: subscription } = supabase.auth.onAuthStateChange((_event, session) => { accessToken.current = session?.access_token ?? null; });
    return () => subscription.subscription.unsubscribe();
  }, []);

  useEffect(() => {
    if (!roomId) return;
    const closeRoom = () => {
      if (!accessToken.current) return;
      void fetch(`${import.meta.env.VITE_SUPABASE_URL}/functions/v1/live-room/rooms/close`, {
        method: "POST",
        keepalive: true,
        headers: { Authorization: `Bearer ${accessToken.current}`, apikey: import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY, "Content-Type": "application/json" },
        body: JSON.stringify({ room_id: roomId }),
      });
    };
    window.addEventListener("pagehide", closeRoom);
    return () => window.removeEventListener("pagehide", closeRoom);
  }, [roomId]);
}
