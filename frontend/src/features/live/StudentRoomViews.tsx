import type { ReactNode } from "react";
import { Button } from "../../components/ui";
import { MascotAdvice } from "../mascot/MascotAdvice";
import type { AnswerOption } from "./api";
import { LiveTip } from "./LiveTip";
import type { PlayerResult } from "./realtime-core";

// Más grande que la mascota de un consejo normal. Se logra con `size`, no con la opción `emphasized` de MascotAdvice: esa escala el contenedor con CSS y
// el lienzo 3D mide su tamaño ya escalado, así que se dibuja demasiado grande y el contenedor recorta la cabeza.
const MASCOT_SIZE = 90;

/** Pantalla de espera: la mascota con su mensaje, un consejo que rota y, si hace falta, un botón. */
export function StudentWaitingView({ children, mood = "idle", event, eventKey, onLeave, leaving }: { children: ReactNode; mood?: "idle" | "happy" | "thinking"; event?: "correct" | "loading"; eventKey?: number; onLeave?: () => void; leaving?: boolean }) {
  return <div className="grid justify-items-center gap-6 py-6">
    <MascotAdvice bare mood={mood} event={event} eventKey={eventKey} size={MASCOT_SIZE}>{children}</MascotAdvice>
    <LiveTip />
    {onLeave && <Button type="button" variant="primary" disabled={leaving} onClick={onLeave}>Salir de la sala</Button>}
  </div>;
}

/** Ya respondió: dice qué eligió y espera a que el anfitrión cierre la pregunta. Sin consejo ni botón de salida. */
export function StudentAnsweredView({ option, position, leaving }: { option: AnswerOption | null; position: number; leaving: boolean }) {
  return <div className="grid justify-items-center gap-6 py-6">
    <MascotAdvice bare mood="thinking" event="loading" eventKey={position} size={MASCOT_SIZE}>
      {option ? `Elegiste la ${option}. ` : ""}Espera a que la pregunta finalice para ver tus resultados.
    </MascotAdvice>
  </div>;
}

const plural = (count: number) => `${count} ${count === 1 ? "punto" : "puntos"}`;

/** Resultado de la pregunta: acertó o no, lo que ganó, sus puntos totales y su puesto (sin decir cuántos estudiantes hay). */
export function StudentResultView({ result, position }: { result: PlayerResult; position: number }) {
  return <div className="grid justify-items-center gap-6 py-6">
    {result.is_correct
      ? <MascotAdvice bare mood="happy" event="correct" eventKey={position} size={MASCOT_SIZE}>¡Respondiste bien! +{plural(result.points_earned)}</MascotAdvice>
      : <MascotAdvice bare mood="sad" event="wrong" eventKey={position} size={MASCOT_SIZE}>Qué mal, ya lo vas a conseguir. +0 puntos</MascotAdvice>}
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
