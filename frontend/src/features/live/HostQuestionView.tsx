import { Alert, Card, Eyebrow, ProgressBar } from "../../components/ui";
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

/** La pregunta abierta: primero sola unos segundos y luego con sus alternativas. El anfitrión no responde, solo ve cuántos ya lo hicieron. */
export function HostQuestionView({ room, question, counts, startsAt, endsAt }: Props) {
  const now = useNow(250);
  const answered = counts?.answered ?? 0;
  const total = counts?.total_players ?? 0;
  const left = endsAt === null ? null : secondsLeft(endsAt, now);
  const timerValue = left === null || !room.timer_seconds ? 0 : Math.round((left / room.timer_seconds) * 100);

  if (startsAt !== null && now < startsAt) return <div className="grid justify-items-center gap-4 pt-16 text-center">
    <Eyebrow>Pregunta {question.position} de {room.question_count}</Eyebrow>
    <h2 className="type-heading text-3xl"><MathText>{question.statement}</MathText></h2>
    <QuestionIntroBar startsAt={startsAt} />
  </div>;

  return <div className="grid gap-6">
    <Card>
      <Eyebrow>Pregunta {question.position} de {room.question_count}</Eyebrow>
      <h2 className="type-heading mt-2 text-xl"><MathText>{question.statement}</MathText></h2>
      {left !== null && <div className="mt-4">
        <ProgressBar value={timerValue} label="Tiempo restante" />
        <p className="mt-1 text-sm text-fg-muted" aria-live="off">{left > 0 ? `Quedan ${left} s` : "Cerrando la pregunta…"}</p>
      </div>}
    </Card>

    <QuestionOptions question={question} counts={counts} />

    <div className="flex flex-wrap items-center justify-between gap-3">
      <p className="text-sm text-fg-muted" aria-live="polite">{answered} de {total} respondieron</p>
      {allAnswered(counts) && <Alert tone="success">Todos ya respondieron esta pregunta.</Alert>}
    </div>
  </div>;
}
