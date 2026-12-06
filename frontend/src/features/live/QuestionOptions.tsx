import clsx from "clsx";
import { useEffect, useState } from "react";
import { MathText } from "../../lib/math";
import { ANSWER_OPTIONS, type AnswerCounts, type AnswerOption, type LiveQuestion } from "./api";
import { optionShare } from "./quiz-model";

// Las alternativas esperan a que la pregunta termine de subir (animate-question-settle dura 0,9 s).
export const ENTRANCE_START_SECONDS = 0.7;
const ENTRANCE_STEP_SECONDS = 0.12;

/** Barra que se llena desde cero al aparecer. */
function GrowingBar({ percent, correct }: { percent: number; correct: boolean }) {
  const [shown, setShown] = useState(0);
  useEffect(() => {
    const frame = requestAnimationFrame(() => setShown(percent));
    return () => cancelAnimationFrame(frame);
  }, [percent]);
  return <div aria-hidden className="mt-2 h-1.5 overflow-hidden rounded-full bg-sunken">
    <div className={clsx("h-full rounded-full transition-[width] duration-1000 ease-out", correct ? "bg-success" : "bg-primary")} style={{ width: `${shown}%` }} />
  </div>;
}

/**
 * Las cuatro alternativas. Mientras la pregunta está abierta solo se ven las alternativas; con `correctOption`
 * (pregunta ya cerrada) se resalta la correcta, se atenúan las demás y se muestra cuántos eligió cada una con
 * una barra animada: la más elegida llena la barra y las demás son proporcionales a ella.
 */
export function QuestionOptions({ question, counts, correctOption, entrance = false }: { question: LiveQuestion; counts: AnswerCounts | null; correctOption?: AnswerOption; /** Las alternativas entran una tras otra, después de que la pregunta sube a su lugar. */ entrance?: boolean }) {
  return <ul className="grid gap-3">
    {ANSWER_OPTIONS.map((option, index) => {
      const count = counts?.counts[option] ?? 0;
      const isCorrect = correctOption === option;
      return <li key={option} style={entrance ? { animationDelay: `${ENTRANCE_START_SECONDS + index * ENTRANCE_STEP_SECONDS}s` } : undefined} className={clsx("rounded-2xl border-2 p-3", entrance && "animate-option-in", correctOption ? (isCorrect ? "border-success bg-success-soft" : "border-line opacity-60") : "border-line bg-blocks")}>
        <div className="flex items-center gap-3">
          <span aria-hidden className={clsx("grid h-9 w-9 shrink-0 place-items-center rounded-xl border-2 font-bold", isCorrect ? "border-success text-success-text" : "border-line-strong text-fg-muted")}>{option}</span>
          <span className="min-w-0 flex-1 break-words"><MathText>{question.options[option]}</MathText></span>
          {isCorrect && <span className="text-sm font-semibold text-success-text">Correcta</span>}
          {correctOption && <span className="type-display shrink-0 text-xl" aria-label={`${count} ${count === 1 ? "estudiante eligió" : "estudiantes eligieron"} la ${option}`}>{count}</span>}
        </div>
        {correctOption && <GrowingBar percent={optionShare(count, counts)} correct={isCorrect} />}
      </li>;
    })}
  </ul>;
}
