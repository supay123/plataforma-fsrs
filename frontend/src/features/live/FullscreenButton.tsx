import { Maximize, Minimize } from "lucide-react";
import { useEffect, useState } from "react";

/** Alterna la pantalla completa del dispositivo; no aparece si el navegador no la permite. */
export function FullscreenButton() {
  const [active, setActive] = useState(() => Boolean(document.fullscreenElement));
  useEffect(() => {
    const sync = () => setActive(Boolean(document.fullscreenElement));
    document.addEventListener("fullscreenchange", sync);
    return () => document.removeEventListener("fullscreenchange", sync);
  }, []);
  if (!document.documentElement.requestFullscreen) return null;

  const label = active ? "Salir de pantalla completa" : "Pantalla completa";
  const Icon = active ? Minimize : Maximize;
  return <button type="button" aria-label={label} title={label} className="grid h-10 w-10 place-items-center rounded-xl text-fg-muted transition hover:bg-sunken hover:text-fg"
    onClick={() => void (active ? document.exitFullscreen() : document.documentElement.requestFullscreen()).catch(() => undefined)}>
    <Icon aria-hidden="true" className="h-5 w-5" />
  </button>;
}
