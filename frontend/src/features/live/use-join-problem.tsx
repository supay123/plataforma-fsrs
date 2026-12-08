import { useModal } from "../../components/ui/use-modal";
import { useToast } from "../../components/ui/use-toast";
import { normalizeError } from "../../lib/api/errors";

// Qué se le dice a quien no pudo entrar, según el motivo.
const JOIN_PROBLEMS: Record<string, { title: string; body: string }> = {
  room_not_found: { title: "Código no encontrado", body: "El código no existe o está mal escrito. Revísalo e inténtalo de nuevo." },
  room_started: { title: "No puedes entrar", body: "La sala ya empezó y ya no es posible ingresar a ella." },
  not_in_group: { title: "No puedes entrar", body: "Esta sala es de otro grupo. Solo entran los estudiantes del grupo del anfitrión." },
  already_in_other_room: { title: "Ya estás en otra sala", body: "Primero sal de la otra sala para poder entrar a esta." },
  guests_not_allowed: { title: "No puedes entrar", body: "Esta sala no admite personas externas." },
  name_taken: { title: "Ese nombre ya está en la sala", body: "Escribe otro nombre para que no se confundan." },
  room_full: { title: "La sala está llena", body: "Ya no entran más personas en esta sala." },
};

/** Explica por qué no se pudo entrar a una sala y devuelve el código del error. */
export function useJoinProblem() {
  const modal = useModal();
  const toast = useToast();
  return async (error: unknown): Promise<string> => {
    const { code, message } = await normalizeError(error);
    const problem = JOIN_PROBLEMS[code];
    if (problem) modal.info({ title: problem.title, body: <p>{problem.body}</p> });
    else toast.error(message);
    return code;
  };
}
