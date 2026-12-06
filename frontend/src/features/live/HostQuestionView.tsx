import clsx from "clsx";
import type { ReactNode } from "react";
import { Alert, Card } from "../../components/ui";
import { MathText } from "../../lib/math";
import { useNow } from "../../lib/use-now";
import type { AnswerCounts, LiveQuestion, RoomSummary } from "./api";
import { QuestionIntroBar } from "./QuestionIntroBar";
import { QuestionOptions } from "./QuestionOptions";
import { allAnswered, secondsLeft } from "./quiz-model";

interface Props {
  room: RoomSummary;
  question: LiveQuestion;
  counts: AnswerCounts | null;
  /** Cuándo empieza la pregunta (fin de los segundos en que se muestra sola) en la hora de este navegador. */
  startsAt: number | null;
  /** Fin del timer en la hora de este navegador; null si la sala no tiene timer. */
  endsAt: number | null;
}

/** Contador redondo de los costados: una cifra grande y, debajo, una etiqueta opcional. */
function SideCounter({ children, label, className }: { children: ReactNode; label?: string; className?: string }) {
  return <div className={clsx("flex animate-option-in flex-col items-center gap-2", className)}>
    <div className="type-display grid h-20 w-20 place-items-center rounded-full border-2 border-line-strong bg-blocks text-3xl text-on-blocks">{children}</div>
    {label && <p className="rounded-full bg-blocks px-3 py-0.5 text-sm font-semibold text-on-blocks">{label}</p>}
  </div>;
}

/**
 * La pregunta abierta, al estilo Kahoot: primero sola y grande unos segundos; luego sube a su lugar, entran las
 * alternativas y a los costados quedan el reloj (izquierda, si hay timer) y cuántos ya respondieron (derecha).
 */
export function HostQuestionView({ room, question, counts, startsAt, endsAt }: Props) {
  const now = useNow(250);
  const answered = counts?.answered ?? 0;
  const total = counts?.total_players ?? 0;
  const left = endsAt === null ? null : secondsLeft(endsAt, now);

  if (startsAt !== null && now < startsAt) return <div className="grid min-h-[60vh] content-center justify-items-center gap-6 text-center">
    <Card className="w-full animate-question-in px-8 py-12">
      <h2 className="type-heading text-3xl sm:text-4xl"><MathText>{question.statement}</MathText></h2>
    </Card>
    <p className="type-display rounded-full bg-blocks px-5 py-2 text-xl text-on-blocks">{question.position}/{room.question_count}</p>
    <QuestionIntroBar startsAt={startsAt} />
  </div>;

  // En pantallas anchas los contadores se fijan a los costados de la pantalla y la pregunta ocupa todo el ancho del contenido,
  // alineada con los botones de arriba; en pantallas angostas quedan en una fila debajo.
  return <div className="grid gap-6">
    <Card className="animate-question-settle px-6 py-5 text-center">
      <p className="text-sm font-semibold text-fg-muted">Pregunta {question.position} de {room.question_count}</p>
      <h2 className="type-heading mt-1 text-2xl"><MathText>{question.statement}</MathText></h2>
    </Card>
    <QuestionOptions question={question} counts={counts} entrance />
    {allAnswered(counts) && <Alert tone="success">Todos ya respondieron esta pregunta.</Alert>}
    <div className="flex justify-center gap-10 xl:contents">
      {left !== null && <div className="xl:fixed xl:left-6 xl:top-1/2 xl:-translate-y-1/2">
        <SideCounter>
          <span aria-hidden>{left}</span>
          <span className="sr-only">{left > 0 ? `Quedan ${left} s` : "Cerrando la pregunta…"}</span>
        </SideCounter>
      </div>}
      <div className="xl:fixed xl:right-6 xl:top-1/2 xl:-translate-y-1/2">
        <SideCounter label="Respuestas">
          <span aria-hidden>{answered}</span>
          <span className="sr-only">{answered} de {total} respondieron</span>
        </SideCounter>
      </div>
    </div>
  </div>;
}
