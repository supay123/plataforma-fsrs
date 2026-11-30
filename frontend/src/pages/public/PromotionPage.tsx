import clsx from "clsx";
import { useMutation, useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { Link, useParams } from "react-router-dom";
import { Logo } from "../../components/layout/Logo";
import { Alert, Button } from "../../components/ui";
import { AppError } from "../../lib/api/errors";
import { useTheme } from "../../lib/theme/theme-context";
import { FreeQuestionRunner, type FreeModeAnswers } from "../../features/free-mode/FreeQuestionRunner";
import { PracticeSkeleton } from "../../features/free-mode/PracticeSkeleton";
import { PracticeMascot } from "../../features/sessions/PracticeMascot";
import { finishPromotionAttempt, getPromotionStatus, startPromotionAttempt, type PromotionStatus } from "../../features/promotions/api";
import { claimWhatsappUrl, deviceToken } from "../../features/promotions/promotion-link";

const SCREEN_LINK_CLASS = "inline-flex min-h-11 items-center justify-center rounded-xl bg-primary px-6 text-sm font-semibold text-on-primary shadow-[0_3px_0_var(--c-primary-strong)] transition hover:brightness-105 active:translate-y-[3px] active:shadow-none";

function ResultScreen({ mood, title, children, action }: { mood: "happy" | "sad" | "idle"; title: string; children: React.ReactNode; action?: React.ReactNode }) {
  return <div className="mx-auto grid max-w-md justify-items-center gap-4 py-8">
    <PracticeMascot mood={mood} size={112} />
    <h1 className="type-heading text-3xl sm:text-4xl">{title}</h1>
    <div className="grid gap-2 text-fg-muted">{children}</div>
    {action}
  </div>;
}

/** Pantalla final según el estado del dispositivo: premio, reintentar o ánimo. */
function PromotionOutcome({ status, onRetry }: { status: PromotionStatus; onRetry: () => void }) {
  const score = status.correct_count === null ? null : `Acertaste ${status.correct_count} de ${status.question_count}.`;
  if (status.state === "won") return <ResultScreen mood="happy" title="¡Ganaste un precio exclusivo!"
    action={<a className={SCREEN_LINK_CLASS} href={claimWhatsappUrl(status.price_soles ?? 0, status.claim_code)} target="_blank" rel="noreferrer">Reclamar por WhatsApp</a>}>
    {score && <p>{score}</p>}
    <p>Tu suscripción a Chancón te sale a <strong className="text-on-base">S/ {(status.price_soles ?? 0).toFixed(2)}</strong>. Escríbenos por WhatsApp para reclamarlo.</p>
  </ResultScreen>;
  if (status.state === "retry") return <ResultScreen mood="idle" title="¡Inténtalo otra vez!"
    action={<Button className="min-h-11" onClick={onRetry}>Intentar de nuevo</Button>}>
    {score && <p>{score}</p>}
    <p>Necesitas al menos {status.minimum_score} aciertos. Te {status.attempts_left === 1 ? "queda 1 intento" : `quedan ${status.attempts_left} intentos`}.</p>
  </ResultScreen>;
  return <ResultScreen mood="sad" title="No te desanimes"
    action={<Link to="/" className={SCREEN_LINK_CLASS}>Conocer Chancón</Link>}>
    {score && <p>{score}</p>}
    <p>No alcanzaste los {status.minimum_score} aciertos necesarios y ya no te quedan intentos. Practicar un poco más te ayudará en la próxima.</p>
  </ResultScreen>;
}

function UnavailableScreen() {
  return <ResultScreen mood="sad" title="Este link ya no está disponible" action={<Link to="/" className={SCREEN_LINK_CLASS}>Ir al inicio</Link>}>
    <p>El link que abriste no existe o fue eliminado.</p>
  </ResultScreen>;
}

/** Prueba de una promoción a pantalla completa (`/promocion/:promotionId`): mismas preguntas que el modo gratuito y, al terminar, la pantalla que le corresponde al dispositivo. */
export function PromotionPage() {
  const { promotionId = "" } = useParams();
  const { mode } = useTheme();
  const [token] = useState(deviceToken);
  const [attemptNumber, setAttemptNumber] = useState(0);
  const [finalStatus, setFinalStatus] = useState<PromotionStatus | null>(null);
  const [submittedAnswers, setSubmittedAnswers] = useState<FreeModeAnswers | null>(null);

  const statusQuery = useQuery({
    queryKey: ["promotion", promotionId, "status"],
    queryFn: () => getPromotionStatus(promotionId, token),
    gcTime: 0, staleTime: Infinity, refetchOnWindowFocus: false, retry: false,
  });
  const status = finalStatus ?? statusQuery.data;
  const isPlaying = !finalStatus && (statusQuery.data?.state === "ready" || attemptNumber > 0);

  const questionsQuery = useQuery({
    queryKey: ["promotion", promotionId, "questions", attemptNumber],
    queryFn: () => startPromotionAttempt(promotionId, token),
    enabled: isPlaying,
    gcTime: 0, staleTime: Infinity, refetchOnWindowFocus: false, retry: false,
  });
  const finish = useMutation({
    mutationFn: (answers: FreeModeAnswers) => finishPromotionAttempt(promotionId, token, answers),
    onSuccess: (result) => setFinalStatus(result),
  });

  const isUnavailable = statusQuery.error instanceof AppError && statusQuery.error.code === "promotion_not_found";
  const submittingOrFailed = finish.isPending || finish.isError;

  return <div className={clsx("portal flex min-h-svh flex-col bg-base text-on-base", mode === "dark" && "dark")}>
    <header className={clsx("mx-auto w-full max-w-6xl px-4 pt-6", isPlaying && !finalStatus && "hidden md:block")}><Link to="/" className="inline-flex"><Logo /></Link></header>
    <main className={clsx("mx-auto w-full max-w-6xl flex-1 px-4 py-4 text-center md:py-10", isPlaying && "pb-28")}>
      {statusQuery.isPending && <PracticeSkeleton />}
      {isUnavailable && <UnavailableScreen />}
      {statusQuery.error && !isUnavailable && <div className="mx-auto grid max-w-md gap-4"><Alert tone="error">{statusQuery.error.message}</Alert><Button onClick={() => void statusQuery.refetch()}>Reintentar</Button></div>}

      {isPlaying && !submittingOrFailed && questionsQuery.isPending && <PracticeSkeleton />}
      {isPlaying && questionsQuery.error && <div className="mx-auto grid max-w-md gap-4"><Alert tone="error">{questionsQuery.error.message}</Alert></div>}
      {isPlaying && !submittingOrFailed && questionsQuery.data && <FreeQuestionRunner questions={questionsQuery.data.questions}
        onFinish={(answers) => { setSubmittedAnswers(answers); finish.mutate(answers); }} />}
      {isPlaying && finish.isPending && <PracticeSkeleton />}
      {isPlaying && finish.isError && submittedAnswers && <div className="mx-auto grid max-w-md gap-4">
        <Alert tone="error">{finish.error.message}</Alert>
        <Button onClick={() => finish.mutate(submittedAnswers)}>Reintentar envío</Button>
      </div>}

      {!isPlaying && status && <PromotionOutcome status={status} onRetry={() => { setFinalStatus(null); setAttemptNumber((current) => current + 1); }} />}
    </main>
  </div>;
}
