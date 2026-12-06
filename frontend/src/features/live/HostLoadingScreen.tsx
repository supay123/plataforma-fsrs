import { useEffect, useState } from "react";
import { ProgressBar } from "../../components/ui";
import { PracticeMascot } from "../sessions/PracticeMascot";

/** Pantalla de carga sin mensaje: la mascota y una barra que se llena según `progress` (0–100). */
export function HostLoadingScreen({ progress }: { progress: number }) {
  // La barra parte de 0 al aparecer: sin esto el primer valor se pintaría de golpe, sin animación.
  const [shown, setShown] = useState(0);
  useEffect(() => {
    const frame = requestAnimationFrame(() => setShown(progress));
    return () => cancelAnimationFrame(frame);
  }, [progress]);

  return <div role="status" aria-busy="true" aria-label="Cargando la sala" className="grid justify-items-center gap-8 pt-16">
    <PracticeMascot mood="thinking" event="loading" eventKey={1} size={140} />
    <div className="w-full max-w-md"><ProgressBar value={shown} label="Progreso de carga" /></div>
  </div>;
}
