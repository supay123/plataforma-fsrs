import { Alert, Button, Card, Eyebrow, ProgressBar } from "../../components/ui";
import { useNow } from "../../lib/use-now";
import { MathText } from "../../lib/math";
import type { AnswerCounts, LiveQuestion, RoomSummary } from "./api";
import { QuestionOptions } from "./QuestionOptions";
import { allAnswered, finishButtonLabel, secondsLeft } from "./quiz-model";

interface Props {
  room: RoomSummary;
  question: LiveQuestion;
  counts: AnswerCounts | null;
  /** Fin del timer en la hora de este navegador; null si la sala no tiene timer. */
  endsAt: number | null;
  closing: boolean;
  closeFailed: boolean;
  onFinish: () => void;
}

/** La pregunta abierta: el anfitrión no responde, solo ve cuántos eligieron cada alternativa y la finaliza. */
export function HostQuestionView({ room, question, counts, endsAt, closing, closeFailed, onFinish }: Props) {
  const now = useNow();
  const answered = counts?.answered ?? 0;
  const total = counts?.total_players ?? 0;
  const left = endsAt === null ? null : secondsLeft(endsAt, now);
  const timerValue = left === null || !room.timer_seconds ? 0 : Math.round((left / room.timer_seconds) * 100);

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

    <div className="flex flex-wrap items-center justify-end gap-3">
      {room.timer_seconds
        ? closeFailed
          ? <Button type="button" disabled={closing} onClick={onFinish}>Reintentar cierre</Button>
          : <p className="text-sm text-fg-muted">La pregunta se cierra sola cuando termina el tiempo.</p>
        : <Button type="button" disabled={closing} onClick={onFinish}>{closing ? "Finalizando…" : finishButtonLabel(room)}</Button>}
    </div>
  </div>;
}
