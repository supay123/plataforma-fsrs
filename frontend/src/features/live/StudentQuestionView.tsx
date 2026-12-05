import clsx from "clsx";
import { Eyebrow, ProgressBar } from "../../components/ui";
import { MathText } from "../../lib/math";
import { useNow } from "../../lib/use-now";
import { ANSWER_OPTIONS, type AnswerOption, type LiveQuestion } from "./api";
import { QuestionIntroBar } from "./QuestionIntroBar";
import { introMessage, secondsLeft } from "./quiz-model";

interface Props {
  question: LiveQuestion;
  questionCount: number;
  timerSeconds: number | null;
  /** Cuándo empieza la pregunta (fin de los segundos en que se muestra sola) en la hora de este navegador. */
  startsAt: number | null;
  /** Fin del timer en la hora de este navegador; null si la sala no tiene timer. */
  endsAt: number | null;
  onAnswer: (option: AnswerOption) => void;
}

/** La pregunta abierta: primero sola unos segundos, con "Preparado… Vamos", y luego con sus cuatro alternativas. Al elegir una ya no se puede cambiar. */
export function StudentQuestionView({ question, questionCount, timerSeconds, startsAt, endsAt, onAnswer }: Props) {
  const now = useNow(250);
  const left = endsAt === null ? null : secondsLeft(endsAt, now);
  const expired = left === 0;
  const timerValue = left === null || !timerSeconds ? 0 : Math.round((left / timerSeconds) * 100);

  if (startsAt !== null && now < startsAt) return <div className="grid justify-items-center gap-6 pt-10 text-center">
    <p key={introMessage(startsAt, now)} className="type-display animate-tip text-4xl text-primary-text" aria-live="polite">{introMessage(startsAt, now)}</p>
    <Eyebrow className="justify-center">Pregunta {question.position} de {questionCount}</Eyebrow>
    <h2 className="type-heading text-2xl"><MathText>{question.statement}</MathText></h2>
    <QuestionIntroBar startsAt={startsAt} />
  </div>;

  return <div className="grid gap-6">
    <div>
      <Eyebrow>Pregunta {question.position} de {questionCount}</Eyebrow>
      <h2 className="type-heading mt-2 text-xl"><MathText>{question.statement}</MathText></h2>
      {left !== null && <div className="mt-4">
        <ProgressBar value={timerValue} label="Tiempo restante" />
        <p className="mt-1 text-sm text-fg-muted">{expired ? "Se acabó el tiempo" : `Quedan ${left} s`}</p>
      </div>}
    </div>
    {expired && <p className="text-sm font-semibold text-fg-muted">Se acabó el tiempo. Espera a que se muestren los resultados.</p>}
    <ul aria-label="Alternativas" className="grid gap-3">
      {ANSWER_OPTIONS.map((option) => <li key={option}>
        <button type="button" disabled={expired} onClick={() => onAnswer(option)}
          className={clsx("flex w-full min-w-0 items-center gap-3 rounded-2xl border-2 border-line-strong bg-blocks p-4 text-left text-on-blocks shadow-[0_3px_0_var(--c-line-strong)] transition",
            "hover:bg-sunken focus-visible:border-primary focus-visible:outline-none active:translate-y-0.5 active:shadow-none disabled:cursor-not-allowed disabled:opacity-50")}>
          <span aria-hidden className="grid h-10 w-10 shrink-0 place-items-center rounded-xl border-2 border-line-strong font-bold text-fg-muted">{option}</span>
          <span className="sr-only">Alternativa {option}: </span>
          <span className="min-w-0 flex-1 break-words"><MathText>{question.options[option]}</MathText></span>
        </button>
      </li>)}
    </ul>
  </div>;
}
