import { writeAudit } from "../_shared/auth.ts";
import { RPCS } from "../_shared/database.constants.ts";
import { AppError, json, readJson } from "../_shared/errors.ts";
import type { EdgeContext } from "../_shared/types.ts";
import { closeOpenRooms } from "../live-room/close-active-rooms.ts";
import type { UpdateStudentRoleBody } from "./interfaces.ts";
import { requireStudent } from "./student.ts";

/**
 * PUT /admin-student-account/role
 * Cambia entre estudiante y anfitrión. Borra al instante los datos propios del
 * rol que deja (el historial de práctica, o las salas y sus resultados) y cierra
 * sus sesiones: deberá entrar por el acceso de su nuevo rol.
 */
export async function updateStudentRole(
  request: Request,
  context: EdgeContext,
): Promise<Response> {
  const body = await readJson<UpdateStudentRoleBody>(request);
  const { admin, studentId, role: currentRole } = await requireStudent(
    context,
    body.user_id,
  );
  const role = body.role;
  if ((role !== "student" && role !== "host") || role === currentRole) {
    throw new AppError(
      400,
      "invalid_role",
      "The new role must be the other one of student or host.",
      { field: "role" },
    );
  }

  // Antes de borrar las salas, para que quienes estén dentro se enteren.
  if (currentRole === "host") await closeOpenRooms(context, studentId);

  const { error } = await context.supabaseAdmin.rpc(RPCS.changeLearnerRole, {
    p_user_id: studentId,
    p_role: role,
  });
  if (error) throw new AppError(500, "role_change_failed", error.message);

  const { error: metadataError } = await context.supabaseAdmin.auth.admin
    .updateUserById(studentId, { app_metadata: { role } });
  if (metadataError) {
    throw new AppError(500, "role_change_failed", metadataError.message);
  }
  const { error: revokeError } = await context.supabaseAdmin.rpc(
    RPCS.revokeUserSessions,
    { p_user_id: studentId },
  );
  if (revokeError) {
    throw new AppError(500, "role_change_failed", revokeError.message);
  }

  await writeAudit(context, admin, "user.role_changed", "profile", studentId, {
    from: currentRole,
    to: role,
  });
  return json({ role });
}
