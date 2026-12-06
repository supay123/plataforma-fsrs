import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Button } from "../../components/ui";
import { useModal } from "../../components/ui/use-modal";
import { useToast } from "../../components/ui/use-toast";
import { normalizeError } from "../../lib/api/errors";
import { useNow } from "../../lib/use-now";
import { closeQuestion, closeRoom, nextQuestion, type ResultRankingRow, type RoomSummary } from "./api";
import { HostFinishedView } from "./HostFinishedView";
import { HostLoadingScreen } from "./HostLoadingScreen";
import { HostQuestionView } from "./HostQuestionView";
import { HostResultsView } from "./HostResultsView";
import { HostRoomShell } from "./HostRoomShell";
import { connectedCount } from "./lobby-model";
import { finishButtonLabel, questionEndsAt, questionStartsAt } from "./quiz-model";
import { refreshHostRoom } from "./room-queries";
import { useHostRoom } from "./use-host-room";
import { useRoomLeaveGuard } from "./use-room-leave-guard";

// Mientras llegan los datos de la primera pregunta (tras empezar, el lobby ya cubrió el resto de la barra).
const LOADING_PROGRESS = 90;

// Si el servidor aún no da por terminado el timer (diferencia de milisegundos entre relojes), se reintenta.
const CLOSE_RETRY_MILLISECONDS = 700;
const CLOSE_MAX_RETRIES = 6;

/** Sala en marcha: la pregunta abierta, sus resultados y el final. */
export function HostQuiz({ room, hostId }: { room: RoomSummary; hostId: string }) {
  const client = useQueryClient();
  const modal = useModal();
  const toast = useToast();
  const navigate = useNavigate();
  const { state, counts, lobby, status: connection } = useHostRoom(room.id, hostId);
  // Posición de la pregunta cuyo ranking ya se pidió ver: así cada pregunta nueva vuelve a empezar por las respuestas.
  const [rankingShownFor, setRankingShownFor] = useState<number | null>(null);
  const now = useNow(250);
  const data = state.data;
  // Guarda el ranking de la pregunta anterior para animar los puntajes cuando suben.
  const previousRankingRef = useRef<ResultRankingRow[] | null>(null);
  const previousRanking = previousRankingRef.current;
  useEffect(() => {
    if (data?.ranking) previousRankingRef.current = data.ranking;
  }, [data?.ranking]);
  const status = data?.room.status ?? room.status;
  // Una vez avisados los estudiantes de su puesto final, salir ya no los deja esperando.
  const revealed = Boolean(data?.room.revealed_at);
  useRoomLeaveGuard(status !== "closed" && !(status === "finished" && revealed));

  const refresh = () => refreshHostRoom(client, room.id);
  const onError = async (error: unknown) => {
    const { code, message } = await normalizeError(error);
    if (code !== "timer_running") toast.error(message);
  };
  const close = useMutation({ mutationFn: () => closeQuestion(room.id), onSuccess: refresh, onError });
  const next = useMutation({ mutationFn: () => nextQuestion(room.id), onSuccess: refresh, onError });
  const shut = useMutation({ mutationFn: () => closeRoom(room.id), onSuccess: () => navigate("/anfitrion/historial"), onError });

  // Con timer la pregunta se cierra sola al terminar el tiempo.
  const endsAt = data ? questionEndsAt(data.room, data.server_now, state.dataUpdatedAt) : null;
  const { mutate: closeNow } = close;
  useEffect(() => {
    if (endsAt === null || (status !== "question" && status !== "closing")) return;
    let cancelled = false;
    let timer = 0;
    let retries = 0;
    const attempt = () => {
      if (cancelled) return;
      closeNow(undefined, { onError: async (error) => {
        if ((await normalizeError(error)).code === "timer_running" && retries++ < CLOSE_MAX_RETRIES) timer = window.setTimeout(attempt, CLOSE_RETRY_MILLISECONDS);
      } });
    };
    timer = window.setTimeout(attempt, Math.max(0, endsAt - Date.now()));
    return () => { cancelled = true; window.clearTimeout(timer); };
  }, [endsAt, status, closeNow]);

  const confirmShut = () => modal.warning({
    title: "Cerrar la sala",
    body: <p>La sala se cerrará y los estudiantes saldrán de ella. Si la prueba todavía no terminó, el resultado no se guarda.</p>,
    confirmLabel: "Cerrar sala",
    onConfirm: () => shut.mutateAsync(),
  });

  const shell = (children: React.ReactNode, rightAction?: React.ReactNode, leftAction: React.ReactNode = closeRoomButton) => <HostRoomShell connected={connectedCount(lobby)} connection={connection} exitLabel="Cerrar la sala" exitDisabled={shut.isPending} onExit={confirmShut} leftAction={leftAction} rightAction={rightAction}>{children}</HostRoomShell>;
  const closeRoomButton = <Button type="button" variant="secondary" disabled={shut.isPending} onClick={confirmShut}>Cerrar sala</Button>;

  if (!data || !data.question) return shell(<HostLoadingScreen progress={LOADING_PROGRESS} />, undefined, null);
  const { question } = data;

  if (status === "finished") return <HostFinishedView roomId={room.id} ranking={data.final_ranking ?? []} alreadyRevealed={revealed} closing={shut.isPending} onClose={() => shut.mutate()} onRevealed={refresh}
    shell={{ connected: connectedCount(lobby), connection, exitLabel: "Cerrar la sala", exitDisabled: shut.isPending, onExit: confirmShut }} />;

  if (status === "results" && question.correct_option) {
    const rankingShown = rankingShownFor === room.current_position;
    return shell(
      <HostResultsView room={data.room} question={question} correctOption={question.correct_option} explanation={question.explanation ?? null} counts={counts} ranking={data.ranking ?? []} previousRanking={previousRanking} rankingShown={rankingShown} />,
      rankingShown
        ? <Button type="button" disabled={next.isPending} onClick={() => next.mutate()}>{next.isPending ? "Abriendo…" : "Siguiente pregunta"}</Button>
        : <Button type="button" onClick={() => setRankingShownFor(room.current_position)}>Siguiente</Button>,
    );
  }

  const startsAt = questionStartsAt(data.room.question_started_at, data.server_now, state.dataUpdatedAt);
  const waitingToStart = startsAt !== null && startsAt > now;
  const finishAction = waitingToStart ? null
    : room.timer_seconds
      ? close.isError
        ? <Button type="button" disabled={close.isPending} onClick={() => close.mutate()}>Reintentar cierre</Button>
        : <p className="text-sm text-fg-muted">La pregunta se cierra sola cuando termina el tiempo.</p>
      : <Button type="button" disabled={close.isPending} onClick={() => close.mutate()}>{close.isPending ? "Finalizando…" : finishButtonLabel(room)}</Button>;
  return shell(<HostQuestionView room={data.room} question={question} counts={counts} startsAt={startsAt} endsAt={endsAt} />, finishAction);
}
