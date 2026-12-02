import { useQuery } from "@tanstack/react-query";
import { getLiveSettings } from "./api";

/** Configuración del modo en vivo de la institución del usuario (anfitrión o estudiante); `enabled` false si no aplica. */
export function useLiveSettings(enabled: boolean) {
  return useQuery({ queryKey: ["live-settings", "own"], queryFn: () => getLiveSettings(), enabled, staleTime: 5 * 60 * 1000 });
}
