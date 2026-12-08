import clsx from "clsx";
import { Check, X } from "lucide-react";
import type { ReactNode } from "react";
import { Button } from "../../components/ui";
import { MathText } from "../../lib/math";
import { MascotAdvice } from "../mascot/MascotAdvice";
import type { AnswerOption, LiveQuestion } from "./api";
import { LiveTip } from "./LiveTip";
import type { PlayerResult } from "./realtime-core";

// Más grande que la mascota de un consejo normal. Se logra con `size`, no con la opción `emphasized` de MascotAdvice: esa escala el contenedor con CSS y
// el lienzo 3D mide su tamaño ya escalado, así que se dibuja demasiado grande y el contenedor recorta la cabeza.
const MASCOT_SIZE = 90;

/** Pantalla de espera: la mascota con su mensaje, un consejo que rota y, si hace falta, un botón. */
export function StudentWaitingView({ children = "", mood = "idle", event, eventKey, onLeave, leaving }: { children?: ReactNode; mood?: "idle" | "happy" | "thinking"; event?: "correct" | "loading"; eventKey?: number; onLeave?: () => void; leaving?: boolean }) {
  return <div className="grid justify-items-center gap-6 py-6">
    <MascotAdvice bare mood={mood} event={event} eventKey={eventKey} size={MASCOT_SIZE}>{children}</MascotAdvice>
    <LiveTip />
    {onLeave && <Button type="button" variant="primary" disabled={leaving} onClick={onLeave}>Salir de la sala</Button>}
  </div>;
}

/** Ya respondió: dice qué eligió y espera a que el anfitrión cierre la pregunta. Sin consejo ni botón de salida. */
export function StudentAnsweredView({ option, position }: { option: AnswerOption | null; position: number }) {
  return <div className="grid justify-items-center gap-6 py-6">
    <MascotAdvice bare mood="thinking" event="loading" eventKey={position} size={MASCOT_SIZE}>
      {option ? `Elegiste la ${option}. ` : ""}Espera a que la pregunta finalice para ver tus resultados.
    </MascotAdvice>
  </div>;
}

const plural = (count: number) => `${count} ${count === 1 ? "punto" : "puntos"}`;

/** Resplandor que entra desde los bordes de la pantalla, como en un videojuego. No tapa nada ni recibe clics. */
function ResultGlow({ correct }: { correct: boolean }) {
  return <div aria-hidden data-testid="result-glow" data-result={correct ? "correct" : "wrong"}
    className={clsx("pointer-events-none fixed inset-0 z-40 animate-result-glow", correct
      ? "shadow-[inset_0_0_63px_17px_color-mix(in_oklab,var(--color-success)_45%,transparent)]"
      : "shadow-[inset_0_0_63px_17px_color-mix(in_oklab,var(--color-danger)_45%,transparent)]")} />;
}

/** La alternativa que eligió, en verde o rojo. Nunca se muestra cuál era la correcta: eso lo explica el anfitrión. */
function ChosenOption({ option, text, correct }: { option: AnswerOption; text: string; correct: boolean }) {
  const Icon = correct ? Check : X;
  return <div className={clsx("flex w-full max-w-md min-w-0 animate-result-pop items-center gap-3 rounded-2xl border-2 p-4 text-left",
    correct ? "border-success bg-success-soft text-success-text" : "border-danger bg-danger-soft text-danger-text")}>
    <span className="type-heading grid h-10 w-10 shrink-0 place-items-center rounded-xl border-2 border-current">{option}</span>
    <span className="min-w-0 flex-1 break-words font-semibold"><MathText>{text}</MathText></span>
    <Icon aria-label={correct ? "Correcta" : "Incorrecta"} className="h-7 w-7 shrink-0" strokeWidth={3} />
  </div>;
}

interface ResultViewProps {
  result: PlayerResult;
  position: number;
  /** Lo que eligió; null si la pregunta terminó sin que respondiera. */
  option: AnswerOption | null;
  question: LiveQuestion | null;
}

/** Resultado de la pregunta: acertó o no, lo que ganó, sus puntos totales y su puesto (sin decir cuántos estudiantes hay). */
export function StudentResultView({ result, position, option, question }: ResultViewProps) {
  const message = !option
    ? `${result.time_expired ? "Se acabó el tiempo" : "No respondiste"}. +0 puntos`
    : result.is_correct ? `¡Respondiste bien! +${plural(result.points_earned)}` : "Qué mal, ya lo vas a conseguir. +0 puntos";
  return <div className="grid justify-items-center gap-5 py-4">
    {option && <ResultGlow correct={result.is_correct} />}
    <MascotAdvice bare mood={result.is_correct ? "happy" : "sad"} event={result.is_correct ? "correct" : "wrong"} eventKey={position} size={MASCOT_SIZE}>{message}</MascotAdvice>
    {option && question && <ChosenOption option={option} text={question.options[option]} correct={result.is_correct} />}
    <div className="grid w-full max-w-md grid-cols-2 gap-4 text-center">
      <div><p className="text-sm font-semibold text-fg-muted">Tus puntos</p><p className="type-display text-4xl" aria-label={`Tienes ${plural(result.total_points)}`}>{result.total_points}</p></div>
      <div><p className="text-sm font-semibold text-fg-muted">Tu puesto</p><p className="type-display text-4xl" aria-label={`Vas en el puesto ${result.position}`}>{result.position}</p></div>
    </div>
    <p className="text-sm text-fg-muted">Espera a que el anfitrión pase a la siguiente pregunta.</p>
  </div>;
}

/** El podio terminó: su puesto final. */
export function StudentFinalView({ final, onLeave, leaving }: { final: { points: number; position: number }; onLeave: () => void; leaving: boolean }) {
  const podium = final.position <= 3;
  return <div className="grid justify-items-center gap-6 py-6">
    <MascotAdvice bare mood="happy" event={podium ? "streak" : "finish"} size={MASCOT_SIZE}>
      {podium ? `¡Muy bien! Terminaste en el puesto ${final.position}` : `Terminaste en el puesto ${final.position}`} con {plural(final.points)}.
    </MascotAdvice>
    <div className="w-full max-w-md text-center">
      <p className="text-sm font-semibold text-fg-muted">Tu puesto final</p>
      <p className="type-display text-5xl" aria-label={`Puesto ${final.position}`}>{final.position}</p>
    </div>
    <Button type="button" disabled={leaving} onClick={onLeave}>{leaving ? "Saliendo…" : "Salir de la sala"}</Button>
  </div>;
}

/** El anfitrión sacó al estudiante de la sala. */
export function StudentRemovedView({ onLeave }: { onLeave: () => void }) {
  return <div className="grid justify-items-center gap-6 py-6">
    <MascotAdvice bare mood="idle" size={MASCOT_SIZE}>El anfitrión te sacó de la sala.</MascotAdvice>
    <Button type="button" onClick={onLeave}>Salir</Button>
  </div>;
}

/** La sala se cerró (a propósito o por el anfitrión). */
export function StudentClosedView({ onLeave, leaving }: { onLeave: () => void; leaving: boolean }) {
  return <div className="grid justify-items-center gap-6 py-6">
    <MascotAdvice bare mood="idle" size={MASCOT_SIZE}>La sala se cerró.</MascotAdvice>
    <Button type="button" disabled={leaving} onClick={onLeave}>{leaving ? "Saliendo…" : "Salir de la sala"}</Button>
  </div>;
}
