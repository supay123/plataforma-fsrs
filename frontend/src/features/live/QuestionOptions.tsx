import clsx from "clsx";
import { MathText } from "../../lib/math";
import { ANSWER_OPTIONS, type AnswerCounts, type AnswerOption, type LiveQuestion } from "./api";
import { optionShare } from "./quiz-model";

/**
 * Las cuatro alternativas con cuántos estudiantes eligió cada una. Con `correctOption`
 * (pregunta ya cerrada) resalta la correcta y atenúa las demás.
 */
export function QuestionOptions({ question, counts, correctOption }: { question: LiveQuestion; counts: AnswerCounts | null; correctOption?: AnswerOption }) {
  return <ul className="grid gap-3">
    {ANSWER_OPTIONS.map((option) => {
      const count = counts?.counts[option] ?? 0;
      const isCorrect = correctOption === option;
      return <li key={option} className={clsx("rounded-2xl border-2 p-3", correctOption ? (isCorrect ? "border-success bg-success-soft" : "border-line opacity-60") : "border-line bg-blocks")}>
        <div className="flex items-center gap-3">
          <span aria-hidden className={clsx("grid h-9 w-9 shrink-0 place-items-center rounded-xl border-2 font-bold", isCorrect ? "border-success text-success-text" : "border-line-strong text-fg-muted")}>{option}</span>
          <span className="min-w-0 flex-1 break-words"><MathText>{question.options[option]}</MathText></span>
          {isCorrect && <span className="text-sm font-semibold text-success-text">Correcta</span>}
          <span className="type-display shrink-0 text-xl" aria-label={`${count} ${count === 1 ? "estudiante eligió" : "estudiantes eligieron"} la ${option}`}>{count}</span>
        </div>
        <div aria-hidden className="mt-2 h-1.5 overflow-hidden rounded-full bg-sunken">
          <div className={clsx("h-full rounded-full transition-[width] duration-300", isCorrect ? "bg-success" : "bg-primary")} style={{ width: `${optionShare(count, counts?.total_players ?? 0)}%` }} />
        </div>
      </li>;
    })}
  </ul>;
}
