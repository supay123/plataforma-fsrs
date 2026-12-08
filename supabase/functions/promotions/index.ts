import "@supabase/functions-js/edge-runtime.d.ts";
import { handle } from "../_shared/errors.ts";
import { routeRequest } from "../_shared/router.ts";
import { withAppSupabase } from "../_shared/server.ts";
import {
  createPromotion,
  deletePromotion,
  getCatalog,
  listPromotions,
  updatePromotion,
} from "./manage.ts";
import { finishAttempt, getStatus, startAttempt } from "./play.ts";

// Promociones: pruebas públicas por link con precio exclusivo.
// Admin (sesión de administrador):
//   GET    /promotions/catalog?college_id=  grupos → cursos → temas con su cantidad de preguntas
//   GET    /promotions                   lista con tema y personas que la intentaron
//   POST   /promotions                   crea el link
//   PUT    /promotions?id=               edita el link
//   DELETE /promotions?id=               elimina el link y sus intentos
// Público (sin sesión; el dispositivo se identifica con un token anónimo):
//   GET    /promotions/status            pantalla que le corresponde (?promotion_id=&device_token=)
//   POST   /promotions/attempts          empieza un intento y trae sus preguntas
//   POST   /promotions/attempts/finish   califica, guarda el intento y devuelve la pantalla final
export default {
  fetch: withAppSupabase(
    { auth: ["user", "publishable"] },
    (request, context) =>
      handle(() =>
        routeRequest(request, context, "promotions", {
          "GET /catalog": getCatalog,
          "GET /": listPromotions,
          "POST /": createPromotion,
          "PUT /": updatePromotion,
          "DELETE /": deletePromotion,
          "GET /status": getStatus,
          "POST /attempts": startAttempt,
          "POST /attempts/finish": finishAttempt,
        })
      ),
  ),
};
