import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Button } from "../../components/ui";
import { useCurtain } from "../../components/ui/curtain-context";
import { useModal } from "../../components/ui/use-modal";
import { useToast } from "../../components/ui/use-toast";
import { normalizeError } from "../../lib/api/errors";
import { useNow } from "../../lib/use-now";
import { closeQuestion, closeRoom, nextQuestion, type ResultRankingRow, type RoomSummary } from "./api";
import { HostFinishedView } from "./HostFinishedView";
import { HostQuestionView } from "./HostQuestionView";
import { HostResultsView } from "./HostResultsView";
import { HostRoomShell } from "./HostRoomShell";
import { connectedCount } from "./lobby-model";
import { finishButtonLabel, questionEndsAt, questionStartsAt } from "./quiz-model";
import { refreshHostRoom, showOpenedQuestion } from "./room-queries";
import { useHostRoom } from "./use-host-room";
import { useRoomLeaveGuard } from "./use-room-leave-guard";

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
  const onError = async (error: unknown) => toast.error((await normalizeError(error)).message);
  const closeMutationKey = ["live-close-question", room.id];
  const close = useMutation({ mutationKey: closeMutationKey, mutationFn: () => closeQuestion(room.id), onSuccess: refresh, onError });
  const next = useMutation({ mutationFn: () => nextQuestion(room.id), onSuccess: (opened) => showOpenedQuestion(client, opened), onError });
  const shut = useMutation({ mutationFn: () => closeRoom(room.id), onSuccess: () => navigate("/anfitrion/historial"), onError });

  useCurtain(!data?.question || close.isPending || next.isPending || shut.isPending);

  // Con timer la pregunta se cierra sola al terminar el tiempo, salvo que el anfitrión ya la esté cerrando.
  const endsAt = data ? questionEndsAt(data.room, data.server_now, state.dataUpdatedAt) : null;
  const { mutate: closeNow } = close;
  useEffect(() => {
    if (endsAt === null || (status !== "question" && status !== "closing")) return;
    const timer = window.setTimeout(() => {
      if (!client.isMutating({ mutationKey: ["live-close-question", room.id] })) closeNow();
    }, Math.max(0, endsAt - Date.now()));
    return () => window.clearTimeout(timer);
  }, [endsAt, status, closeNow, client, room.id]);

  const confirmShut = () => modal.warning({
    title: "Cerrar la sala",
    body: <p>La sala se cerrará y los estudiantes saldrán de ella. Si la prueba todavía no terminó, el resultado no se guarda.</p>,
    confirmLabel: "Cerrar sala",
    onConfirm: () => shut.mutateAsync(),
  });

  const shell = (children: React.ReactNode, rightAction?: React.ReactNode, leftAction: React.ReactNode = closeRoomButton) => <HostRoomShell connected={connectedCount(lobby)} connection={connection} exitLabel="Cerrar la sala" exitDisabled={shut.isPending} onExit={confirmShut} leftAction={leftAction} rightAction={rightAction}>{children}</HostRoomShell>;
  const closeRoomButton = <Button type="button" variant="secondary" disabled={shut.isPending} onClick={confirmShut}>Cerrar sala</Button>;

  if (!data || !data.question) return null;
  const { question } = data;

  if (status === "finished") return <HostFinishedView roomId={room.id} ranking={data.final_ranking ?? []} alreadyRevealed={revealed} closing={shut.isPending} onClose={() => shut.mutate()} onRevealed={refresh}
    shell={{ connected: connectedCount(lobby), connection, exitLabel: "Cerrar la sala", exitDisabled: shut.isPending, onExit: confirmShut }} />;

  if (status === "results" && question.correct_option) {
    const rankingShown = rankingShownFor === room.current_position;
    return shell(
      <HostResultsView room={data.room} question={question} correctOption={question.correct_option} explanation={question.explanation ?? null} counts={counts} ranking={data.ranking ?? []} previousRanking={previousRanking} rankingShown={rankingShown} />,
      rankingShown
        ? <Button type="button" disabled={next.isPending} onClick={() => next.mutate()}>Siguiente pregunta</Button>
        : <Button type="button" onClick={() => setRankingShownFor(room.current_position)}>Siguiente</Button>,
    );
  }

  const startsAt = questionStartsAt(data.room.question_started_at, data.server_now, state.dataUpdatedAt);
  const waitingToStart = startsAt !== null && startsAt > now;
  const finishAction = waitingToStart ? null
    : <Button type="button" disabled={close.isPending} onClick={() => close.mutate()}>{finishButtonLabel(room)}</Button>;
  return shell(<HostQuestionView room={data.room} question={question} counts={counts} startsAt={startsAt} endsAt={endsAt} />, finishAction);
}
