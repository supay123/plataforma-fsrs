import type { User } from "@supabase/supabase-js";

/** Cuenta temporal de un externo: sin perfil, solo sirve para la sala a la que entró. */
export const isLiveGuest = (user: Pick<User, "app_metadata"> | null | undefined) => user?.app_metadata?.live_guest === true;
