import clsx from "clsx";
import { Eyebrow, ProgressBar } from "../../components/ui";
import { MathText } from "../../lib/math";
import { useNow } from "../../lib/use-now";
import { ANSWER_OPTIONS, type AnswerOption, type LiveQuestion } from "./api";
import { QuestionIntroBar } from "./QuestionIntroBar";
import { ENTRANCE_START_SECONDS } from "./QuestionOptions";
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

  if (startsAt !== null && now < startsAt) return <div className="grid min-h-[70vh] content-center justify-items-center gap-6 text-center">
    <p key={introMessage(startsAt, now)} className="type-display animate-tip text-4xl text-primary-text" aria-live="polite">{introMessage(startsAt, now)}</p>
    <h2 className="type-heading animate-question-in text-xl sm:text-2xl"><MathText>{question.statement}</MathText></h2>
    <p className="type-display rounded-full bg-blocks px-4 py-1.5 text-lg text-on-blocks">{question.position}/{questionCount}</p>
    <QuestionIntroBar startsAt={startsAt} />
  </div>;

  return <div className="mx-auto grid w-full max-w-2xl gap-4 sm:gap-6">
    <div className="animate-question-settle">
      <Eyebrow>Pregunta {question.position} de {questionCount}</Eyebrow>
      <h2 className="type-heading mt-2 text-lg sm:text-xl"><MathText>{question.statement}</MathText></h2>
      {left !== null && <div className="mt-4">
        <ProgressBar value={timerValue} label="Tiempo restante" />
        <p className="mt-1 text-sm text-fg-muted">{expired ? "Se acabó el tiempo" : `Quedan ${left} s`}</p>
      </div>}
    </div>
    {expired && <p className="text-sm font-semibold text-fg-muted">Se acabó el tiempo. Espera a que se muestren los resultados.</p>}
    <ul aria-label="Alternativas" className="grid gap-2.5 sm:gap-3">
      {ANSWER_OPTIONS.map((option, index) => <li key={option} className="animate-option-in" style={{ animationDelay: `${ENTRANCE_START_SECONDS + index * 0.12}s` }}>
        <button type="button" disabled={expired} onClick={() => onAnswer(option)}
          className={clsx("flex w-full min-w-0 items-center gap-3 rounded-2xl border-2 border-line-strong bg-blocks p-3 text-left sm:p-4 text-on-blocks shadow-[0_3px_0_var(--c-line-strong)] transition",
            "hover:bg-sunken focus-visible:border-primary focus-visible:outline-none active:translate-y-0.5 active:shadow-none disabled:cursor-not-allowed disabled:opacity-50")}>
          <span aria-hidden className="grid h-9 w-9 shrink-0 place-items-center rounded-xl border-2 border-line-strong sm:h-10 sm:w-10 font-bold text-fg-muted">{option}</span>
          <span className="sr-only">Alternativa {option}: </span>
          <span className="min-w-0 flex-1 break-words"><MathText>{question.options[option]}</MathText></span>
        </button>
      </li>)}
    </ul>
  </div>;
}
