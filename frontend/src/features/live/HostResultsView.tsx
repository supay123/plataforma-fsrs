import { Button, Card, Eyebrow } from "../../components/ui";
import { MathText } from "../../lib/math";
import type { AnswerCounts, AnswerOption, LiveQuestion, RankingRow, RoomSummary } from "./api";
import { QuestionOptions } from "./QuestionOptions";

interface Props {
  room: RoomSummary;
  question: LiveQuestion;
  correctOption: AnswerOption;
  explanation: string | null;
  counts: AnswerCounts | null;
  ranking: RankingRow[];
  advancing: boolean;
  onNext: () => void;
}

/** Pregunta cerrada: la respuesta correcta con su explicación, los 5 primeros del ranking y el paso a la siguiente. */
export function HostResultsView({ room, question, correctOption, explanation, counts, ranking, advancing, onNext }: Props) {
  return <div className="grid gap-6">
    <Card>
      <Eyebrow>Pregunta {question.position} de {room.question_count}</Eyebrow>
      <h2 className="type-heading mt-2 text-xl"><MathText>{question.statement}</MathText></h2>
    </Card>

    <QuestionOptions question={question} counts={counts} correctOption={correctOption} />

    <Card>
      <h3 className="type-heading text-lg">Explicación</h3>
      <p className="mt-2 text-sm text-fg-muted">{explanation ? <MathText>{explanation}</MathText> : "Esta pregunta no tiene explicación."}</p>
    </Card>

    <Card>
      <h3 className="type-heading text-lg">Los 5 primeros</h3>
      {ranking.length === 0
        ? <p className="mt-2 text-sm text-fg-muted">Todavía no hay puntos.</p>
        : <ol className="mt-3 grid gap-2">{ranking.map((row) => <li key={row.position} className="flex items-center gap-3">
          <span className="grid h-8 w-8 shrink-0 place-items-center rounded-xl border-2 border-line-strong text-sm font-bold">{row.position}</span>
          <span className="min-w-0 flex-1 truncate">{row.display_name}</span>
          <span className="type-display text-lg">{row.points}</span>
          <span className="sr-only">puntos</span>
        </li>)}</ol>}
    </Card>

    <div className="flex justify-end">
      <Button type="button" disabled={advancing} onClick={onNext}>{advancing ? "Abriendo…" : "Siguiente pregunta"}</Button>
    </div>
  </div>;
}
