import clsx from "clsx";
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { PracticeMascot } from "../../features/sessions/PracticeMascot";
import { CurtainContext } from "./curtain-context";
import { ProgressBar } from "./index";

/** Lo mínimo que se queda abajo: que se vea el saltito y no parpadee. */
const MINIMUM_MILLISECONDS = 900;
/** Desde aquí la carga ya es notoria: la mascota se pone a hacer algo. */
const BUSY_AFTER_MILLISECONDS = 1200;
/** Desde aquí es larga: aparece la barra. */
const BAR_AFTER_MILLISECONDS = 3500;
// Si termina con la barra a la vista, se deja llegar al final antes de subir.
const BAR_COMPLETION_MILLISECONDS = 300;
const BAR_STEP_MILLISECONDS = 300;
// La barra avanza cada vez más despacio y no pasa de aquí hasta que la carga termina de verdad.
const BAR_CEILING = 92;

type Stage = "hop" | "busy" | "bar";

function Curtain({ loading }: { loading: boolean }) {
  const [down, setDown] = useState(false);
  const [stage, setStage] = useState<Stage>("hop");
  const [progress, setProgress] = useState(0);
  const [drops, setDrops] = useState(0);
  const lowered = useRef(0);

  if (loading && !down) {
    setDown(true);
    setStage("hop");
    setProgress(0);
    setDrops(drops + 1);
  }

  useEffect(() => {
    if (!down) return;
    lowered.current = Date.now();
    const busy = window.setTimeout(() => setStage("busy"), BUSY_AFTER_MILLISECONDS);
    const bar = window.setTimeout(() => setStage("bar"), BAR_AFTER_MILLISECONDS);
    return () => { window.clearTimeout(busy); window.clearTimeout(bar); };
  }, [down, drops]);

  useEffect(() => {
    if (!down || stage !== "bar" || !loading) return;
    const timer = window.setInterval(() => setProgress((value) => value + (BAR_CEILING - value) * 0.12), BAR_STEP_MILLISECONDS);
    return () => window.clearInterval(timer);
  }, [down, stage, loading]);

  useEffect(() => {
    if (loading || !down) return;
    const remaining = Math.max(0, MINIMUM_MILLISECONDS - (Date.now() - lowered.current));
    let raise = 0;
    const complete = window.setTimeout(() => {
      setProgress(100);
      raise = window.setTimeout(() => setDown(false), stage === "bar" ? BAR_COMPLETION_MILLISECONDS : 0);
    }, remaining);
    return () => { window.clearTimeout(complete); window.clearTimeout(raise); };
  }, [loading, down, stage]);

  // La mascota se queda montada después de la primera vez: así no tarda en aparecer en la siguiente carga.
  if (drops === 0) return null;
  return <div role={down ? "status" : undefined} aria-label={down ? "Cargando" : undefined} aria-busy={down} aria-hidden={!down}
    className={clsx("fixed inset-0 z-[55] grid place-content-center justify-items-center gap-8 rounded-b-[2.5rem] border-b-4 border-primary bg-blocks px-6 text-on-blocks transition-[translate,visibility] duration-500 ease-in-out motion-reduce:transition-none",
      down ? "visible translate-y-0" : "invisible -translate-y-[105%]")}>
    <PracticeMascot mood={stage === "hop" ? "happy" : "thinking"} eventKey={drops} size={150} />
    <div className={clsx("w-[min(24rem,80vw)] transition-opacity duration-300", stage === "bar" ? "opacity-100" : "opacity-0")}>
      {stage === "bar" && <ProgressBar value={Math.round(progress)} label="Progreso de carga" />}
    </div>
  </div>;
}

/** Un solo telón para toda la app; las pantallas lo bajan con `useCurtain`. */
export function CurtainProvider({ children }: { children: ReactNode }) {
  const [active, setActive] = useState<ReadonlySet<string>>(() => new Set());
  const register = useCallback((id: string, loading: boolean) => setActive((current) => {
    if (current.has(id) === loading) return current;
    const next = new Set(current);
    if (loading) next.add(id); else next.delete(id);
    return next;
  }), []);

  return <CurtainContext.Provider value={register}>
    {children}
    <Curtain loading={active.size > 0} />
  </CurtainContext.Provider>;
}
