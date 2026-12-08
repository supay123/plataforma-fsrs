import { invokeFunction } from "../../lib/api/functions";
import { supabase } from "../../lib/supabase/client";
import type { RoomSummary } from "./api";

/** POST /live-guest/check: si con ese código se puede entrar como invitado. */
export const checkGuestCode = (code: string) => invokeFunction<{ code: string }, { code: string }>("live-guest/check", { code });

/** POST /live-guest/join: crea la cuenta temporal, entra a la sala y deja su sesión iniciada. */
export async function joinAsGuest(code: string, name: string): Promise<void> {
  const { session } = await invokeFunction<{ session: { access_token: string; refresh_token: string }; room: RoomSummary }, { code: string; name: string }>("live-guest/join", { code, name });
  const { error } = await supabase.auth.setSession({ access_token: session.access_token, refresh_token: session.refresh_token });
  if (error) throw error;
}
