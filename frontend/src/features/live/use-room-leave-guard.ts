import { useEffect } from "react";
import { useLeaveWarning, usePortalFocus, type LeaveWarning } from "../../components/layout/portal-mode";

const LEAVE_WARNING: LeaveWarning = {
  title: "¿Salir de la sala?",
  body: "Tus estudiantes se quedarán esperando hasta que vuelvas a abrir la sala desde Salas en vivo. Mientras estés fuera, no podrán avanzar.",
  confirmLabel: "Salir de la sala",
};

/**
 * Mientras la sala está en marcha: el menú se reduce, salir por el menú pide confirmación y
 * recargar o cerrar la pestaña muestra el aviso del navegador (que no admite texto propio).
 */
export function useRoomLeaveGuard(active: boolean): void {
  usePortalFocus();
  useLeaveWarning(active ? LEAVE_WARNING : null);
  useEffect(() => {
    if (!active) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [active]);
}
