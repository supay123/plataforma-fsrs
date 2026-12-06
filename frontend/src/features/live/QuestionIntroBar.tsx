import { useEffect, useState } from "react";
import { QUESTION_INTRO_SECONDS } from "./quiz-model";

/** Barra al pie de la pantalla que se llena mientras la pregunta se muestra sola; termina justo cuando aparecen las alternativas. */
export function QuestionIntroBar({ startsAt }: { startsAt: number }) {
  const [started] = useState(() => Date.now());
  const [filling, setFilling] = useState(false);
  const total = QUESTION_INTRO_SECONDS * 1000;
  const alreadyFilled = Math.min(100, Math.max(0, ((total - (startsAt - started)) / total) * 100));
  useEffect(() => {
    const frame = requestAnimationFrame(() => setFilling(true));
    return () => cancelAnimationFrame(frame);
  }, []);

  return <div role="progressbar" aria-label="Tiempo para que empiece la pregunta" aria-valuemin={0} aria-valuemax={100} className="fixed inset-x-0 bottom-0 z-50 h-2 bg-sunken">
    <div className="h-full bg-primary ease-linear" style={{ width: filling ? "100%" : `${alreadyFilled}%`, transition: filling ? `width ${Math.max(0, startsAt - started)}ms linear` : undefined }} />
  </div>;
}
