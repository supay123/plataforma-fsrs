import "@supabase/functions-js/edge-runtime.d.ts";
import { withAppSupabase } from "../_shared/server.ts";
import { handle } from "../_shared/errors.ts";
import { routeRequest } from "../_shared/router.ts";
import { checkCode } from "./check-code.ts";
import { joinAsGuest } from "./join.ts";

// Invitados externos al modo en vivo (sin cuenta en la plataforma):
//   POST /live-guest/check  indica si con ese código se puede entrar como invitado
//   POST /live-guest/join   crea la cuenta temporal con su nombre y entra a la sala
// Dentro de la sala usan las rutas de jugador de `live-room`.
export default {
  fetch: withAppSupabase(
    { auth: "publishable" },
    (request, context) =>
      handle(() =>
        routeRequest(request, context, "live-guest", {
          "POST /check": checkCode,
          "POST /join": joinAsGuest,
        })
      ),
  ),
};
