import { Button, Card, Eyebrow } from "../../components/ui";
import { useModal } from "../../components/ui/use-modal";
import { MathText } from "../../lib/math";
import type { AnswerCounts, AnswerOption, LiveQuestion, ResultRankingRow, RoomSummary } from "./api";
import { HostRankingView } from "./HostRankingView";
import { QuestionOptions } from "./QuestionOptions";

interface Props {
  room: RoomSummary;
  question: LiveQuestion;
  correctOption: AnswerOption;
  explanation: string | null;
  counts: AnswerCounts | null;
  ranking: ResultRankingRow[];
  /** Ranking de la pregunta anterior, para animar los puntajes cuando suben. */
  previousRanking?: ResultRankingRow[] | null;
  /** Primero se ven las respuestas; con `true`, el ranking. */
  rankingShown: boolean;
}

/** Pregunta cerrada: cuántos eligieron cada alternativa (con la correcta y su explicación) y, al pasar al siguiente paso, el ranking. */
export function HostResultsView({ room, question, correctOption, explanation, counts, ranking, previousRanking, rankingShown }: Props) {
  const modal = useModal();

  if (rankingShown) return <div className="grid gap-6">
    <h2 className="type-heading text-center text-2xl">Ranking</h2>
    <HostRankingView ranking={ranking} previousRanking={previousRanking} />
  </div>;

  return <div className="grid gap-6">
    <Card>
      <Eyebrow>Pregunta {question.position} de {room.question_count}</Eyebrow>
      <h2 className="type-heading mt-2 text-xl"><MathText>{question.statement}</MathText></h2>
    </Card>

    <QuestionOptions question={question} counts={counts} correctOption={correctOption} />

    <div className="flex justify-start">
      <Button type="button" variant="secondary" onClick={() => modal.info({
        title: "Explicación",
        body: <p className="text-sm text-fg-muted">{explanation ? <MathText>{explanation}</MathText> : "Esta pregunta no tiene explicación."}</p>,
      })}>Ver explicación</Button>
    </div>
  </div>;
}
