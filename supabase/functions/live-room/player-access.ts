import { requireProfile } from "../_shared/auth.ts";
import type { EdgeContext } from "../_shared/types.ts";

/** Los invitados no tienen perfil: se reconocen por una marca que solo pone el servidor. */
export function isLiveGuest(context: EdgeContext): boolean {
  return context.userClaims?.appMetadata?.live_guest === true;
}

/** Quien juega en una sala: un estudiante o un invitado externo. */
export async function requirePlayer(
  context: EdgeContext,
  requireValidStudentAccess = false,
): Promise<{ id: string }> {
  if (isLiveGuest(context)) return { id: context.userClaims!.id };
  return await requireProfile(context, ["student"], requireValidStudentAccess);
}
