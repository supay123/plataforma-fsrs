export interface CreateInvitationBody {
  email?: unknown;
  /** Grupo fijado por el administrador; si falta, el estudiante lo elige. */
  teacher_id?: unknown;
  /** Solo por compatibilidad con clientes antiguos que elegían institución. */
  college_id?: unknown;
  /** true para invitar a un anfitrión del modo en vivo en lugar de un estudiante. */
  is_host?: unknown;
  access_valid_from?: unknown;
  access_valid_until?: unknown;
}

export interface ResendInvitationBody {
  invitation_id?: unknown;
}
