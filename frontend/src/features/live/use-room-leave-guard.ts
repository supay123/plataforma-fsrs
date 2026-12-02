import { useEffect } from "react";
import { useLeaveWarning, usePortalFocus, type LeaveWarning } from "../../components/layout/portal-mode";

export const HOST_LEAVE_WARNING: LeaveWarning = {
  title: "¿Salir de la sala?",
  body: "Tus estudiantes se quedarán esperando hasta que vuelvas a abrir la sala desde Salas en vivo. Mientras estés fuera, no podrán avanzar.",
  confirmLabel: "Salir de la sala",
};

export const STUDENT_LEAVE_WARNING: LeaveWarning = {
  title: "¿Salir de la sala?",
  body: "Mientras estés fuera no verás las preguntas ni podrás responder, y tu tiempo seguirá corriendo. Puedes volver desde En vivo mientras la sala siga abierta.",
  confirmLabel: "Salir de la sala",
};

/**
 * Mientras la sala está en marcha: el menú se reduce, salir por el menú pide confirmación y
 * recargar o cerrar la pestaña muestra el aviso del navegador (que no admite texto propio).
 * `warning` debe ser una constante del módulo, no un objeto nuevo en cada render.
 */
export function useRoomLeaveGuard(active: boolean, warning: LeaveWarning = HOST_LEAVE_WARNING): void {
  usePortalFocus();
  useLeaveWarning(active ? warning : null);
  useEffect(() => {
    if (!active) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [active]);
}
