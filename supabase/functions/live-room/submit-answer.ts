import { requireProfile } from "../_shared/auth.ts";
import { RPCS } from "../_shared/database.constants.ts";
import { AppError, json, readJson } from "../_shared/errors.ts";
import type { EdgeContext } from "../_shared/types.ts";
import { option, uuid } from "../_shared/validation.ts";
import type { SubmitAnswerBody } from "./interfaces.ts";
import { liveRpcFailure } from "./room-access.ts";

/**
 * POST /live-room/rooms/answer
 * El estudiante responde la pregunta abierta; solo cuenta la primera respuesta.
 * No revela si acertó: eso llega al cerrar la pregunta. El anfitrión recibe el
 * conteo actualizado por alternativa, que emite la propia función SQL dentro de
 * la transacción para que salga exacto y en orden. Errores: `question_closed`,
 * `already_answered`, `not_in_room`.
 */
export async function submitAnswer(
  request: Request,
  context: EdgeContext,
): Promise<Response> {
  const student = await requireProfile(context, ["student"], true);
  const body = await readJson<SubmitAnswerBody>(request);
  const roomId = uuid(body.room_id, "room_id");
  const selectedOption = option(body.selected_option);
  if (!Number.isInteger(body.position) || (body.position as number) < 1) {
    throw new AppError(
      400,
      "validation_error",
      "position must be a positive integer.",
      { field: "position" },
    );
  }

  const { error } = await context.supabaseAdmin.rpc(
    RPCS.liveSubmitAnswer,
    {
      p_room_id: roomId,
      p_player_id: student.id,
      p_position: body.position as number,
      p_option: selectedOption,
    },
  );
  if (error) throw liveRpcFailure(error);

  return json({ status: "recorded" });
}
